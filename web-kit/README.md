# LoL web-kit (bản web-only, không Tauri/Electron, không cần npm install)

Bộ kit phát sóng LoL chạy hoàn toàn bằng **Node built-ins + trình duyệt**. Tauri tạm gác lại.
Có **draft thủ công** (không cần League Client) nhờ port state machine MIT từ `lol-broadcast-jp`; xem `THIRD-PARTY-NOTICES.md`.

## Chạy nhanh

```powershell
cd lol-esports-hud/web-kit
node server.cjs            # http://127.0.0.1:7780
```

Mở:
- `/` — **Control room** (cấu hình trận, trạng thái nguồn, replay draft, Fearless, bảng 10 người, fields)
- `/` cũng có **Draft thủ công**: bắt đầu → ban/pick/hover/pass/undo/skip → FINAL (swap, gán role) → LOADING/LIVE → dừng
- `/overlay` — **Overlay 1920×1080 trong suốt** cho OBS/vMix Browser Source: `http://127.0.0.1:7780/overlay`
- `/draft` — chỉ bảng ban/pick · `/hud` — chỉ HUD trận · `/video` — trang đọc video HUD gốc
- `/api/state`, `/api/events` (SSE), `/api/fields?format=json|xml|csv`
- File phẳng ghi mỗi giây: `output/hud.json`, `output/hud.xml`, `output/hud.csv`

Biến môi trường: `PORT` (default 7780), `HOST` (127.0.0.1), `LIVE_PORT` (2999), `LOL_LOCKFILE`, `LOL_INSTALL_DIR` (tìm lockfile LeagueClient). Có thể `POST /api/demo {enabled}` để bật/tắt fixture Live demo; không có LCU/Live thật thì server vẫn chạy với draft IDLE + Live demo (hoặc offline nếu demo tắt).

## Nguồn dữ liệu (5 repo/app user đưa + code MIT đã copy)

| Nguồn | Cách hoạt động | Ghi chú |
|---|---|---|
| **LCU draft** | Đọc `lockfile` (LeagueClient:pid:port:password:https) → HTTPS `127.0.0.1:<port>/lol-champ-select/v1/session`, poll 1 s, `rejectUnauthorized:false` chỉ local | Giống Chud Hud (`draft.js`) và pick-ban-ui (`league-connect`). Cần LeagueClient chạy + vào champ select. |
| **Replay draft (test)** | `fixtures/tournament-draft.json` (copy từ RCVolus/lol-pick-ban-ui, MIT) | `/api/replay/list` → `tournament-draft` (262 điểm); `/api/replay/start` → tự chạy 1 điểm/giây; `pause`, `next` (bước 1 điểm), `stop`. Các recording cũ khác của pick-ban-ui chỉ có 1 ban hoàn chỉnh nên không đưa vào replay (vẫn lưu ở `third_party/`). |
| **Draft thủ công** | State machine port từ `shoronpou/lol-broadcast-jp` `src/server/draft.ts` (MIT) → `lib/draft-machine.cjs` | `POST /api/draft/cmd` (`start`, `hover`, `lock`, `ban`, `pass` qua `ban` + `champ:null`, `undo`, `skip`, `next`, `deadline`, `swap`, `setRole`, `snapshot`, `reset`); `GET /api/draft`; `POST /api/draft/stop`. Có generation/revision, `commandId` chống gửi trùng, ẩn hover đối thủ ở mode `normal`. Không cần LCU. |
| **Live Client API** | `https://127.0.0.1:2999/liveclientdata/allgamedata`, poll 1 s | Spectator **không có** `activeplayer` (HP/mana chỉ có cho 1 người khi tự chơi); team kills/gold/clock lấy từ `allPlayers.scores` + `currentGold` (fixture demo) / `gameData`. Offline → fixture `fixtures/liveclient-demo.json`. |
| **Video HUD bars** | Trang `/video`: `<video>` 1920×1080 → canvas mỗi 250 ms → `HudBarOcr.readBars(...,{preset:'spectator'})` → `POST /api/bars` | Chỉ dùng HUD bên trái/phải chuẩn spectator (x=32..71 / x=1848..1887, hàng y=206+103·i). Không dùng LCK, không dùng ảnh tĩnh. |
| **Flat fields** | `lib/fields.cjs`: `champion_1..10`, `hp_1..10`, `mana_1..10`, `name_1..10`, `spell_1..10`, `item_1..10`, `ban_blue_1..5`, `pick_blue_1..5`, `blue_kills/red_kills/game_clock/...` | Ghi `output/hud.*` mỗi giây + `/api/fields`. |

Phần chưa có (ghi rõ để không hiểu nhầm): **champion/spell/items/level/KDA từ video** mới chỉ đọc được **HP/Mana bar**; kết quả tướng từ template match hiện chưa đủ tin cậy nên để trống. Ban/pick lấy từ **LCU** hoặc **replay**, không OCR từ video.

