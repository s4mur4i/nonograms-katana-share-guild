#!/usr/bin/env python3
"""Read-only Nonograms Katana `guild.dat` fetcher & share-link generator.

Downloads your cloud save via ucdevs.com's read-only `syncget4.php` endpoint
(NEVER calls `syncput4.php`), saves `guild.dat` locally for drag-and-drop import
into the Guild Share website, and optionally prints a compact `#v1.<...>` share
URL containing only safe progress numbers (zero credentials or tokens).

Zero third-party dependencies — pure Python 3 stdlib.

Usage:
  python tools/fetch_guild_dat.py --login          # First-time sign in & fetch guild.dat
  python tools/fetch_guild_dat.py                  # Reuse cached session & fetch guild.dat
  python tools/fetch_guild_dat.py --share          # Also print a shareable #v1 URL
  python tools/fetch_guild_dat.py --file guild.dat --share   # Offline share URL from file
"""

from __future__ import annotations

import argparse
import base64
import datetime
import getpass
import gzip
import hashlib
import json
import math
import os
import struct
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid
import webbrowser
import zlib
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
PRIVATE_DIR = REPO_ROOT / "private"
SESSION_PATH = PRIVATE_DIR / "nk_session.json"
DEFAULT_OUT_DAT = REPO_ROOT / "guild.dat"
DEFAULT_SITE_URL = "https://s4mur4i.github.io/nonograms-katana-share-guild/"

LOGIN_URL = "https://ucdevs.com/ujc/login.php"
SYNCGET_URL = "https://ucdevs.com/ujc/syncget4.php"
LOGIN_SALT = "unrXCLIgzba8BkfxKaSsPMypR6vpYcuO"
LOGIN_MAGIC = 445454786

GUILD_XOR_SEED = 523260599
GUILD_XOR_ADD = 286331153
GUILD_XOR_MUL = 13
GUILD_HDR_XOR = 1934758184


# ---------------------------------------------------------------------------
# Local .env & session cache (gitignored)
# ---------------------------------------------------------------------------

def load_dotenv(path: Path) -> dict[str, str]:
    env: dict[str, str] = {}
    if not path.is_file():
        return env
    for raw in path.read_text(encoding="utf-8", errors="replace").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def load_session(path: Path = SESSION_PATH) -> dict[str, Any]:
    if not path.is_file():
        return {}
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return {}


def save_session(data: dict[str, Any], path: Path = SESSION_PATH) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2), encoding="utf-8")


def get_or_create_uid(session: dict[str, Any]) -> str:
    uid = session.get("uid")
    if isinstance(uid, str) and len(uid) == 32:
        return uid
    return uuid.uuid4().hex[:32]


# ---------------------------------------------------------------------------
# Binary reader (Java DataInputStream big-endian + fg2 helpers)
# ---------------------------------------------------------------------------

class BinReader:
    def __init__(self, data: bytes) -> None:
        self.buf = data
        self.pos = 0
        self.n = len(data)

    def read_bytes(self, count: int) -> bytes:
        if self.pos + count > self.n:
            raise EOFError(f"Unexpected EOF at {self.pos}/{self.n} (need {count})")
        out = self.buf[self.pos : self.pos + count]
        self.pos += count
        return out

    def skip(self, count: int) -> None:
        if self.pos + count > self.n:
            raise EOFError(f"Unexpected EOF skipping {count} at {self.pos}/{self.n}")
        self.pos += count

    def u8(self) -> int:
        v = self.buf[self.pos]
        self.pos += 1
        return v

    def i8(self) -> int:
        v = struct.unpack_from(">b", self.buf, self.pos)[0]
        self.pos += 1
        return v

    def u16(self) -> int:
        v = struct.unpack_from(">H", self.buf, self.pos)[0]
        self.pos += 2
        return v

    def i32(self) -> int:
        v = struct.unpack_from(">i", self.buf, self.pos)[0]
        self.pos += 4
        return v

    def u32(self) -> int:
        v = struct.unpack_from(">I", self.buf, self.pos)[0]
        self.pos += 4
        return v

    def read_utf(self) -> str:
        length = self.u16()
        return self.read_bytes(length).decode("utf-8", errors="replace")

    def fg2_e0(self) -> int:
        b = self.u8()
        if b < 128:
            return b
        return ((b & 0x7F) << 8) | self.u8()

    def fg2_f0(self) -> int:
        s = self.u16()
        if s < 32768:
            return s
        return ((s & 0x7FFF) << 16) | self.u16()

    def fg2_g0(self) -> str:
        length = self.u8()
        return self.read_bytes(length).decode("utf-8", errors="replace") if length else ""


