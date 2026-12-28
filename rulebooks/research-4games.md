# Nghiên cứu nguồn dữ liệu, repo, OCR và kiến trúc cho HUD 4 game

Ngày truy cập nguồn: **2026-12-28** (giờ Việt Nam). Mọi mốc "cập nhật" ghi theo trang hoặc repo lấy tại ngày này. Nhãn **chưa xác minh** = chưa kiểm chứng được từ nguồn chính thức.

## 1. Nguồn dữ liệu live & API hợp pháp

### Nguyên tắc chung (Riot)

- Riot Developer API Policy (trang `developer.riotgames.com/docs/lol`, truy cập 2026-12-28): sản phẩm phục vụ người chơi phải đăng ký sản phẩm với Riot dù có dùng API chính thức hay không; không tạo lợi thế cạnh tranh, không đọc dữ liệu ẩn khỏi người chơi, không làm app "data broker"; overlay tĩnh thì được, overlay trong game có dữ liệu realtime tác động hành vi bị xem là use case không duyệt.
- VALORANT developer policy (cùng ngày): API chính thức gồm VAL-CONTENT-V1, VAL-MATCH-V1, VAL-RANKED-V1, VAL-STATUS-V1; "Personal Key Applications are currently not supported"; không duyệt "scouting", "in-game apps and overlays that include any real-time data that would improve a player's performance immediately".
- Khuyến nghị cho dự án: **chỉ** dùng API chính thức + Overwolf GEP (đối tác) + ảnh màn hình/NDI của chính mình; không đọc bộ nhớ, không inject, không bắt gói tin. Kiểm tra lại điều khoản Riot/Overwolf trước khi phát hành công khai; repo hiện để riêng tư.

### 1.1 League of Legends (LMHT)

| Nguồn | Dữ liệu có | Giới hạn | Trạng thái/kiểm chứng |
|---|---|---|---|
| **Riot Live Client Data API** (`https://127.0.0.1:2999/liveclientdata/*`) | `allgamedata`: `gameData` (gameMode, gameTime, map), `events.Events` (BaronKill, DragonKill, TurretKilled...), `allPlayers[]` (championName, level, position, isDead, respawnTimer, items, runes, scores{kills,deaths,assists,creepScore,wardScore}, summonerSpells, team); activePlayer: currentHealth/maxHealth, resourceValue/resourceMax/resourceType, currentGold, abilities | Chỉ chạy khi client đang trong trận; `allPlayers` không có currentHealth/maxHealth/resourceValue/resourceMax/currentGold từng người; không có minimap; hành vi khi spectator thuần chưa xác minh | Tài liệu chính thức `developer.riotgames.com/docs/lol`, truy cập 2026-12-28 |
| **Riot Replay API** (`/replay/*`) | điều khiển camera, playback, render, sequence; cần bật `EnableReplayApi=1` | Không cho số liệu người chơi | Cùng tài liệu trên; xác nhận có trong docs 2026-12-28 |
| **League Client API (LCU)** | lobby, champ select, client state | Riot ghi rõ "not officially supported for use with third party applications", không bảo đảm uptime/tài liệu/thay đổi; chỉ local | `developer.riotgames.com/docs/lol` mục League Client API, 2026-12-28 |
| **Riot Tournaments API** | tạo tournament code, nhận callback kết quả sau trận, lobby events | Không phải nguồn live trong trận; cần key + URL callback công khai | Cùng tài liệu trên, 2026-12-28 |
| **Overwolf GEP (LoL, Game ID 5426)** | `live_client_data` (active_player, all_players, events, game_data), `team_frames` (cooldown ult từng người), `jungle_camps` (kể cả Dragon, Baron, Rift Herald, VoidGrubs, Atakhan), kill/death/respawn/assist/gold/minions/level/teams, announcer, match_clock, damage/heal, chat, panel_location | GEP là SDK của Overwolf, app phải chạy trong hệ sinh thái Overwolf; một số event/field có thể trễ hoặc thiếu; "live_client_data" là dữ liệu nhận từ client nên phụ thuộc chế độ chơi | `dev.overwolf.com/.../supported-games/league-of-legends/` truy cập 2026-12-28 |
| **Riot Games Open Access (powered by GRID)** | dữ liệu esports chính thức cho broadcast, theo tài liệu tham chiếu cộng đồng | Phải đăng ký/điều khoản sau đăng nhập (riot.grid.gg); dữ liệu bị trễ theo người dùng cung cấp — **chưa xác minh** mức trễ và điều khoản | `https://riot.grid.gg/` (trang JS trống khi truy cập 2026-12-28); `https://grid.gg/plans/` (truy cập 2026-12-28) |
| **GRID Open Access/plans** | Media plan: LIVE API, WebSocket, live data feed, Live Replay API; pricing theo hợp đồng | Không self-service miễn phí; bảng giá "custom-priced"; không dùng cho betting ở media plan | `https://grid.gg/plans/`, 2026-12-28 |
| **Riot Esports API (lolesports)** | dữ liệu lịch/giải đấu qua endpoint frontend | Không thấy tài liệu chính thức trong developer portal; **chưa xác minh** chính sách | Chưa xác minh |