## Hai bộ overlay

1. **Overlay tự viết** — `/overlay`, `/hud`, `/draft`: `public/overlay.*`, `hud.html`, `draft.html`, tiếng Việt, trong suốt cho OBS/vMix.
   - Thanh debug `#legend` **ẩn mặc định**; chỉ hiện khi thêm `?debug=1`.
   - `render()` có cache chữ ký (config/live/sources, players, draft) nên chỉ cập nhật DOM khi dữ liệu đổi (không còn innerHTML mỗi 500 ms).
   - Bảng players rộng 1220 px, nền `.985` + scrim 80 px để không lộ scoreboard gốc của game.

2. **LoL HUD Overlay (UI nguồn đóng, dùng nội bộ)** — `/lol-hud-overlay/` (bản A, còn 2 ô camera) và `/lol-hud-overlay-nocam/` (bản B, ẩn 2 ô camera). Dữ liệu lấy qua `/lolhud-api/*` (adapter cung cấp allgamedata, hud, teams, read/top, ảnh LCU/DD relay). Thanh HP/Mana + gold cá nhân + spell + ngọc đã nối. Bản gốc chưa sửa: `third_party/lol-hud-overlay/web/`. (Bản `/lol-hud-overlay-original/` đã bỏ.)

## Mô hình draft (code MIT đã copy/port)

- **LCU** (`lib/draft.cjs: fromLcuSession`): port/adapt từ `RCVolus/lol-pick-ban-ui` `backend/state/converter.ts` (MIT) + recording `tournament-draft.json`; action đầu tiên chưa `completed` là lượt đang chọn; timer từ `internalNowInEpochMs + adjustedTimeLeftInPhase - now`.
- **Thủ công** (`lib/draft-machine.cjs`): port `DraftController` của `shoronpou/lol-broadcast-jp` (MIT) sang CommonJS, bỏ Data Dragon lookup (dùng `game-data/champions.json`), message tiếng Việt; giữ nguyên semantics: 20 lượt `B R B R B R` → `B R R B B R` → `R B R B` → `R B B R`, hover/lock/ban/pass/undo/skip/deadline/swap/setRole/snapshot/reset, generation + revision + `commandId`, timeline + summary, `showEnemyHover=false` cho mode `normal`. Overlay chỉ vẽ tướng đã chốt (hover hiện ở control room), `swapPending` vẫn vẽ tướng.
- **Fearless**: danh sách tướng đã dùng theo side qua `/api/series` (thêm/xoá tay; tự ghi sau ván là bước tiếp theo). Đổi bên xanh/đỏ: `/api/config/swap` (đổi tag/tên/wins/series và hoán đổi 2 nửa bảng).
- **Icon tướng**: map theo `game-data/champions.json` (`name`/`id` → `icon`) nên các tướng có tên hiển thị khác file như `Renata Glasc` → `Renata.png`, `Wukong` → `MonkeyKing.png` không còn vỡ ảnh.

## Bê từ 3 nguồn không license vào code (theo lệnh chủ dự án)

Đây là **port thuật toán/data** thành module của web-kit (không import file gốc); nguồn + commit + `SOURCE.md` nằm ở `third_party/`. Vì 3 repo này không có giấy phép (Chud `UNLICENSED`, shark không LICENSE, LoL HUD Overlay closed-source), phần port này để **dùng nội bộ**; không phát hành công khai khi chưa xin phép tác giả.

| Nguồn | Tinh hoa bê vào | File trong web-kit |
|---|---|---|
| **shark-league-broadcast** | Đọc thanh HP/Mana bằng HSV fill ratio (ngưỡng sát/v+hue: HP `s>=65,v>=75,hue 32..105|<16|>=165`; mana `s>=55,v>=70`; fill = cột phải cùng có >=30% pixel tô), ROI spectator gốc (row y=206+103·i, hp dy 52..58, mana dy 61..67, sidebar blue 31..60 / red 1847..1888), orb ult-ready (green mask >=18%), summoner-ready (brightness/saturation), và **đọc số vàng trên top bar** bằng template glyph 7×10 (0-9 + k, dấu chấm) → `45800` | `lib/vision.cjs`, `lib/gold-reader.cjs`, `public/vision-bundle.js` (bundle browser), `lib/vision-client.js`; `/video` có ô chọn **Reader: Shark HSV** |
| **Chud-Hud-Manager** | Bộ **field phẳng kiểu St. Clair League HUD** (`KILLS_LEFT`, `GOLD_LEFT`, `GOLD_RAW_LEFT`, `TURRETS_LEFT`, `TIMER`, `GAME_TIME_SECONDS`, `BO3_1_LEFT_WIN`, `P1_NAME`, `P1_CHAMPION`, `P1_LEVEL`, `P1_KDA`, `P1_CS`, `P1_GOLD`, `P1_DEAD`, `P1_RESPAWN`, `BAN_BLUE_1`, `PICK_RED_2`, …) xuất JSON/XML/CSV dạng header + 1 dòng dữ liệu; và **history 20 phút theo stream delay** (dedupe snapshot, `at(delayMs)` = bản mới nhất trước thời điểm đó) | `lib/fields-chud.cjs`, `lib/draft-history.cjs`; `GET /api/fields?format=chud|chud-xml|chud-csv`; `POST /api/config {delaySec}` → `state.draftDelayed` + fields `ban_*_live_*`/`pick_*_live_*`/`draft_phase_live`; file `output/hud-chud.json|xml|csv` |
| **LoL HUD Overlay** | Đọc config ROI của app (topHud/scoreboardHud/itemHud/ultHud/spellHud, `reader.use` digits CNN) để đối chiếu field/ROI; phần đó đã nằm trong `research/pick-ban-and-overlay-reverse-notes.md`, dùng làm dữ liệu thiết kế, chưa đưa thành module riêng | (config/ROI là facts, xem mục 2 research notes; không có code runtime mới) |