# ---------------------------------------------------------------------------
# Read-only ucdevs.com client (login.php + syncget4.php ONLY)
# ---------------------------------------------------------------------------

def _post_form(url: str, params: dict[str, str], timeout: int = 20) -> tuple[str, bytes]:
    body = urllib.parse.urlencode(params).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        headers={
            "Content-Type": "application/x-www-form-urlencoded",
            "Accept-Encoding": "identity",
            "User-Agent": "Dalvik/2.1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.headers.get("Content-Type", ""), resp.read()
    except urllib.error.HTTPError as exc:
        msg = exc.read().decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"HTTP {exc.code} from {url}: {msg or exc.reason}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Network error contacting {url}: {exc.reason}") from exc


def hash_password(password: str) -> str:
    digest = hashlib.sha256((LOGIN_SALT + password).encode("utf-8")).digest()
    return base64.b64encode(digest).decode("ascii")


def login(email: str, password: str, uid: str) -> dict[str, Any]:
    params = {
        "op": "login",
        "idn1": email.strip().lower(),
        "idn2": hash_password(password.strip()),
        "uid": uid,
        "lang": "en",
    }
    ctype, data = _post_form(LOGIN_URL, params)
    if "octet-stream" not in ctype.lower():
        text = data.decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"Login failed: {text or ctype}")

    r = BinReader(data)
    if r.i32() != LOGIN_MAGIC:
        raise RuntimeError("Unexpected login response header.")
    status = r.i32()
    if (status & 0xFFFF) != 0:
        raise RuntimeError(f"Login rejected (status={status & 0xFFFF}).")
    session_id = str(r.i32())
    session_token = r.read_utf()
    user_name = r.read_utf()
    user_avatar = r.i32()
    return {
        "idn1": session_id,
        "idn2": session_token,
        "user_name": user_name,
        "user_avatar": user_avatar,
        "uid": uid,
        "logged_in_at": datetime.datetime.now().isoformat(timespec="seconds"),
    }


def fetch_cloud_guild(session: dict[str, Any]) -> bytes:
    """Strictly read-only download via syncget4.php."""
    params = {
        "idn1": str(session["idn1"]),
        "idn2": str(session["idn2"]),
        "uid": str(session["uid"]),
    }
    ctype, data = _post_form(SYNCGET_URL, params)
    if "octet-stream" not in ctype.lower():
        text = data.decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"Sync download failed: {text or ctype}")
    if len(data) < 16:
        raise RuntimeError(f"Invalid syncget4 response ({len(data)} bytes).")
    len1, len2 = struct.unpack_from(">II", data, 0)
    if len2 == 0:
        raise RuntimeError("Cloud save contains no Guild data (len2 == 0).")
    expected = 16 + len1 + len2
    if len(data) != expected:
        raise RuntimeError(f"Sync size mismatch: got {len(data)}, expected {expected}.")
    return data[16 + len1 : 16 + len1 + len2]


# ---------------------------------------------------------------------------
# guild.dat decoder -> safe #v1 share snapshot (no tokens/PII)
# ---------------------------------------------------------------------------