**Giải pháp thực tế cho giải phong trào/bán chuyên:** một máy có client đang spectator/trong trận chạy Live Client Data API cho KDA/CS/đồ/runes/thời gian; HP/Mana/Vàng/Minimap phải OCR. Nếu có máy observer riêng, chạy Overwolf GEP hoặc dùng overlay đọc ảnh; không cần đọc bộ nhớ.

### 1.2 Teamfight Tactics (TFT)

| Nguồn | Dữ liệu có | Giới hạn | Trạng thái |
|---|---|---|---|
| **Overwolf GEP (TFT Game ID 28164; PBE 28162)** | `roster.player_status` (health, xp, localplayer, rank, tag_line cho tất cả người chơi), `me` (health, gold, xp, rank), `store.shop_pieces`, `board.board_pieces`, `opponent_board_pieces`, `bench.bench_pieces`, `item_bench`, `carousel_pieces`, `match_info` (round_type, round_outcome, battle_state, players_tagline, battle_stats, board_spectate...), `end_game.tft_end_game_stats` | **Augment data: Overwolf docs ghi rõ "DO NOT include augment data support" — hiển thị trên app bên thứ ba là vi phạm Riot TOS**; traits chỉ có trên client standalone (UE5); rank index của một số người chơi chỉ chính xác khi kết thúc; `match_end` không hoạt động ở custom (theo docs trang Valorant; với TFT cần tự kiểm) | `dev.overwolf.com/.../supported-games/teamfight-tactics/` truy cập 2026-12-28 |
| **Riot Live Client Data API** (nếu client còn cung cấp) | như LoL, khi TFT còn nằm trong client LMHT | TFT chuyển sang client riêng từ 04/11/2026 (người dùng cung cấp; **chưa xác minh** thông báo chính thức) → code dựa vào cửa sổ LMHT phải kiểm tra lại | Chưa xác minh |
| **Riot API TFT (match)** | dữ liệu sau trận | Không live | `developer.riotgames.com/apis`, truy cập 2026-12-28 (không kiểm tra từng endpoint) |
| **GRID / Riot Open Access** | dữ liệu giải TFT | Chưa xác minh có trong Open Access hay không | Chưa xác minh |

**Giải pháp thực tế:** Overwolf GEP là nguồn cấu trúc gần nhất, nhưng bị giới hạn dữ liệu augment (không được hiển thị) và một số field chỉ có trên client standalone. Không có GEP thì OCR/ spectator + nhập tay. Với custom/giải nhỏ, chạy Overwolf trên máy observer (nếu có) hoặc dùng OCR.

### 1.3 VALORANT

