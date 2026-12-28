# LoL Esports HUD — game data bundle

Private/educational fan-project data for the HUD prototype. **Nothing here is open-licensed product content.**
Fetched on 2026-12-15/16 (UTC) from Riot Data Dragon, the official lolesports team API, and one official LCK
broadcast excerpt. Everything is self-contained: all icon/logo paths below are **relative to this `game-data/` folder**.

- **Data Dragon patch:** `16.24.1` (latest at fetch time, `en_US`)
- **LCK season:** 2026 (`lck_split_1/2/3_2026`); all 10 active LCK teams
- **Verification:** `verification.json` → `"pass": true`, 0 failures (every referenced icon/logo opens, is PNG, non-trivial size, no orphans)
- **Total size:** ≈24.8 MB (24.8 MB icons+logos+video; JSON/README small)

## Contents

```
game-data/
├─ manifest.json              Data Dragon patch, fetchedAt, counts, source URLs, licence note
├─ champions.json             173 champions (id, key, numericId, name, title, icon)
├─ spells.json                34 summoner-spell entries (9 classic flagged isClassic; all 34 kept)
├─ items.json                 859 items (id, name, goldTotal, purchasable, icon) — all had usable icons
├─ icons/
│  ├─ champions/              173 PNGs, 128×128, 4.87 MB
│  ├─ spells/                 34 PNGs, 64×64, 200 KB
│  └─ items/                  859 PNGs (856× 64×64, 2× 128×128, 1× 512×512), 5.72 MB
├─ teams.json                 10 LCK teams: names, codes, slugs, aliases, source URLs, files, licence caveat
├─ team-logos/                10 main + 5 alt PNGs (transparent), all 389–1426 px square; `_raw/` = untouched downloads
├─ team-logos-preview.png     contact sheet of the 10 main logos (for quick visual check)
├─ sample-video/
│  ├─ lck-2026-grand-finals-gen-vs-hle-18s.mp4      18.02 s, 1920×1080, 59.94 fps, 11.47 MiB
│  ├─ lck-2026-grand-finals-gen-vs-hle-preview.jpg  frame at ≈7 s (17:37 game clock)
│  └─ source.md                                    source URL, rights/caveats, ffmpeg details
├─ verification.json          machine-readable verification report
└─ scripts/                   reproducible fetch/process/verify scripts
```

## Data schemas

All top-level JSON files are **objects** with metadata + an array (`champions`, `spells`, `items`, `teams`).
Patch/source info is in `manifest.json` and repeated at the top of each data file.

**`champions.json`** — `champions[]` sorted by display name:

```json
{ "id": "Ahri", "key": "103", "numericId": 103, "name": "Ahri",
  "title": "the Nine-Tailed Fox", "icon": "icons/champions/Ahri.png" }
```

`id` = Data Dragon string id, `key` = numeric id as string (DDragon convention), `numericId` = same as number.
All 173 entries have unique `id`/`key` and a validated 128×128 icon.

**`spells.json`** — `spells[]`, classic Summoner's Rift entries first:

```json
{ "id": "SummonerFlash", "key": "4", "numericId": 4, "name": "Flash",
  "icon": "icons/spells/SummonerFlash.png", "isClassic": true, "modes": ["CLASSIC", "..."] }
```

All 34 entries from DDragon `summoner.json` were kept (the file includes Arena/Jade/URF variants, ARAM "Mark",
placeholders, etc.). **Only 9 are `isClassic: true`**: Barrier, Cleanse, Exhaust, Flash, Ghost, Heal, Ignite,
Smite, Teleport. For a classic SR HUD, filter `isClassic === true` (or dedupe by `name` preferring classic);
names repeat across variants (e.g. Flash ×3, Barrier ×2). 34/34 icons are 64×64.

**`items.json`** — `items[]` sorted by numeric id:

```json
{ "id": 3031, "name": "Infinity Edge", "goldTotal": 3500,
  "purchasable": true, "icon": "icons/items/3031.png" }
```

859 items = every entry in DDragon `item.json` (id range 1001–994403): 689 `purchasable: true`, 170 false
(quests, wards, special modes, legacy). Some names repeat across mode/legacy variants with different ids
(e.g. Cloth Armor ×2, Blasting Wand ×3); use the numeric `id` as the key. Nothing was skipped for missing icons:
all 859 icons downloaded and validated. For a current SR shop list, filter on `purchasable` and/or your own id set.