def ea1_decode(raw: bytes) -> tuple[bytes, int, bool]:
    if len(raw) < 52:
        raise ValueError(f"guild.dat too short ({len(raw)} bytes)")
    w0 = struct.unpack_from("<I", raw, 0)[0] ^ GUILD_HDR_XOR
    hdr_be = struct.unpack(">I", struct.pack("<I", w0))[0]
    version = hdr_be >> 16
    if version >= 17:
        payload_len = len(raw) - 4
        expected_csum = struct.unpack_from("<I", raw, payload_len)[0]
    else:
        payload_len = len(raw)
        expected_csum = None

    out = bytearray(raw[:payload_len])
    aligned = payload_len - (payload_len & 3)
    key = GUILD_XOR_SEED
    csum = 0
    for off in range(0, aligned, 4):
        key = ((key + GUILD_XOR_ADD) * GUILD_XOR_MUL) & 0xFFFFFFFF
        word = struct.unpack_from("<I", out, off)[0] ^ key
        csum ^= word
        struct.pack_into("<I", out, off, word)
    shift = 0
    for off in range(aligned, payload_len):
        b = (out[off] ^ (key & 0xFF)) & 0xFF
        out[off] = b
        csum ^= b << (shift * 8)
        key >>= 8
        shift += 1
    ok = (expected_csum is None) or ((csum & 0xFFFFFFFF) == expected_csum)
    return bytes(out), version, ok


def _read_cq(r: BinReader) -> dict[int, int]:
    flags = r.i32()
    z2 = (flags & 1) != 0
    z3 = (flags & 2) != 0
    res: dict[int, int] = {}
    while True:
        item_id = r.fg2_e0() if z3 else (r.u16() if z2 else r.i32())
        if item_id == 0:
            return res
        qty = r.fg2_f0() if z2 else r.i32()
        res[item_id] = qty


def _skip_uw(r: BinReader, has_xp: bool) -> None:
    b = r.u8()
    r.fg2_e0()
    r.i32()
    r.u8()
    if b & 4:
        r.fg2_e0()
    r.skip(4 + 8)
    if b & 1:
        r.u8()
    if b & 2:
        r.fg2_g0()
    if has_xp:
        r.skip(8)
        if r.i8() > 0:
            r.u16()


