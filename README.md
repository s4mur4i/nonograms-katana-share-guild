# Nonograms Katana — Guild Share & Planner

A static, zero-backend **Nonograms Katana** Guild viewer, checklist, quest dependency tracker, and base-sharing website — paired with a read-only Python CLI to fetch your `guild.dat` from cloud sync.

Live site (once GitHub Pages is enabled on `main` / root):  
**`https://s4mur4i.github.io/nonograms-katana-share-guild/`**

---

## Features

- **Two Ways to Populate Your Guild:**
  1. **Manual Builder:** Click buildings on the settlement map or cards to adjust levels, toggle building technologies, skills, quests, dungeon clears, and heroes (auto-saved in browser `localStorage`).
  2. **Import `guild.dat` (100% Client-Side):** Drag-and-drop your local `guild.dat` file directly onto the page. It is decoded inside your browser (XOR + GZIP) — nothing is ever uploaded to any server.
- **Game-Inspired Guild Interface:**
  - **Settlement Map:** Interactive village map with all 31 town buildings placed at their in-game coordinates, live level badges, and click-to-inspect details.
  - **Buildings & Tech Checklist:** All 31 upgradeable buildings + 102 building technologies, prerequisites, and next-level resource costs (with live green/red warehouse stock shortfalls when imported from `guild.dat`).
  - **Skills:** All 39 Character (16), Guild (5), and Craftsman/Laboratory (18) skills.
  - **Quests & Dependency Graph:** All story & milestone questlines with status badges (**Completed**, **Active**, **Available**, **Locked** with exact blockers) plus an interactive SVG **Dependency Graph**.
  - **Dungeons & Heroes:** All 27 dungeon floors (`1A–5C`, `F1–F4`, `6A–6D`, `EA–ED`) and 20 hero slots.
- **Zero-Backend Share URL (`#v1.<compressed>`):**
  - Packs your entire Guild snapshot into a compact ~400–600 character URL hash.
  - Anyone opening your link sees your full interactive base immediately — no login, no database, and no server required.
  - Also generates a copy-pasteable **Forum / Discord summary** and JSON export.

---

## Prerequisites

- **For the website:** Any modern browser (Chrome, Edge, Firefox, Safari).
- **For the Python `guild.dat` fetcher (optional):** **Python 3.10+** — zero third-party packages required (uses Python stdlib only, no `pip install`).

---

## Step-by-Step Usage

### Option 1: Manual Mode (No Python Needed)

1. Open the website (GitHub Pages URL, or run locally — see [Running Locally](#running-locally)).
2. Click buildings on the **Settlement Map** (or use the **Buildings & Tech**, **Skills**, **Quests**, and **Dungeons & Heroes** tabs) to set your progress.
3. Optionally enter a **Guild Name**.
4. Click **Copy Share URL** in the top bar (or open the **Import & Share** tab) and send the link to anyone!

---

### Option 2: Import Your Live Guild via `guild.dat`

1. **Clone this repository:**
   ```bash
   git clone https://github.com/s4mur4i/nonograms-katana-share-guild.git
   cd nonograms-katana-share-guild
   ```
2. **Sync inside Nonograms Katana:** Open the game and tap **Sync** so your latest Guild state is on ucdevs cloud sync.
3. **Download `guild.dat` (first-time login):**
   ```bash
   python tools/fetch_guild_dat.py --login
   ```
   - Enter your **Nonograms Katana account email & password** (the ucdevs cloud sync credentials, separate from Google Play Games).
   - Your session token is cached locally in gitignored `private/nk_session.json`.
   - Future runs only need:
     ```bash
     python tools/fetch_guild_dat.py
     ```
   - *(Optional)* To skip prompts if a session ever expires, create a gitignored `.env` file in the repo root:
     ```env
     NK_EMAIL=your@email.com
     NK_PASSWORD=your_password
     ```
4. **Load into the website** (pick either):
   - **Drag-and-drop `./guild.dat`** onto the website (**2. Import `guild.dat`** button or **Import & Share** tab) — also loads your local Warehouse stock to show resource shortfalls on every upgrade!
   - **Or generate a Share URL directly from the CLI:**
     ```bash
     python tools/fetch_guild_dat.py --share
     # Add --open to launch it straight in your browser, or --anon to omit your nickname
     ```

---

## Running the Website Locally

Because browsers restrict `fetch()` on `file://` URLs, start Python's built-in static file server from the repository root:

```bash
python -m http.server 8000
```

Then open **`http://localhost:8000/`** in your browser.

---

## Hosting on GitHub Pages

This repo includes a GitHub Actions workflow ([.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml)) that automatically builds and deploys the static site (`index.html`, `assets/`, `data/`) on every push to `main`.

1. Open your GitHub repository → **Settings** → **Pages**.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Push to `main` (or trigger **Deploy GitHub Pages** manually in the **Actions** tab).
4. Your site will be live at `https://s4mur4i.github.io/nonograms-katana-share-guild/`.

---

## Privacy, Safety & Legal Notes

- **Strictly Read-Only Cloud Sync:** `tools/fetch_guild_dat.py` only calls `login.php` and `syncget4.php` (download). It **never** calls `syncput4.php` and cannot alter or overwrite your game save.
- **No Credentials in Share Links:** `#v1` share URLs contain only public progress numbers (building levels, tech flags, skill levels, quest statuses, dungeon clear counts, hero levels). Emails, passwords, session tokens, raw `guild.dat`, and warehouse stock are never placed in a share URL.
- **Gitignored Secrets:** `.env`, `*.dat`, `private/`, and `nk_session.json` are excluded in `.gitignore`.
- **Original Artwork & Attribution:** To respect ucdevs' copyright, this project does **not** redistribute extracted APK image assets. All icons and map art in `assets/icons.js` are original custom SVG vectors. This is an unofficial fan-made tool and is not affiliated with or endorsed by ucdevs.