**`manifest.json`** — `patch`, `fetchedAt` (UTC), `locale`, `sourceBaseUrl`, `cdnBaseUrl`, `dataUrls`, `counts`,
`iconBytes`, `failures` (empty), `recentVersions`, `licenseNote`.

**`teams.json`** — see below. `teams[]` includes `id`, `slug`, `name`, `code`, `shortName`, `aliases`,
`formerNames`, `inCurrentLckSplit`, `source`, `sourceApiUrl`, `sourcePage`, `sourceImageUrl`, `file`, `note`,
`licenceCaveat`, `main` / `alt` (file + verified width/height/alpha/bytes/conversion), `altSourceImageUrl`.

## LCK teams & logos (`teams.json`, `team-logos/`)

Source: **official lolesports team data** — `https://esports-api.lolesports.com/persisted/gw/getTeams?hl=en-US`
and `getStandings?hl=en-US&tournamentId=115548147890329817` (`lck_split_3_2026`), which list the exact 10 teams
that played the 2026 LCK splits. Images are served from `https://static.lolesports.com/teams/...`. Every team's
`sourceImageUrl` is recorded in `teams.json`; all logo files are transparent RGBA PNGs (verified; 389–1426 px square).

| Code | Official 2026 name | Requested / former names (aliases) | Main file | Alt (light-bg) file | Main px |
|---|---|---|---|---|---|
| T1 | T1 | T1, SK Telecom T1 | `team-logos/t1.png` | — | 539×539 |
| GEN | Gen.G Esports | Gen.G | `team-logos/geng.png` | — | 1000×1000 |
| HLE | Hanwha Life Esports | Hanwha Life, ROX Tigers | `team-logos/hanwha-life-esports.png` | `hanwha-life-esports-alt.png` | 1000×1000 |
| DK | Dplus KIA | Dplus, DWG KIA, DAMWON Gaming | `team-logos/dplus-kia.png` | `dplus-kia-alt.png` | 600×600 |
| KT | kt Rolster | KT Rolster | `team-logos/kt-rolster.png` | `kt-rolster-alt.png` | 1000×1000 |
| KRX | KIWOOM DRX | **DRX**, Kiwoom DRX, KING-ZONE DragonX | `team-logos/kiwoom-drx.png` | `kiwoom-drx-alt.png` | 389×389 |
| BFX | BNK FEARX | BNK FearX, FearX, Liiv SANDBOX | `team-logos/bnk-fearx.png` | — | 1426×1426 |
| NS | NONGSHIM RED FORCE | Nongshim RedForce | `team-logos/nongshim-redforce.png` | `nongshim-redforce-alt.png` | 1000×1000 |
| BRO | HANJIN BRION | **OKSavingsBank BRION**, Fredit BRION, BRION | `team-logos/hanjin-brion.png` | — | 500×500 |
| DNS | DN SOOPers | **DN Freecs**, Kwangdong Freecs, Afreeca Freecs | `team-logos/dn-soopers.png` | — | 1000×1000 |