def _hero_xp_to_level(xp: int) -> int:
    """Match nw.h(xp) in APK."""
    if xp <= 0:
        return 1
    lvl = int((math.sqrt(xp / 1000.0 * 8.0 + 1.0) / 2.0) + 0.5)
    if xp < (((lvl - 1) * lvl) // 2) * 1000:
        return lvl - 1
    if xp >= ((lvl * (lvl + 1)) // 2) * 1000:
        return lvl + 1
    return lvl


def extract_snapshot(raw: bytes, display_name: str = "") -> dict[str, Any]:
    """Extract only safe, shareable Guild progress from guild.dat."""
    decoded, version, ok = ea1_decode(raw)
    if not ok:
        raise ValueError("guild.dat checksum mismatch")

    hdr = BinReader(decoded[:48])
    i6 = hdr.u32()
    save_ts = hdr.u32()

    body = gzip.decompress(decoded[48:])
    r = BinReader(body)

    char_lvl_byte = r.u8()
    h_skills = [r.u8() for _ in range(16)]
    i_skills = [r.u8() for _ in range(5)]
    r.u8()
    r112 = r.u16()
    j_len = r.u8()
    r.skip(1 + 2 + 4 + 4)
    j_skills = [r.u8() for _ in range(j_len)]
    if len(j_skills) < 18:
        j_skills.extend([0] * (18 - len(j_skills)))

    if r.u8() != 0:
        r.skip(20)
    r.skip(8 * 4 + 8 + 4)
    _read_cq(r)
    _read_cq(r)
    _read_cq(r)

    if r.i32() != 653459456:
        raise ValueError("guild.dat checkpoint 1 mismatch")

    buildings: dict[str, list[int]] = {}
    progress: dict[str, list[Any]] = {}
    while True:
        bid = r.u8()
        if bid == 0:
            break
        lvl = r.u8()
        i14 = r.i32()
        c0 = (r.i32() if (i14 & 128) else r.u16()) if (i14 & 4) else 0
        if i14 & 32:
            r.i32()
        len4 = r.u8()
        g0 = 0
        d0: list[int] = []
        if len4 > 0:
            if i14 & 8:
                g0 = r.u8()
            d0 = [r.i32() for _ in range(len4)]
        if i14 & 16:
            r.skip(14)
        if i14 & 1:
            r.skip(6)
        if i14 & 2:
            r.skip(4)
        if i14 & 64:
            r.skip(14)
        if lvl > 0 or c0 > 0:
            buildings[str(bid)] = [lvl, c0]
        if d0 and any(x > 0 for x in d0):
            progress[str(bid)] = [g0, d0]

    if r.i32() != 657588224:
        raise ValueError("guild.dat checkpoint 2 mismatch")

    quests: dict[str, int] = {}
    while True:
        qid = r.u16()
        if qid == 0:
            break
        r.i32()
        qval = r.i32()
        j0 = qval & 0xFF
        if j0 & 128:
            quests[str(qid)] = 2  # completed
        elif j0 & 16:
            quests[str(qid)] = 1  # active

    i23 = r.i32()
    _read_cq(r)
    _read_cq(r)
    if i23 & 2:
        _read_cq(r)
    if i23 & 2048:
        _read_cq(r)
    r.skip(8 * 4)
    if i23 & 256:
        r.i32()
    if i23 & 1:
        r.skip(9 * 4)
    if i23 & 32:
        r.skip(10 * 4)
    if i23 & 128:
        r.skip(8 * 4)
    dungeons = [0] * 27
    if i23 & 1024:
        r.skip(5 * 4)
        dungeons = [r.i32() for _ in range(27)]
        r.skip(3 * 4)
    if i23 & 4:
        r.i32()
    if i23 & 8:
        r.skip(10)
    if i23 & 64:
        r.i32()
    if i23 & 8192:
        r.skip(5 * 4)
    if i23 & 16384:
        r.skip(18 * 4)
    if i23 & 32768:
        r.i32()
        _read_cq(r)

    if r.u16() != 10240:
        raise ValueError("guild.dat checkpoint 3 mismatch")

    while r.u16() != 0:
        r.u16()
    r.skip(4 + 5 * 4 + 4 + 4)
    if i6 & 2048:
        r.skip(26)
    r.skip(6)
    if r112 & 16:
        r.skip(18)
    if i6 & 1024:
        r.skip(4)

    heroes = [0] * 20
    for idx in range(20):
        s = r.u16()
        if s & 1:
            xp = r.i32()
            heroes[idx] = _hero_xp_to_level(xp)
            r.skip(18 + 1)
            for _ in range(4):
                if r.u8() != 0:
                    r.u16()
            r.skip(8)
        if s & 2:
            r.skip(r.u16() * 2)
        r.i32()
        if s & 8:
            r.fg2_g0()
        if s & 4:
            for _ in range(r.u8()):
                _skip_uw(r, True)

    while dungeons and dungeons[-1] == 0:
        dungeons.pop()
    while heroes and heroes[-1] == 0:
        heroes.pop()

    snap: dict[str, Any] = {
        "v": 1,
        "t": datetime.datetime.fromtimestamp(save_ts).strftime("%Y-%m-%d") if save_ts > 0 else "",
        "cl": char_lvl_byte,
        "b": buildings,
        "s": [h_skills, i_skills, j_skills],
        "q": quests,
        "d": dungeons,
        "h": heroes,
    }
    if progress:
        snap["p"] = progress
    if display_name:
        snap["n"] = display_name[:32]
    return snap


def encode_share_hash(snapshot: dict[str, Any]) -> str:
    """Encode snapshot into `#v1.<base64url(zlib(json))>` (matches JS codec)."""
    raw_json = json.dumps(snapshot, separators=(",", ":")).encode("utf-8")
    compressed = zlib.compress(raw_json, level=9)
    b64 = base64.urlsafe_b64encode(compressed).decode("ascii").rstrip("=")
    return f"#v1.{b64}"


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def prompt_and_login(env: dict[str, str], session: dict[str, Any]) -> dict[str, Any]:
    email = env.get("NK_EMAIL") or os.environ.get("NK_EMAIL")
    password = env.get("NK_PASSWORD") or os.environ.get("NK_PASSWORD")
    if not email:
        email = input("Nonograms Katana email: ").strip()
    if not password:
        password = getpass.getpass("Nonograms Katana password: ")
    if not email or not password:
        raise RuntimeError("Email and password are required.")
    uid = get_or_create_uid(session)
    print(f"Signing in as {email.lower()} ...")
    new_session = login(email, password, uid)
    save_session(new_session)
    print(f"Signed in as '{new_session['user_name']}' (cached in {SESSION_PATH.relative_to(REPO_ROOT)})")
    return new_session


def main() -> int:
    ap = argparse.ArgumentParser(description="Read-only Nonograms Katana guild.dat fetcher & share-link CLI.")
    ap.add_argument("--login", action="store_true", help="Sign in (or refresh cached session) via ucdevs.com login.php")
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT_DAT, help="Where to save guild.dat (default: ./guild.dat)")
    ap.add_argument("--file", type=Path, help="Read an existing local guild.dat instead of syncing")
    ap.add_argument("--share", action="store_true", help="Decode guild.dat and print a #v1 shareable URL")
    ap.add_argument("--name", default="", help="Optional display name in the share URL")
    ap.add_argument("--anon", action="store_true", help="Omit account nickname from the share URL")
    ap.add_argument("--base-url", default=DEFAULT_SITE_URL, help=f"Base site URL (default: {DEFAULT_SITE_URL})")
    ap.add_argument("--open", action="store_true", help="Open the share URL in your default browser")
    args = ap.parse_args()

    env = load_dotenv(REPO_ROOT / ".env")
    session = load_session()

    try:
        if args.file:
            raw = args.file.read_bytes()
            print(f"Loaded local {args.file} ({len(raw):,} bytes)")
        else:
            if args.login or not session.get("idn1") or not session.get("idn2"):
                session = prompt_and_login(env, session)
            try:
                raw = fetch_cloud_guild(session)
            except RuntimeError as exc:
                if "login required" in str(exc).lower():
                    print("Session expired — signing in again...")
                    session = prompt_and_login(env, session)
                    raw = fetch_cloud_guild(session)
                else:
                    raise
            args.out.parent.mkdir(parents=True, exist_ok=True)
            args.out.write_bytes(raw)
            print(f"Saved read-only cloud sync to: {args.out} ({len(raw):,} bytes)")
            print("You can now drag-and-drop this file into the Guild Share website.")

        if args.share or args.open:
            nick = "" if args.anon else (args.name or session.get("user_name", ""))
            snap = extract_snapshot(raw, display_name=nick)
            hsh = encode_share_hash(snap)
            url = args.base_url.rstrip("/") + "/" + hsh
            print("\n=== Shareable Guild URL (zero credentials/tokens) ===")
            print(f"Buildings: {len(snap['b'])} | Quests: {sum(1 for v in snap['q'].values() if v == 2)} done | "
                  f"Heroes: {sum(1 for lv in snap['h'] if lv > 0)} | URL length: {len(url)} chars")
            print(url)
            if args.open:
                webbrowser.open(url)
        return 0
    except KeyboardInterrupt:
        return 0
    except Exception as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