Lưu ý trung thực: template gold + HSV reader đã test bằng ảnh tổng hợp (đọc đúng `45.8k`, `12.3k`, `9.4k`; bar 50% đo ra 0.5). Trên 5 clip Viper có sẵn, vùng top bar không có chữ vàng đọc được (cụm sáng ở x≈1089..1193 là bảng điểm in-game) nên `readTopBarGold` trả `null` chứ không bịa số.

## API nhanh

- `GET /api/state` — toàn bộ state + `fields`
- `GET /api/events` — SSE `event: state` mỗi khi đổi (+ `: hb` 15 s)
- `POST /api/bars` — `{preset:'spectator', readings:[10]}`, TTL 2 s; quá hạn coi như mất (không vẽ số cũ)
- `GET/POST /api/config`, `POST /api/config/swap`, `GET/POST /api/series`
- `GET /api/draft`, `POST /api/draft/cmd`, `POST /api/draft/stop` — draft thủ công
- `GET /api/replay/list` — danh sách recording chạy được
- `POST /api/replay/start?name=tournament-draft|pause|next|stop`
- `POST /api/demo {enabled}` · `GET /api/health`
- `GET /api/fields?format=json|xml|csv`
- `GET /api/fields?format=chud|chud-xml|chud-csv` — field kiểu Chud/St. Clair
- `POST /api/config {delaySec}` — bật delayed draft (history 20 phút)

## Test

```powershell
cd lol-esports-hud/web-kit
node --test test/*.test.cjs      # 45 unit tests (draft thường + state machine port + vision/gold/fields-chud/history + server)
node test/e2e.cjs                # 14 e2e (Playwright/Edge) — replay draft + video bars → overlay
node test/e2e-manual.cjs         # 16 e2e — draft thủ công từ control room → overlay (start → 20 lượt → swap/role → LIVE → stop)
node ../legacy/ui-trial/hud-preview/bar-ocr-test.cjs   # video-only bar OCR (Viper clips)
```

Screenshots: `screens/overlay-bars.png`, `overlay-draft.png`, `overlay-manual.png`, `control.png`, `control-manual.png`, `video.png`.

## Credits & license

- **Đã copy code/data MIT** (license + commit + file gốc lưu ở `third_party/`, tổng hợp ở `THIRD-PARTY-NOTICES.md`):
  - **RCVolus/lol-pick-ban-ui** (MIT, commit `6ee10241…`): `recordings/tournament-draft.json` → `fixtures/`; `converter.ts`/types làm gốc cho `lib/draft.cjs`.
  - **shoronpou/lol-broadcast-jp** (MIT, commit `1c5573fb…`): `draft.ts` → `lib/draft-machine.cjs`; `draft-fixture.ts` + `tests/draft.test.ts` → test port; `draft-http.ts` → `/api/draft/*`; source gốc lưu ở `third_party/lol-broadcast-jp/`.
- **KHÔNG copy source code, nhưng CÓ copy UI/config** (dùng nội bộ, chờ phép tác giả nếu phát hành công khai): **LoL HUD Overlay** → `public/lol-hud-overlay/` (bản A, giữ camera), `public/lol-hud-overlay-nocam/` (bản B, bỏ camera), `public/lol-hud-overlay-original/` (gốc chưa sửa), `third_party/lol-hud-overlay/web/` (bản lưu); **Chud-Hud-Manager** (`UNLICENSED`) → `lib/fields-chud.cjs`, `lib/draft-history.cjs` (port thuật toán); **shark-league-broadcast** (no LICENSE) → `lib/vision.cjs`, `lib/gold-reader.cjs` (port thuật toán) + `third_party/shark-league-broadcast/`. Xem `THIRD-PARTY-NOTICES.md` mục "Sources with NO license (internal use only)".
- Không đọc bộ nhớ game, không can thiệp client; chỉ dùng local LCU lockfile, Live Client API local, và pixel HUD hiển thị.
