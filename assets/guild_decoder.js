/**
 * 100% client-side Nonograms Katana `guild.dat` decoder + `#v1` Share URL codec.
 * Zero external dependencies — uses native Web Streams (DecompressionStream / CompressionStream).
 * No data ever leaves the user's browser.
 */
window.GuildCodec = (function () {
  const GUILD_XOR_SEED = 523260599;
  const GUILD_XOR_ADD = 286331153;
  const GUILD_XOR_MUL = 13;
  const GUILD_HDR_XOR = 1934758184;

  class BinReader {
    constructor(u8) {
      this.u8 = u8;
      this.dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
      this.pos = 0;
      this.n = u8.byteLength;
    }
    skip(count) {
      if (this.pos + count > this.n) throw new Error(`EOF skipping ${count} at ${this.pos}/${this.n}`);
      this.pos += count;
    }
    u8v() {
      if (this.pos + 1 > this.n) throw new Error(`EOF at ${this.pos}/${this.n}`);
      return this.u8[this.pos++];
    }
    i8() {
      const v = this.dv.getInt8(this.pos);
      this.pos += 1;
      return v;
    }
    u16() {
      const v = this.dv.getUint16(this.pos, false);
      this.pos += 2;
      return v;
    }
    i32() {
      const v = this.dv.getInt32(this.pos, false);
      this.pos += 4;
      return v;
    }
    u32() {
      const v = this.dv.getUint32(this.pos, false);
      this.pos += 4;
      return v;
    }
    fg2_e0() {
      const b = this.u8v();
      if (b < 128) return b;
      return ((b & 0x7f) << 8) | this.u8v();
    }
    fg2_f0() {
      const s = this.u16();
      if (s < 32768) return s;
      return (((s & 0x7fff) << 16) | this.u16()) >>> 0;
    }
    fg2_g0() {
      const len = this.u8v();
      if (!len) return "";
      const slice = this.u8.subarray(this.pos, this.pos + len);
      this.pos += len;
      return new TextDecoder("utf-8").decode(slice);
    }
  }

  function ea1Decode(rawU8) {
    if (rawU8.byteLength < 52) throw new Error(`guild.dat is too small (${rawU8.byteLength} bytes)`);
    const rawDv = new DataView(rawU8.buffer, rawU8.byteOffset, rawU8.byteLength);
    const w0 = (rawDv.getUint32(0, true) ^ GUILD_HDR_XOR) >>> 0;
    // Byte-swap LE -> BE
    const hdrBe = (((w0 & 0xff) << 24) | ((w0 & 0xff00) << 8) | ((w0 >>> 8) & 0xff00) | (w0 >>> 24)) >>> 0;
    const version = hdrBe >>> 16;

    const hasCsum = version >= 17;
    const payloadLen = hasCsum ? rawU8.byteLength - 4 : rawU8.byteLength;
    const expectedCsum = hasCsum ? rawDv.getUint32(payloadLen, true) : null;

    const out = new Uint8Array(payloadLen);
    out.set(rawU8.subarray(0, payloadLen));
    const outDv = new DataView(out.buffer);
    const aligned = payloadLen - (payloadLen & 3);

    let key = GUILD_XOR_SEED >>> 0;
    let csum = 0;

    for (let off = 0; off < aligned; off += 4) {
      key = Math.imul((key + GUILD_XOR_ADD) | 0, GUILD_XOR_MUL) >>> 0;
      const word = (outDv.getUint32(off, true) ^ key) >>> 0;
      csum = (csum ^ word) >>> 0;
      outDv.setUint32(off, word, true);
    }
    let shift = 0;
    for (let off = aligned; off < payloadLen; off++) {
      const b = (out[off] ^ (key & 0xff)) & 0xff;
      out[off] = b;
      csum = (csum ^ ((b << (shift * 8)) >>> 0)) >>> 0;
      key >>>= 8;
      shift++;
    }
    if (expectedCsum !== null && (csum >>> 0) !== (expectedCsum >>> 0)) {
      throw new Error("guild.dat checksum mismatch — file may be corrupted or not a valid Nonograms Katana guild.dat.");
    }
    return { decoded: out, version };
  }

  async function streamTransform(u8, stream) {
    const writer = stream.writable.getWriter();
    const writePromise = writer.write(u8).then(() => writer.close());
    const reader = stream.readable.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.byteLength;
    }
    await writePromise;
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      out.set(c, off);
      off += c.byteLength;
    }
    return out;
  }

  function readCq(r) {
    const flags = r.i32();
    const z2 = (flags & 1) !== 0;
    const z3 = (flags & 2) !== 0;
    const res = {};
    while (true) {
      const itemId = z3 ? r.fg2_e0() : z2 ? r.u16() : r.i32();
      if (itemId === 0) return res;
      const qty = z2 ? r.fg2_f0() : r.i32();
      res[itemId] = qty;
    }
  }

  function skipUw(r, hasXp) {
    const b = r.u8v();
    r.fg2_e0();
    r.i32();
    r.u8v();
    if (b & 4) r.fg2_e0();
    r.skip(12);
    if (b & 1) r.u8v();
    if (b & 2) r.fg2_g0();
    if (hasXp) {
      r.skip(8);
      if (r.i8() > 0) r.u16();
    }
  }

  function heroXpToLevel(xp) {
    if (xp <= 0) return 1;
    const lvl = Math.floor(Math.sqrt((xp / 1000) * 8 + 1) / 2 + 0.5);
    if (xp < (((lvl - 1) * lvl) / 2) * 1000) return lvl - 1;
    if (xp >= ((lvl * (lvl + 1)) / 2) * 1000) return lvl + 1;
    return lvl;
  }

  async function decodeGuildDat(arrayBuffer) {
    const rawU8 = new Uint8Array(arrayBuffer);
    const { decoded, version } = ea1Decode(rawU8);

    const hdr = new BinReader(decoded.subarray(0, 48));
    const i6 = hdr.u32();
    const saveTs = hdr.u32();

    const body = await streamTransform(decoded.subarray(48), new DecompressionStream("gzip"));
    const r = new BinReader(body);

    const charLvl = r.u8v();
    const hSkills = Array.from({ length: 16 }, () => r.u8v());
    const iSkills = Array.from({ length: 5 }, () => r.u8v());
    r.u8v();
    const r112 = r.u16();
    const jLen = r.u8v();
    r.skip(11);
    const jSkills = Array.from({ length: 18 }, (_, idx) => (idx < jLen ? r.u8v() : 0));

    if (r.u8v() !== 0) r.skip(20);
    r.skip(44);
    const invK = readCq(r);
    const invL = readCq(r);
    readCq(r);
    // Total warehouse stock matches vj0.L0(id) = K[id] + L[id]
    const totalInv = { ...invK };
    for (const [k, v] of Object.entries(invL)) {
      totalInv[k] = (totalInv[k] || 0) + v;
    }

    if (r.i32() !== 653459456) throw new Error(`guild.dat v${version}: Checkpoint 1 mismatch.`);

    const buildings = {};
    const progress = {}; // bid -> [g0 (0 = next building lvl, >0 = tech id), [invested...]]
    while (true) {
      const bid = r.u8v();
      if (bid === 0) break;
      const lvl = r.u8v();
      const i14 = r.i32();
      const c0 = i14 & 4 ? (i14 & 128 ? r.i32() : r.u16()) : 0;
      if (i14 & 32) r.i32();
      const len4 = r.u8v();
      let g0 = 0;
      const d0 = [];
      if (len4 > 0) {
        if (i14 & 8) g0 = r.u8v();
        for (let k = 0; k < len4; k++) d0.push(r.i32());
      }
      if (i14 & 16) r.skip(14);
      if (i14 & 1) r.skip(6);
      if (i14 & 2) r.skip(4);
      if (i14 & 64) r.skip(14);
      if (lvl > 0 || c0 > 0) buildings[String(bid)] = [lvl, c0];
      if (d0.length > 0 && d0.some((x) => x > 0)) {
        progress[String(bid)] = [g0, d0];
      }
    }

    if (r.i32() !== 657588224) throw new Error(`guild.dat v${version}: Checkpoint 2 mismatch.`);

    const quests = {};
    while (true) {
      const qid = r.u16();
      if (qid === 0) break;
      r.i32();
      const qval = r.i32();
      const j0 = qval & 0xff;
      if (j0 & 128) quests[String(qid)] = 2;
      else if (j0 & 16) quests[String(qid)] = 1;
    }

    const i23 = r.i32();
    readCq(r);
    readCq(r);
    if (i23 & 2) readCq(r);
    if (i23 & 2048) readCq(r);
    r.skip(32);
    if (i23 & 256) r.i32();
    if (i23 & 1) r.skip(36);
    if (i23 & 32) r.skip(40);
    if (i23 & 128) r.skip(32);
    const dungeons = new Array(27).fill(0);
    if (i23 & 1024) {
      r.skip(20);
      for (let i = 0; i < 27; i++) dungeons[i] = r.i32();
      r.skip(12);
    }
    if (i23 & 4) r.i32();
    if (i23 & 8) r.skip(10);
    if (i23 & 64) r.i32();
    if (i23 & 8192) r.skip(20);
    if (i23 & 16384) r.skip(72);
    if (i23 & 32768) {
      r.i32();
      readCq(r);
    }

    if (r.u16() !== 10240) throw new Error(`guild.dat v${version}: Checkpoint 3 mismatch.`);

    while (r.u16() !== 0) r.u16();
    r.skip(32);
    if (i6 & 2048) r.skip(26);
    r.skip(6);
    if (r112 & 16) r.skip(18);
    if (i6 & 1024) r.skip(4);

    const heroes = new Array(20).fill(0);
    for (let idx = 0; idx < 20; idx++) {
      const s = r.u16();
      if (s & 1) {
        const xp = r.i32();
        heroes[idx] = heroXpToLevel(xp);
        r.skip(19);
        for (let k = 0; k < 4; k++) {
          if (r.u8v() !== 0) r.u16();
        }
        r.skip(8);
      }
      if (s & 2) r.skip(r.u16() * 2);
      r.i32();
      if (s & 8) r.fg2_g0();
      if (s & 4) {
        const cnt = r.u8v();
        for (let k = 0; k < cnt; k++) skipUw(r, true);
      }
    }

    const dateStr = saveTs > 0 ? new Date(saveTs * 1000).toISOString().slice(0, 10) : "";
    return {
      snapshot: {
        v: 1,
        t: dateStr,
        cl: charLvl,
        b: buildings,
        p: progress,
        s: [hSkills, iSkills, jSkills],
        q: quests,
        d: dungeons,
        h: heroes,
      },
      inventory: totalInv, // Local-only for resource shortfall calculator (never placed in share URL)
      guildVersion: version,
    };
  }

  function toBase64Url(u8) {
    let bin = "";
    for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function fromBase64Url(str) {
    let b64 = str.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function compactSnapshot(snap) {
    const out = {
      v: 1,
      t: snap.t || new Date().toISOString().slice(0, 10),
      cl: snap.cl || 1,
      b: {},
      s: [
        (snap.s && snap.s[0] ? snap.s[0] : []).slice(0, 16),
        (snap.s && snap.s[1] ? snap.s[1] : []).slice(0, 5),
        (snap.s && snap.s[2] ? snap.s[2] : []).slice(0, 18),
      ],
      q: {},
      d: (snap.d || []).slice(0, 27),
      h: (snap.h || []).slice(0, 20),
    };
    if (snap.n && snap.n.trim()) out.n = snap.n.trim().slice(0, 32);
    for (const [k, pair] of Object.entries(snap.b || {})) {
      const lv = Number(pair[0]) || 0;
      const mask = Number(pair[1]) || 0;
      if (lv > 0 || mask > 0) out.b[k] = [lv, mask];
    }
    if (snap.p && Object.keys(snap.p).length > 0) {
      out.p = {};
      for (const [k, val] of Object.entries(snap.p)) {
        if (Array.isArray(val) && Array.isArray(val[1]) && val[1].some((x) => x > 0)) {
          out.p[k] = [Number(val[0]) || 0, val[1].map((x) => Math.max(0, Number(x) || 0))];
        }
      }
      if (Object.keys(out.p).length === 0) delete out.p;
    }
    for (const [k, st] of Object.entries(snap.q || {})) {
      if (st === 1 || st === 2) out.q[k] = st;
    }
    while (out.d.length && out.d[out.d.length - 1] === 0) out.d.pop();
    while (out.h.length && out.h[out.h.length - 1] === 0) out.h.pop();
    return out;
  }

  async function encodeShareHash(snap) {
    const clean = compactSnapshot(snap);
    const jsonBytes = new TextEncoder().encode(JSON.stringify(clean));
    const compressed = await streamTransform(jsonBytes, new CompressionStream("deflate"));
    return "#v1." + toBase64Url(compressed);
  }

  async function decodeShareHash(hashStr) {
    if (!hashStr || !hashStr.startsWith("#v1.")) return null;
    const payload = hashStr.slice(4);
    const bytes = fromBase64Url(payload);
    const plain = await streamTransform(bytes, new DecompressionStream("deflate"));
    const parsed = JSON.parse(new TextDecoder("utf-8").decode(plain));
    if (!parsed || parsed.v !== 1) throw new Error("Unsupported share snapshot version.");
    return normalizeSnapshot(parsed);
  }

  function normalizeSnapshot(raw) {
    const pad = (arr, n) => {
      const a = Array.isArray(arr) ? arr.slice(0, n) : [];
      while (a.length < n) a.push(0);
      return a.map(x => Number(x) || 0);
    };
    const b = {};
    for (const [k, v] of Object.entries(raw.b || {})) {
      b[String(k)] = [Number(v[0]) || 0, Number(v[1]) || 0];
    }
    const p = {};
    for (const [k, v] of Object.entries(raw.p || {})) {
      if (Array.isArray(v) && Array.isArray(v[1])) {
        p[String(k)] = [Number(v[0]) || 0, v[1].map((x) => Math.max(0, Number(x) || 0))];
      }
    }
    const q = {};
    for (const [k, v] of Object.entries(raw.q || {})) {
      if (v === 1 || v === 2) q[String(k)] = v;
    }
    return {
      v: 1,
      n: typeof raw.n === "string" ? raw.n.slice(0, 32) : "",
      t: typeof raw.t === "string" ? raw.t : "",
      cl: Number(raw.cl) || 1,
      b,
      p,
      s: [pad(raw.s && raw.s[0], 16), pad(raw.s && raw.s[1], 5), pad(raw.s && raw.s[2], 18)],
      q,
      d: pad(raw.d, 27),
      h: pad(raw.h, 20),
    };
  }

  function emptySnapshot() {
    return normalizeSnapshot({ v: 1, cl: 1, b: { "1": [1, 0] }, s: [[], [], []], q: {}, d: [], h: [] });
  }

  return {
    decodeGuildDat,
    encodeShareHash,
    decodeShareHash,
    normalizeSnapshot,
    emptySnapshot,
  };
})();
