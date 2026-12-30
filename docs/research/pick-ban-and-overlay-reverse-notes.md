# Nghiên cứu: cơ chế ban/pick (lol-pick-ban-ui) & reverse LoL HUD Overlay 1.3.2

Ngày: 2026-12-20. Mục đích: học cơ chế ban/pick và cách app free LoL HUD Overlay đọc HUD; tạm KHÔNG chạy/ tạo lại Tauri.

## 1. RCVolus/lol-pick-ban-ui (MIT, 286★, push cuối 2024-02)
Repo: https://github.com/RCVolus/lol-pick-ban-ui — clone ở `%TEMP%\lol-pick-ban-ui`.

### Kiến trúc
- `backend/` (Node/TS, Express + ws + `league-connect`):
  - `TickManager` poll `LeagueDataProviderService.getCurrentData()` mỗi **1 s**.
  - Nguồn: **LCU** (`GET /lol-champ-select/v1/session`) qua `league-connect` (đọc lockfile/port/password của LeagueClient), cần client đang chạy.
  - `Controller.applyNewState` → `converter.ts` biến session LCU thành state cho UI.
  - `WebSocketServer` (port 8999) phát: `newState`, `heartbeat` (1 s, đọc lại `config.json` để đổi team/tên/điểm không cần restart), `champSelectStarted`, `champSelectEnded`, `newAction`.
  - Chế độ **replay**: `--data ../recordings/<file>` dùng `ReplayDataProviderService` phát lại `dataPoints[]` đã ghi; phím `p` pause/unpause.
  - Ghi recording: `--record <name>` (`Recorder` lưu từng state + summoners).
- `frontend/` + `layouts/layout-volu-europe` (React): nhận WS `?backend=ws://localhost:8999`, convert placeholder ảnh, vẽ pick/ban theo `config.json`.
- `DataDragon` cache ảnh tướng/spell từ Data Dragon (`contentCdn`), auto cập nhật khi champion mới.

### Cơ chế dữ liệu ban/pick (từ converter.ts + recordings)
- LCU session có:
  - `myTeam[]` / `theirTeam[]`: `cellId` (blue 0..4, red 5..9), `championId`, `summonerId`, `spell1Id`, `spell2Id`.
  - `actions[][]`: mảng lồng nhau (các lượt có thể song song); flatten rồi mỗi action có `type` (`'ban'`/`'pick'`), `actorCellId`, `championId`, `completed`.
  - Mỗi team: `picks = myTeam/theirTeam.map(cell → Pick)` (5 slot); `bans = actions.filter(type==='ban' && actorCellId thuộc team này)`.
  - **Active action** = action đầu tiên chưa completed; `isActive` theo `actorCellId === cell.cellId` cho pick; ban active là ban đầu tiên chưa completed của team.
  - `timer`: `internalNowInEpochMs + adjustedTimeLeftInPhase - now` → giây còn lại.
  - `state`: suy từ vị trí action đầu tiên chưa xong: `BAN PHASE 1`/`BAN PHASE 2` (index ≤6 / >6), `PICK PHASE 1`/`PICK PHASE 2` (≤12 / >12).
- **Order chuẩn** (từ recording `tournament-draft.json`, myTeam=0..4 blue, theirTeam=5..9 red):
  - Bans phase 1: 6 ban xen kẽ (blue→red→blue→red→blue→red, actorCellId 0/5).
  - Picks: blue top (cell 0), red top (cell 5), red jungle (cell 6), blue jungle (cell 1), blue mid (cell 2), red mid (cell 7).
  - Bans phase 2: 4 ban xen kẽ (red→blue→red→blue).
  - Picks phase 2: đỏ 3 lượt rồi xanh 2 lượt (red support, blue bot, blue support, red bot — theo cellId 8/3/4/9).
  - Tổng 10 ban + 10 pick; `actions` flattened length 20.