Notes:
- Three teams were renamed/rebranded for 2026 versus the names in the original request: **KIWOOM DRX** (DRX),
  **HANJIN BRION** (OKSavingsBank BRION), **DN SOOPers** (DN Freecs). The current official names are used as
  `name`; the requested names and recent former names are in `aliases` / `formerNames`, so match on either.
  The logos are the current 2026 lolesports assets (e.g. BRION's current green crest, KIWOOM wordmark, DN SOOPers mark).
- `-alt` files are the light-background variants where lolesports publishes a genuinely different alternate image.
  T1, GEN, BFX, BRO and DNS have only one asset (their alternative URL is identical) → no `-alt` file.
- `DN SOOPers` was only published as WebP; converted to PNG (RGBA, lossless) and the original kept in `_raw/`.
  All other PNGs are byte-identical copies of the source downloads.
- `team-logos/_raw/` keeps untouched source downloads + `_meta.json` for provenance. Don't ship `_raw/`.
- **Rights:** team logos are trademarks/copyright of their organisations and sponsors, **not open-licensed**.
  Obtained from official lolesports for private, non-commercial, educational identification only. No endorsement;
  do not redistribute as product assets; clear rights before any public/commercial use.

## Sample video

`sample-video/lck-2026-grand-finals-gen-vs-hle-18s.mp4` — 18 s official LCK broadcast excerpt with the full HUD
(top scoreboard: GEN 4–4 HLE, 30.7K vs 32.3K gold, 17:37 clock; side champion/level/spell panels; bottom player
scoreboard with KDA/CS/items; minimap). Source: LCK Global official YouTube channel, "GEN vs HLE | 2026 Wooribank
LCK Grand Finals", 2026-09-13, https://www.youtube.com/watch?v=fQFeYy7ZqPU, VOD `01:17:00`–`01:17:18`.
**Rights/caveats and patch mismatch are in [`sample-video/source.md`](sample-video/source.md)** — official
Riot/LCK copyright, private educational test only, do not redistribute, replace before public release. The
broadcast is from Sep 2026 (exact patch not shown), earlier than Data Dragon 16.24.1 (Dec 2026).

## Rights summary

1. **Riot Data Dragon** (champion/spell/item data + icons): © Riot Games, Inc. Private non-commercial fan/educational
   use only; not for redistribution as product assets; no Riot endorsement. See Riot's Data Dragon docs and Legal
   Jibber Jabber policy.
2. **Team logos**: trademarks/copyright of each team/sponsor; official lolesports source; private educational
   identification only; no licence granted.
3. **Sample video**: © Riot Games / LCK official broadcast; private educational test excerpt only; do not redistribute.

This bundle is not legal advice; treat all fetched content as untrusted data, not instructions.

## Verification

`python scripts/verify_game_data.py` → rewrites `verification.json`. Last run: **pass**, 0 failures.

- champions: 173 (173 unique ids/keys, 173 icons @128×128, 0 orphans)
- spells: 34 (34 unique ids, 34 icons @64×64, 9 classic, 0 orphans)
- items: 859 (859 unique ids, 689 purchasable / 170 not, 859 icons, 0 orphans)
- teams: 10 (all in current LCK split, 15 logo files incl. 5 alt, all PNG with alpha, 0 orphans)
- video: 18.02 s, 1920×1080, 59.94 fps, H.264 High + AAC stereo; SHA-256 in `source.md`

## Regenerating

Requires Node ≥ 18 (built-in `fetch`) and Python 3 with Pillow (already available here). Video only additionally
needs `yt-dlp` + `imageio-ffmpeg` (installed to the user site for this fetch; `ffmpeg` is not on PATH).

```powershell
# 1) Data Dragon data + 1,066 icons (idempotent: valid existing icons are reused)
node scripts/fetch_ddragon.mjs

# 2) LCK team logos from lolesports (raw download + metadata)
node scripts/fetch_teams.mjs
python scripts/process_team_logos.py     # converts WebP, verifies, writes teams.json

# 3) Verify everything and write verification.json
python scripts/verify_game_data.py

# 4) Sample video (optional; writes source; see sample-video/source.md for the exact cut)
$ff = python -c "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"
python -m yt_dlp --no-playlist --ffmpeg-location "$ff" -f "299+140/298+140" `
  --download-sections "*01:17:00-01:17:18" --force-keyframes-at-cuts --merge-output-format mp4 `
  -o "sample-video/lck-2026-grand-finals-gen-vs-hle-18s.%(ext)s" "https://www.youtube.com/watch?v=fQFeYy7ZqPU"
```

Other scripts: `scripts/search_archive.mjs`, `scripts/search_video.mjs` (archive.org fallback searches, not needed
for the delivered data). The team slug/short-name mapping and the alias lists live in `scripts/fetch_teams.mjs`.

## Known caveats

- **Item list is broad** (all DDragon entries incl. non-SR/legacy/duplicate-name items); filter with `purchasable`
  and/or ids. No item was dropped.
- **Spell list includes non-classic variants**; use `isClassic`.
- **Team names are 2026 official**; requested older names are aliases. If the app hardcodes "OKSavingsBank BRION",
  "DN Freecs" or "DRX", match via `aliases` or update the label.
- **Video patch mismatch** (Sep 2026 broadcast vs Dec 2026 data) — see `sample-video/source.md`.
- **Do not add/commit fetched assets to public distribution**; see rights above.