| Nguồn | Dữ liệu có | Giới hạn | Trạng thái |
|---|---|---|---|
| **Riot API chính thức** | `val/content/v1/contents` (nội dung tĩnh), `val/match/v1/matches/{id}`, matchlist, recent-matches, ranked leaderboards, `val/status/v1/platform-data` | Toàn bộ là dữ liệu sau trận/static/status, không có dữ liệu live trong vòng | `developer.riotgames.com/docs/valorant`, 2026-12-28 |
| **Overwolf GEP (VALORANT)** | `round_number`, `score`, `match_score`, `round_phase` (shopping/combat/end/game_end), `team` (attack/defense), `match_outcome`, `scoreboard` (kills/deaths/assists, money, shield, weapon, alive, spike, ult_points/ult_max, team, character...), `roster`, `kill_feed`, `map`, `observing` (custom/coach), `planted_location`, `spike_planted/defused/detonated`, `abilities` của local player, `health` của local player | Không có "spike timer" đếm ngược; shield/kỹ năng của người khác bị giới hạn (enemy shield mặc định, weapon chủ yếu cho local/teammate); `match_end` không hoạt động ở custom/training; `observing` chỉ custom | `dev.overwolf.com/.../supported-games/valorant/` truy cập 2026-12-28; changelog cập nhật 2025-07 (trang cập nhật 2026-05-10) |
| **GRID / Riot Open Access** | dữ liệu esports chính thức cho VALORANT | Cần đăng ký; dữ liệu trễ (người dùng cung cấp, **chưa xác minh**) | `https://riot.grid.gg/` (2026-12-28) |
| **In-game API nội bộ** (các repo như techchrism/valorant-api-docs, HeyM1ke/ValorantClientAPI) | endpoint client dùng nội bộ | Không phải API công khai; rủi ro ToS/ổn định; **không khuyến nghị** cho sản phẩm công khai; chính sách Riot với app realtime overlay không duyệt | Chưa xác minh điều khoản cụ thể; repo truy cập 2026-12-28 |

**Giải pháp thực tế:** observer client + Overwolf GEP (nếu có) cho điểm/kinh tế/KDA/round; spike timer (nếu cần) đọc OCR từ HUD hoặc để operator bấm. Không dùng in-game API nội bộ cho phát sóng chính thức.

### 1.4 Liên Quân Mobile (Arena of Valor)

| Nguồn | Dữ liệu có | Giới hạn | Trạng thái |
|---|---|---|---|
| **API chính thức** | Không tìm thấy API live/spectator công khai trên trang Garena VN hoặc tài liệu công khai | Phải OCR/observer/nhập tay; API nội bộ cho ban tổ chức **chưa xác minh** | Trang chủ Garena VN, 2026-12-28 |
| **MLuc24/lien-quan-data** | JSON tĩnh: 129 tướng, 112 trang bị, 88 ngọc, 11 phép, 1 số badge, 1 số mode | Không phải live data; license file MIT (GitHub metadata ghi NOASSERTION/Other) | Truy cập 2026-12-28 |
| **Overwolf GEP** | Không có Liên Quân trong danh sách supported games | — | `dev.overwolf.com/.../game-events-status-health`, 2026-12-28 |
| **Giải pháp thực tế** | Thu ảnh từ PC/phone capture, OBS/NDI, hoặc overlay tự vẽ + operator nhập; giải chuyên nghiệp dùng spectator của game | Không có API cấu trúc | Chưa xác minh cách làm của từng đài |

### 1.5 Tóm tắt có local spectator API hay không

| Game | Local API? | Live data chính thức? |
|---|---|---|
| LMHT | Có (Live Client Data API 2999; LCU không chính thức) | Có local; esports qua Riot/GRID |
| TFT | Không xác nhận sau khi tách client (2026-11-04) | Overwolf GEP; Riot Open Access chưa xác minh |
| VALORANT | Không | Chỉ post-game/static; Overwolf GEP; GRID/Open Access |
| Liên Quân | Không | Không thấy API công khai |

## 2. Dự án GitHub tham khảo