- **Fearless / protect** (LoL HUD Overlay draft, không phải lol-pick-ban-ui gốc): LoL Pick-ban-ui chỉ có ban/pick LCU, không có fearless; repo mới có config team/coach/score/colors.
- `layouts/layout-volu-europe/src/convertState.js`: thêm placeholder splash/icon nếu thiếu ảnh; nối URL ảnh `/cache` với backend.
- `frontend-lib.js`: client WebSocket wrapper, sự kiện `Window.PB.on('newState'|'heartbeat', ...)`.

### Điểm có thể học cho project HUD LMHT
1. **Tách hẳn nguồn dữ liệu** khỏi phần vẽ: `DataProvider` (LCU/Replay) → `Controller` → state chuẩn → WebSocket/HTTP → UI. Hiện app của mình còn trộn đọc/vẽ trong `app.js`.
2. **Mô hình action flatten** + `completed` + `actorCellId` để biết lượt đang chọn; đơn giản và ổn định, không hard-code thứ tự ở UI.
3. **Timer** suy từ LCU (không tự đếm) → đúng khi pause/mạng lag; UI chỉ hiển thị.
4. **Replay recording** rất hữu ích để test giao diện không cần client (file JSON `dataPoints[]`).
5. **Phát state qua WebSocket + heartbeat** để config đổi nóng và front-end là trang web thuần.
6. **Placeholder ảnh** (splash vai trò, ban placeholder) tránh vỡ layout khi chưa có ảnh.
7. License MIT — có thể tham khảo cấu trúc, nhưng code TypeScript 2020 (Node 16, TypeScript 3.6 cũ); hiện repo `pushed_at` 2024-02, cần tự kiểm tra tương thích LCU mới.

### Hạn chế / lưu ý
- Chỉ hoạt động với LeagueClient đang chạy (LCU) — không đọc được ban/pick từ video replay. Muốn ban/pick từ video cần OCR HUD hoặc nguồn khác.
- Không có fearless tự động (nếu cần phải cài thêm logic từ LoL HUD Overlay / series record).
- WebSocket backend chạy local 8999; layout React cũ; repo không có test tự động (`npm test` báo lỗi).

## 2. Reverse LoL HUD Overlay 1.3.2 (miễn phí, closed-source)
Nguồn: installer `LoL-HUD-Overlay_1.3.2_x64-setup.exe` (9,491,136 bytes, sha256 `08d5f662...`). Không chạy installer; giải nén bằng 7-Zip NSIS (`7z x`) vào `%TEMP%\lol-hud-overlay-re\extracted`.
- App là **Tauri** (`lol-hud-overlay.exe` 16.2 MB, WebView2) + web tĩnh trong `web/` (~85 file), repo releases `penguinwokrs/lol-hud-overlay-releases` (chỉ data/releases).
- Cách đọc dữ liệu (từ strings + web):
  - **Game HUD**: dùng Live Client Data `https://127.0.0.1:2999` (`allgamedata`, `/events`), có nút ẩn/hiện game HUD.
  - **Screen reading (OCR)**: chính là phần HUD đọc từ ảnh chụp màn hình; config ROI cho 1920×1080:
    - `topHud`: dragons x 515/1404, grubs 660/1248, barons 590/1326, towers 739/1182, gold 802/1106 (y 8-14, w 35-60), poll 2000ms.
    - `scoreboardHud` (bảng điểm dưới): xs 795/1020, y 853, w 115, h 223, rowH 44; CS xs 880/1022, y 860, w 38 h 22.
    - `itemHud`: xs 626/1128, y 858, w 172, h 34, rowH 44, icon 24px, 6 slots; `ultHud`: xs 72/1847, ys 163,266,369,472,575, radii 5/7; `spellHud`: xs 15/1904, dys 3,26.
    - `reader.use='new'`: đọc số bằng **CNN trên `digits.json`**; item đọc theo slot (so khớp ảnh icon), slot có stack/forge; dragon relative matching.
    - Có `scaleRect` theo chiều cao game (900/1440/2160), `digits.json` có mẫu theo chiều cao (stack).
  - **Draft/ban-pick**: đọc LCU (`/lol-champ-select/v1/session`, `/lol-lobby/v2/lobby`, `/lol-gameflow/v1/session`) — `web/draft/model.js` `liveDraft()`. Có Fearless/protect: variant `fearless` ghi series.json, variant `protect` lưu `setup.json`; nguồn `web/draft/settings/rule.js`.
  - **Series**: `draft/series.js` + `/api/draft/series`; có swap_sides, lưu lịch sử.
  - Giao tiếp: web gọi `/api/*` của Rust (`/api/cmd`, `/api/version`, `/api/draft`, `/api/allgamedata`, `/api/read/...`); chỉ 1 HUD đọc screen cùng lúc (khóa `reads`), các HUD khác chỉ vẽ từ state `/api/events`.
  - Data cập nhật ngoài app: `https://raw.githubusercontent.com/penguinwokrs/lol-hud-overlay-releases/main/data/` (config/digits), updater `releases/latest/download/latest`.
- Kết luận: app này làm đúng mô hình mình muốn: **đọc HUD game (một nơi duy nhất), phát state cho nhiều scene**; ban/pick lấy từ LCU, không OCR.

## 3. Đề xuất cho HUD LMHT của mình (chưa áp code, chờ user chọn)
- Vì user tạm bỏ Tauri, hiện app web tĩnh (ui-trial) + desktop cũ không cần build; có thể làm **web-only** chạy local + OBS/vMix Browser Source.
- Học từ pick-ban-ui: tách backend nhỏ (Node/Express/WS hoặc 1 file server hiện có) cung cấp state draft từ LCU/replay; frontend HUD nhận state qua WS/HTTP; recording replay để test; timer từ LCU.
- Học từ LoL HUD Overlay: config ROI + digits CNN (mình đã có glyph CNN trong `ocr-training`), icon slot template; một reader phát state, nhiều HUD vẽ; scale theo chiều cao; fallback "unknown".
- **Ban/pick từ video**: cần OCR HUD draft (10 ô pick/ban + timer) — chưa có; nếu chỉ dùng LCU thì yêu cầu LeagueClient đang chạy; nếu muốn từ video cần thêm pipeline OCR bảng draft.
- Có thể mang recorder/replay của pick-ban-ui sang để test draft UI không cần client.