Số sao/ngôn ngữ/license/pushed lấy từ GitHub API ngày 2026-12-28. Cột "Tái sử dụng" chỉ nói về license bản quyền, không thay thế kiểm tra ToS Riot/Overwolf.

### LMHT

| Repo | Ngôn ngữ | License | Cách lấy dữ liệu | Tái sử dụng |
|---|---|---|---|---|
| [floh22/LeagueBroadcast](https://github.com/floh22/LeagueBroadcast) (222★) | C# | **MIT** | README nói dùng **memory reading** + LCU; tác giả ghi chú không còn khả thi do Vanguard | Code MIT dùng được, nhưng **phương pháp đọc bộ nhớ không dùng** |
| [RCVolus/league-prod-toolkit](https://github.com/RCVolus/league-prod-toolkit) (165★) | TypeScript | **MIT** | Riot API/LCU + Live Client; README lưu ý nhiều tính năng ảnh hưởng bởi việc bỏ LiveEvents API và Vanguard | Tái sử dụng được (MIT) |
| [RyeRaven/lol-broadcast-hud](https://github.com/RyeRaven/lol-broadcast-hud) (2★) | JavaScript | **GPL-3.0** | LCU + Live Client Data API + Data Dragon | GPL copyleft: chỉ dùng nếu chấp nhận ràng buộc GPL; nếu không chỉ tham khảo ý tưởng |
| [RCVolus/lol-pick-ban-ui](https://github.com/RCVolus/lol-pick-ban-ui) (286★) | TypeScript | **MIT** | replay fixture + mock data cho draft | Tái sử dụng được |
| [shoronpou/lol-broadcast-jp](https://github.com/shoronpou/lol-broadcast-jp) (0★) | TypeScript | **MIT** | Live Client Data API 2999 + LCU + Data Dragon + OBS | Tái sử dụng được |
| [bluestand-jp/OpenForestUI](https://github.com/bluestand-jp/OpenForestUI) (2★) | C# | **MIT** | UI framework/overlay cho LMHT | Tái sử dụng được |
| [penguinwokrs/lol-hud-overlay-releases](https://github.com/penguinwokrs/lol-hud-overlay-releases) (22★) | — | **không có license** | app phát hành (closed) | Chỉ tham khảo ý tưởng; không copy code/asset |

### TFT

| Repo | Ngôn ngữ | License | Cách lấy dữ liệu | Tái sử dụng |
|---|---|---|---|---|
| [Just2good/TFT-Overlay](https://github.com/Just2good/TFT-Overlay) (630★, stopped 2021) | C# | **GPL-3.0** | overlay tracker; cũ, không còn hợp set hiện tại | GPL; chủ yếu tham khảo |
| [jfd02/TFT-OCR-BOT](https://github.com/jfd02/TFT-OCR-BOT) (339★, archived 2024) | Python | **GPL-3.0** | OCR màn hình + LCU auto queue | GPL; tham khảo |
| [HamieXD/tft-ai-coach](https://github.com/HamieXD/tft-ai-coach) (7★, 2026-09) | Rust | **MIT** | README nói chỉ chụp màn hình thụ động, không đọc memory/DLL/sniff; có Gemini | Tái sử dụng được (MIT) |
| [HuanNan520/jcc-replay-analyst](https://github.com/HuanNan520/jcc-replay-analyst) (7★, 2026-06) | Python | **MIT** | VLM + OCR + CV | Tái sử dụng được (MIT) |

### VALORANT

| Repo | Ngôn ngữ | License | Cách lấy dữ liệu | Tái sử dụng |
|---|---|---|---|---|
| [deepsidh9/Live-Valorant-Overlay](https://github.com/deepsidh9/Live-Valorant-Overlay) (119★, 2022) | Python | **MIT** | in-game/spectator API + OCR (Tesseract/easyocr) | Code MIT nhưng nguồn in-game API rủi ro ToS; kiểm tra trước |
| [Mushao1010/valorant-hud](https://github.com/Mushao1010/valorant-hud) (7★, 2026-09) | Python | **GPL-3.0** | chụp cửa sổ game, OCR scoreboard (PaddleOCR + OpenCV), WebSocket | GPL; tham khảo kiến trúc OCR |
| [techchrism/valorant-api-docs](https://github.com/techchrism/valorant-api-docs) (594★, 2024) | TypeScript | **MIT** | tài liệu endpoint client nội bộ | Chỉ tham khảo; không dùng endpoint nội bộ |
| [Ryth-cs/Valorant_Observer_Custom_HUD](https://github.com/Ryth-cs/Valorant_Observer_Custom_HUD) (13★, 2020) | JavaScript | **không có license** | HUD overlay observer | Chỉ tham khảo |
| [frajAnwar/valorant-esports-hud](https://github.com/frajAnwar/valorant-esports-hud) (0★, 2026-12) | TypeScript | **không có license** | OBS WebSocket screenshot + Windows capture + Overwolf GEP | Chỉ tham khảo |

### Liên Quân Mobile

| Repo | Ngôn ngữ | License | Cách lấy dữ liệu | Tái sử dụng |
|---|---|---|---|---|
| [MLuc24/lien-quan-data](https://github.com/MLuc24/lien-quan-data) (29★, cập nhật 2026-12-28) | JavaScript | **MIT** trong file LICENSE (GitHub báo Other/NOASSERTION) | crawl trang Garena/wiki, JSON tĩnh: tướng/items/arcana/spells/modes | Tái sử dụng được (MIT), không phải live |
| [ooferyoofery/AoV-Draft-Simulator](https://github.com/ooferyoofery/AoV-Draft-Simulator) (0★, 2026-08) | TypeScript | **không có license** | nhập tay, giả lập ban/pick | Chỉ tham khảo |
| [Thien21112005/aov-metaforge](https://github.com/Thien21112005/aov-metaforge) (1★, 2026-11) | JavaScript | **không có license** | nhập tay, simulator draft | Chỉ tham khảo ý tưởng |
| [imvixtor/aov_drafter](https://github.com/imvixtor/aov_drafter) (1★, 2026-07) | JavaScript | **không có license** | draft simulator | Chỉ tham khảo |
| Các repo mod/cheat AOV (SourceCheatAOV, ZYGISK-AOV...) | — | — | đọc/sửa bộ nhớ | **Không dùng**, trái yêu cầu không đọc bộ nhớ/ToS |

## 3. OCR / Computer Vision

Chi tiết ROI và toạ độ: xem `ocr-regions.md`. Tóm tắt:

### Vùng dễ OCR (1080p)

- **LMHT**: thanh HP/mana sidebar (ROI đã đo: x 31..60 xanh, 1847..1888 đỏ; hàng y 206/309/412/515/618; HP y+52..58; mana y+61..67); minimap crop 1650..1910 × 808..1068; số kills/clock trên top bar **chưa hiệu chuẩn** (code hiện tại là heuristic); KDA/CS vùng bảng dưới đã có toạ độ cũ nhưng chưa tái kiểm chứng.
- **TFT**: máu/cấp/vàng người chơi (góc dưới trái), stage/round timer (trên giữa), bảng 8 người (mép phải), shop (dưới giữa), sân đấu; tất cả **ước lượng/chưa đo** sau khi đổi client 2026-11-04.
- **VALORANT**: điểm vòng + đồng hồ (trên giữa), spike timer (cạnh đồng hồ khi đặt), máu/giáp (dưới trái/giữa), KDA/kinh tế/loadout; **ước lượng/chưa đo**.
- **Liên Quân**: bố cục phụ thuộc bản phát sóng; minimap, tỉ số/đồng hồ, bảng KDA/trang bị, thanh máu; **chưa đo**.

### Hướng cho máy broadcast nhẹ

1. Dùng dữ liệu cấu trúc trước (Live Client API/Overwolf/GEP); OCR chỉ bù phần thiếu.
2. HSV threshold cho thanh HP/mana (nhẹ CPU, đã chạy tốt với spectator LoL).
3. Template matching cho icon/nút/thanh; cập nhật template theo patch.
4. CNN/ONNX nhỏ cho chữ số (WASM hoặc service Python/ONNX Runtime) — nhẹ hơn OCR tổng quát, phù hợp kills/clock/tiền/KDA.
5. Tesseract.js: chỉ dùng cho text dài/tên người chơi, không hợp số động; PaddleOCR mạnh nhưng nặng, chỉ chạy Python service riêng nếu máy đủ khỏe.
6. Đọc ổn định 2–3 frame trước khi nhận; trả `null` nếu không đọc được; không bịa số.

### Rủi ro khi game update

- Đổi layout/scale/font → ROI/template lệch; cần ROI profile theo patch, test bằng ảnh mẫu mỗi lần update.
- TFT sang client standalone (04/11/2026) → cửa sổ/crop cũ có thể sai.
- Màu/độ sáng đổi → HSV lệch; dùng ngưỡng linh hoạt + nhiều kênh màu.
- Thời gian spike/timer ngắn → ưu tiên GEP event hơn OCR nếu có.

### Code TFT bằng Python: giữ service riêng hay port sang Node?

Khuyến nghị **giữ làm service riêng trước**, vì:
- Code đã chạy được và đẩy được sang vMix — port sang Node có rủi ro mất ổn định, tốn thời gian, khó dùng lại OpenCV/Paddle/ONNX.
- Python có hệ sinh thái CV/OCR tốt hơn; Node chỉ cần nhận JSON qua local HTTP/SSE/WebSocket từ service Python, chuẩn hoá vào `tft-adapter`.
- Nếu máy broadcast yếu: giữ ROI nhỏ, tần suất thấp, dùng HSV/template + model ONNX nhỏ; không chạy PaddleOCR toàn khung.

Chỉ port sang Node khi: cần đóng gói 1 file/1 tiến trình duy nhất, không muốn cài Python trên máy thi đấu, hoặc model đã gọn chạy được ONNX Runtime Web/WASM; khi đó port dần phần ROI/crop + model, giữ service Python song song để đối chiếu.

## 4. Kiến trúc dùng chung cho 4 game

### 4.1 Luồng dữ liệu

```
[LoL Live Client API / LCU] ─┐
[Overwolf GEP: LoL/TFT/VAL] ─┼→ adapter tương ứng → Normalized Store → SSE /api/events → Overlay HTML 1920×1080
[OCR/Python service: TFT/LQMB/VAL/LoL] ─┘          ↘ /api/state, /api/health, /api/fields
[Manual control room (AOV/VAL ban/pick...)] ──────↗
```

- Mỗi adapter cô lập nguồn dữ liệu, chỉ xuất `GameState` chuẩn hoá; overlay không biết nguồn.
- Server Node.js giữ store, SSE, timer, draft engine, output `hud.json/xml/csv` (nếu cần) và control room chung.
- Overlay Browser Source 1920×1080 trong suốt, đọc SSE; mọi giá trị thiếu là `null` → HUD hiện trống/`?`.

### 4.2 Data schema chuẩn hoá (đề xuất)

```json
{
  "schemaVersion": "1.0",
  "game": "lol|tft|valorant|aov",
  "matchId": "string|null",
  "seq": 42,
  "ts": 1790000000000,
  "source": { "primary": "liveclient|overwolf|ocr|manual", "stale": false, "confidence": 0.99 },
  "clock": { "gameTimeSec": 1021, "round": 5, "phase": "combat", "display": "17:01", "direction": "up|down" },
  "teams": [
    { "id": "blue", "tag": "GEN", "score": { "kills": 6, "gold": 35700, "towers": 1, "rounds": 7 }, "objectives": { "dragons": ["infernal"], "soul": null, "baron": null, "elder": null, "grubs": 3 } },
    { "id": "red", "tag": "HLE", "score": { "kills": 7, "gold": 35300, "towers": 1, "rounds": 5 }, "objectives": {} }
  ],
  "players": [
    {
      "id": "p0", "team": "blue", "slot": 0, "name": "GEN Kiin", "entity": "Garen",
      "level": 12, "isDead": false, "respawnSec": 0,
      "hp": { "ratio": 0.67, "value": null, "max": null },
      "resource": { "kind": "mana|energy|fury|white|none", "ratio": 0.57, "value": null, "max": null },
      "kda": { "kills": 2, "deaths": 2, "assists": 4 }, "cs": 162, "gold": 5604, "wardScore": 10,
      "items": [{ "id": 3748, "icon": "..." }], "trinket": { "id": 3340 },
      "runes": { "keystone": "Conqueror", "secondary": "Resolve" },
      "spells": ["SummonerFlash", "SummonerDot"], "ultReady": true,
      "extra": {}
    }
  ],
  "objectives": { "baron": { "owner": "blue", "remainSec": 120 }, "spike": { "state": "planted|defused|carried", "site": "A", "timer": null } },
  "draft": { "phase": "BAN_2", "activeSlot": { "type": "ban", "side": "red", "index": 1 }, "bans": {}, "picks": {}, "seriesLocked": {} },
  "meta": { "patch": "26.24|16.24.1|...", "client": "standalone|league|unknown" }
}
```

- `players[].level` không giới hạn 18; `items` là mảng động (không hardcode 6/7); `hp/resource` cho phép ratio hoặc value/max; `source.stale` bật khi quá TTL.
- `clock.direction`: LoL/AOV tăng, VAL giảm, TFT theo round/stage.

### 4.3 Adapter pattern

| Adapter | Nguồn chính | Nguồn bù | Ghi chú |
|---|---|---|---|
| `lol-adapter` | Live Client Data API (KDA/CS/items/runes/spells/gameTime/events) | Overwolf GEP (team_frames, jungle_camps) hoặc OCR (HP/mana/gold/minimap) | LCU chỉ cho champ select |
| `tft-adapter` | Overwolf GEP (nếu có); Python OCR service (fallback) | manual | Không hiển thị augment (theo ToS); cần client standalone ID 28164 |
| `val-adapter` | Overwolf GEP (scoreboard/round/spike events) | OCR spike timer/manual | Không dùng in-game API nội bộ cho sản phẩm công khai |
| `aov-adapter` | Manual + OCR (capture) | static data MLuc24 | Không có API live |

Mỗi adapter expose cùng interface `read() → Partial<GameState>` + `health()`; lỗi adapter → giữ giá trị cũ có `stale` sau TTL hoặc `null`.

### 4.4 Ban/Pick engine dùng chung

- Engine turn machine cấu hình theo giải (xem `ban-pick-engine.md`): `banCountPerSide`, `banOrder`, `pickOrder`, `timeMs`, `onExpire`, `undoWindowMs`, `swapAllowed`.
- Preset dự án cho Liên Quân: **4 ban/đội, Global Ban-Pick BO7**; LoL: cấu hình theo điều lệ giải (Fearless/Global Ban-Pick bật/tắt).
- Lưu series history để khoá tướng các ván sau; undo snapshot; swap pick; SSE phát state cho overlay.
- Nguồn nhập: LoL LCU/control room; Liên Quân control room (bắt buộc, vì không có API ban/pick). Engine không phụ thuộc nguồn.

### 4.5 Vận hành cho giải phong trào/bán chuyên

- Không có máy observer riêng: 1 PC chạy game + Node + Browser Source; LoL dùng Live Client API + OCR; TFT/VAL/LQMB dùng OCR/Overwolf + operator.
- Có máy observer riêng: chạy Overwolf GEP (LoL/TFT/VAL) trên máy observer, đẩy HTTP/WebSocket về Node; giảm tải OCR.
- Máy broadcast yếu: ưu tiên HSV/template + model ONNX nhỏ; chạy Python OCR service riêng qua localhost, không nhúng nặng vào OBS; giữ overlay HTML nhẹ (chỉ SSE + DOM tối ưu).