## 4. Bổ sung 2026-12-20: 2 repo mới + Chud Hud Manager
- **shoronpou/lol-broadcast-jp** (MIT): Node/TS local-only kit. `src/server/draft.ts` có state machine rõ: `TOURNAMENT_SEQ = BAN_1 (B R B R B R), PICK_1 (B R R B B R), BAN_2 (R B R B), PICK_2 (R B B R)`; lệnh `start/hover/lock/ban/undo/skip/swap/setRole`; `publicView()` chỉ phát cái được phép; `showEnemyHover=false` cho normal. `liveclient.ts`: poll Live Client 2999 bằng root CA Riot (`certs/riotgames.pem`), CN `rclient`; tránh request trùng loại, backoff theo loại; fetch `playerlist/eventdata/allgamedata/gamestats`. `cooldown-reader.ts`: đọc CD kỹ năng từ OBS screenshot qua worker thread (BMP nhẹ hơn PNG), gate trước khi chụp. Overlay: HUD 1920×1080 60fps, draft board, control panel, fixture offline, TTS, highlights, OBS autopilot.
- **KJHelgason/shark-league-broadcast** (NO LICENSE file → chỉ học khái niệm, không copy code): Python + Rust CV accelerator `_cv_native.pyd` (mspy/dxcam/PIL grab), `broadcast/ingest/screen_cv.py`: ROIs cố định 1920×1080 — HP bars y=206..212, 309..315, 412..418, 515..521, 618..624 (pitch 103), `hp_bar_dy=(52,58)`, `mana_bar_dy=(61,67)`, top gold x 730..825 / 1095..1190; đo fill ratio bằng HSV; phát hiện ult orb ready (center color), summoner ready; OCR team gold bằng bitmap glyph template; draft waterfall `drafter.lol` (RSC + Socket.IO guest) → LCU (`get_gameflow_phase`) → manual; `drafter.lol` được coi là nguồn draft ngoài (không OCR).
- **McJanrey/Chud-Hud-Manager** (UNLICENSED — chỉ học concept): Electron app, `server.js` ~133KB, OBS overlay `public/overlay.html?scene=auto&event=<id>` 1920×1080, control room, 13 scene, outputs fields JSON/XML/CSV write mỗi giây (`output/events/<id>/hud.*`), `league.js` đọc Live Client Data 2999 + tự ước lượng gold (không có per-player gold trong Live API) + item prices Data Dragon, `draft.js` đọc LCU lockfile (`/lol-champ-select/v1/session`), lưu history 20 phút để bù delay stream, `ocr.js` dùng Electron desktopCapturer + Tesseract cho game không có API. Bài học: tách nguồn/mô hình/overlay/control, xuất field phẳng cho vMix.
- **LoL HUD Overlay** (closed-source free, đã reverse ở mục 2): source hiện đã xác nhận từ strings: Tauri, Live Client `liveclientdata/`, LCU `champ-select/v1/session` + `gameflow`, updater GitHub releases, data tải từ raw.githubusercontent penguinwokrs/lol-hud-overlay-releases; config keys `ultHud`, `spellHud`, `topHud`, `scoreboardHud`, `itemHud`, `roleQuest`, `objectives`, `reader`.
- **Kết quả áp dụng**: đã xây `lol-esports-hud/web-kit/` — server Node built-ins (port 7780), LCU/replay draft, Live Client API + demo fixture, nhận bars từ `/video`, overlay 1920×1080 trong suốt, control room, fields JSON/XML/CSV ghi `output/` mỗi giây. Unit 22/22, e2e 14/14, bar-ocr video-only pass, ui-trial smoke pass.

## 5. Copy code MIT (2026-12-20, theo yêu cầu user "cái gì ăn cắp được ăn cắp đi")
- **Được phép copy (MIT)** — đã copy thật, kèm `LICENSE` + commit gốc ở `web-kit/third_party/` và `web-kit/THIRD-PARTY-NOTICES.md`:
  - **RCVolus/lol-pick-ban-ui** (commit `6ee10241fdea37c17d5d5ff38115c00689ce2fc7`): `recordings/tournament-draft.json` (đã dùng làm fixture replay từ trước) + 4 recording cũ archive ở `third_party/lol-pick-ban-ui/recordings/`; `backend/state/converter.ts`, `State.ts`, `Controller.ts`, `types/**` làm reference cho `lib/draft.cjs`.
  - **shoronpou/lol-broadcast-jp** (commit `1c5573fbc1356404f7026107ddd6bd8fd0984fbf`): `src/server/draft.ts` → port `web-kit/lib/draft-machine.cjs` (state machine ban/pick thủ công 20 lượt, hover/lock/ban/pass/undo/skip/deadline/swap/setRole/snapshot/reset, generation/revision/commandId, ẩn hover đối thủ mode normal); `draft-fixture.ts` + `tests/draft.test.ts` → port thành `test/manual-draft*.test.cjs`; `draft-http.ts` → `/api/draft/*`. Source gốc lưu ở `third_party/lol-broadcast-jp/`.
- **Không được copy (pháp lý)**: Chud-Hud-Manager (`"license": "UNLICENSED"`, không có LICENSE), shark-league-broadcast (không có LICENSE), LoL HUD Overlay (closed-source). Không có code nào của 3 nguồn này trong repo; chỉ dùng facts tự đo (ROI, tên field, endpoint).
- **Kết quả**: web-kit có thêm **draft thủ công không cần LCU** (UI ở control room + `/api/draft/*`), icon tướng map đúng theo `game-data/champions.json` (Renata Glasc → Renata.png, Wukong → MonkeyKing.png). Test: unit 36/36, e2e replay/video 14/14, e2e draft thủ công 16/16.
