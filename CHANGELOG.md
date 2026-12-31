# Changelog

## 2026-12-31 — v1.0.0-beta.5

### Kinh tế vàng Season 2026 & Live Client API
- Nâng cấp công thức ước tính vàng 3 tầng (SR `CLASSIC`: `500G`, `2.04 G/s` từ `65s`, giá CS tăng dần; `ARAM`/`KIWI`: `1400G`, `7.6 G/s` bao gồm vàng hưởng ké lính chết).
- Khử trùng sự kiện `ChampionKill` (cặp killer/victim trong `2.5s`) và mục tiêu lớn khi tua replay; neo vàng từng người theo Top-Bar team gold (`goldBlue`/`goldRed`) và chặn số OCR lỗi (`< 75%` giá đồ hoặc `> 1.75×` ước tính).
- Đọc chuẩn `FirstBlood` (`Recipient`), chia tiền Assist đúng theo `Assisters.length`, cộng vàng quest đồ Hỗ Trợ (`3865..3877`), theo dõi tiêu hao bình máu/mắt/dược phẩm.
- Bỏ hẳn OCR bảng vàng dưới (`playerGold`); `laneDiffs` luôn dùng vàng ước tính neo theo Top-Bar OCR để bảng Spectator luôn giữ ở **tab Trang Bị**.
- Sửa `resolveManaKind()` mặc định về `'mana'` (bỏ `draven: 'none'`, thêm `reksai: 'fury'`) và ép `hp = 0, mana = 0` khi `isDead`.

### Đọc CS, stack & cooldown đồ (tab Trang Bị)
- Port bộ nhận chữ số `16×12` L1 từ **Farmy (MIT)** sang `hud/lol/public/farmy-digits.js` (chạy 10 ô CS thật mất `~17ms`, không cần WASM; fallback sang ONNX nếu mơ hồ).
- Nâng cấp `hud/lol/public/gold-reader.js`: nối thành phần 8-lân cận + gộp mảnh `vGap <= 2`, giữ chữ `"1"` mảnh, lọc softmax (`0.50–0.70`), thêm `readStackModel()` với gom nhóm chữ số liền kề từ phải sang trái (`maxGap`) để hỗ trợ số stack 1–4 chữ số.
- Mở rộng vùng crop stack (`padL = 14px`, `sy = r.y + r.h * 0.25`) + fallback ngưỡng `155 → 175` (tách chữ dính như `144`) và vẽ khung crop thực tế lên `/lol/ocr`.
- Tự động gắn cờ `stackable` (bao gồm `3084` Khổng Thần, `3070` Nước Mắt, `3119`/`3121` Mùa Đông Vĩnh Cửu...) và `active` từ API; hiển thị badge `count` (bình máu/mắt), `stacks` vàng và vòng quét cooldown `conic-gradient` trên HUD.
- Khoá `displayCol` theo thứ tự bảng Spectator, dọn `stackStreak` & `itemStacks` khi đổi trận/tua lùi replay, thêm high-water mark cho đồ chỉ tăng stack và chặn số nhiễu `< 10` của Khổng Thần.

### Tối ưu hiệu năng & OCR service
- Hạ vòng quét `ocr.js` xuống `100ms` (10Hz), bỏ vẽ overlay khi tab ẩn, throttle SSE `broadcast()` `100ms`, cache layout 1080p để khoá tức thì.
- `ocr-service/rois.json` & `worker.py`: mặc định chỉ quét 5 ô `det: false` trên thanh đỉnh (thêm cờ `--full-table` nếu cần quét đủ 27 ROI).

### Rà soát & sửa lỗi toàn bộ mã nguồn
- Sửa 4 nút mở nhanh trên Dashboard (`hud/public/index.html`) từ `open(...)` sang `openApp(...)` để không gọi nhầm `document.open()` làm trắng trang.
- Khử trùng ngữ nghĩa `HordeKill` / `DragonKill` / `BaronKill` trong vòng lặp mục tiêu của `hud/lol/server.cjs` và xoá `eventStartGold` khi đổi trận / tua ngược replay.
- Sửa đảo kênh BGR ↔ RGB khi bắt màn hình (`--source screen`) trong `ocr-service/worker.py`.
- Lưu `itemStacks` / `itemCds` theo `${idx}:id:${itemId}` để không mất/lệch stack khi đổi slot đồ; đồng bộ `sources.ocrGoldFresh` với `validOcrBlue` / `validOcrRed`.
- Bảo vệ server: giới hạn `readBody` `1 MB`, giải mã `decodeURIComponent` an toàn ở `lol`/`aov`, trả `416` cho `Range` header không hợp lệ (`lol`/`draft`).
- Bổ sung ô chỉnh Seed & Logo 2 đội trong Control Room LMHT (`bestOf` mặc định `3`); hardening AOV OCR Binder (`textContent`, clamp toạ độ, `URL.revokeObjectURL`).
- Tối ưu hiệu năng: tái sử dụng `ocrScratchCanvas` trong `hud/lol/public/ocr.js`, xoá code chết (`stats()`, `whiteSectors`), cập nhật DOM tại chỗ trong `renderRoster()` (`hud/lol/public/hud.js`) để tránh dựng lại `innerHTML` ở 10Hz.
- Đồng bộ `hud/package.json` lên `1.0.0-beta.5` và thêm `ocr-training/` vào `.gitignore`.

### Kiểm thử
- `hud/draft` + `hud/lol` + `hud/aov` + `hud` gateway: **`53/53` pass** (`python -m py_compile ocr-service/worker.py` pass).

## 2026-12-30 — v1.0.0-beta.4

### Ước lượng gold player
- Lane diff fallback khi OCR bảng dưới chưa fresh: ước lượng từ thời gian, CS, K/D/A, item.
- Bổ sung mô hình shutdown bounty và giảm vàng hạ gục theo death-streak từ event ChampionKill; giá trị là xấp xỉ vì Live API không trả bounty.

### OCR service PP-OCRv5
- Thêm `ocr-service/`: worker Python + ONNX Runtime, PP-OCRv5 det mobile + latin rec mobile.
- `rois.json` cho lol/aov/valorant/tft; tái sử dụng ROI LoL/AOV đã bind.
- Worker đọc ROI theo dòng, không tách glyph; parse gold, gold trong ngoặc, clock, KDA, CS, stage TFT, tên.
- POST payload chuẩn về `/lol/api/ocr` / `/aov/api/ocr`; benchmark LoL đúng 89400/88100, CS 48/26/28/50/40.
- Rec latin PP-OCRv5 đọc số tốt; tên tiếng Việt có dấu còn sai một phần, cần model vi/fine-tune.

### HUD / API
- Thêm fallback HP/mana cho activePlayer từ Live Client API; sửa badge LIVE/DEMO và fixture demo sau khi gộp Draft Kit.
- Hiển thị countdown hồi sinh từ `isDead` + `respawnTimer`.
- Map icon summoner spell theo raw key API; thêm placeholder cho spell augment lạ (Ahri/ARAM Mayhem).
- OCR nằm trong Control Room `#ocr`; Draft nằm trong Control Room `#draft`; dashboard gộp một link Control Room.

### Gold OCR thanh trên
- Rollback hướng OCR bảng U; đọc trực tiếp hai số vàng trên thanh spectator bằng model `ocr_glyph_cnn.onnx` (1MB) chạy ONNX Runtime Web (template cũ giữ làm fallback/debug).
- Gửi `goldBlue` / `goldRed` vào `/api/ocr` sau khi 2 lần đọc liên tiếp khớp.
- Tạm bỏ hiển thị + vàng dưới game clock; sẽ bật lại khi ổn định.
- Đã test end-to-end trên frame full 1919×1079: đọc 45.5k / 46.2k; sửa lỗi stale gold bằng TTL riêng từng bên và xoá `+ vàng` tạm thời.
- OCR bảng dưới bằng model GlyphNet: đọc **vàng trong ngoặc** cho 5+5 người (lane gold diff) và **CS** (hỗ trợ số 10+), gửi qua `/api/ocr`; TTL 2 giây.
- Ultimate/spell: đọc trạng thái sẵn sàng từ icon spectator theo layout HP bar; HUD tô `ult-dot.ready` và làm tối spell đang hồi chiêu.
- Đã test bảng dưới frame mẫu: laneDiffs `[-670,-139,-1462,1041,591]`, CS `[19,16,29,17,17]` / `[33,8,26,9,23]`.
### Kiểm thử
- `hud/lol`: 10 test; `hud/draft`: 37 test; `hud` gateway: 3 test; `hud/aov`: 1 test.

## 2026-12-30 — v1.0.0-beta.3

### Gộp Draft Kit vào HUD
- Chuyển `web-kit/` thành `hud/draft/`; gateway 3088 phục vụ Draft tại `/lol/draft/`, bỏ server 7780 khỏi luồng chính.
- Dashboard có link Draft LMHT; trang Draft gọn hơn (cấu hình/nguồn dữ liệu và fields nâng cao thu vào `<details>`).
- OCR trở thành tab trong Control Room `/lol/control#ocr`; route `/lol/ocr` vẫn giữ để tương thích.

### OCR LoL
- Bỏ minimap khỏi OCR, state và HUD.
- HP/mana đọc từ dải native; layout chỉ khóa sau 3 frame khớp, yêu cầu >=4/5 thanh mỗi bên và cách đều.
- Vị trí mana cố định theo layout HP; thêm nút `Dò lại layout`; reset khi đổi source hoặc kích thước video.
- Preview dùng thẻ video native + canvas overlay; OCR dùng worker timer; sửa scale box overlay theo `videoWidth/videoHeight`.
- Thêm test hồi quy vision: lock 3 frame, không lock khi thiếu thanh, layout/mana ổn định, frame rỗng.

### Kiểm thử
- `hud/lol`: 7 test; `hud/draft`: 37 test; `hud` gateway: 3 test; `hud/aov`: 1 test.

## 2026-12-30 — v1.0.0-beta.2

### Sửa
- HUD LoL khi offline dùng mặc định trung tính `BLUE`/`RED`, ẩn logo nếu chưa cấu hình (không còn GEN/HLE giả).
- Gói các bản sửa audit vào beta 2: loại mã không license khỏi cây + lịch sử, OCR null an toàn, chặn URI lỗi, chặn POST origin lạ, dùng `goldTotal` cho vàng item.
- OCR LoL chỉ đọc thanh HP/tài nguyên + minimap; kills/gold/clock lấy từ Live Client API.
- Thêm test hồi quy: `web-kit` 37 test, `hud/lol` 3 test, `hud` gateway 3 test, `hud/aov` 1 test.

## 2026-12-30 — v1.0.0-beta.1 (audit fix)

### License & an toàn
- Xoá khỏi cây và lịch sử Git: `web-kit/third_party/`, `web-kit/public/lol-hud-overlay*`, `adapter-lolhud`, `fields-chud`, `draft-history`, `vision`/`gold-reader`/`vision-bundle` và OCR derivative cũ.
- Thay OCR LoL bằng module clean-room `vision-clean.js` (HP/tài nguyên + minimap; kills/gold/clock lấy Live Client API).

### Sửa lỗi
- LoL HUD: `demoEnabled` mặc định **false**; OCR null không ghi đè vàng/kills thành 0; gateway trả 400 với URI lỗi; POST có Origin lạ bị chặn 403.
- LoL HUD: gold item dùng `goldTotal` từ `game-data/items.json` theo itemID.
- Control LoL hiện badge `DEMO` / `MẤT TÍN HIỆU`.
- Thêm test server LoL, gateway và web-kit; sample video `viper-seg-3.mp4` được đưa vào Git.

## 2026-12-30 — v1.0.0-beta.1 (bản beta đầu tiên)

### Cấu trúc mới
- Gom root còn 6 thư mục chính: `hud/`, `game-data/`, `web-kit/`, `ocr-training/`, `docs/`, `legacy/`.
- `hud/` là gateway chung một cổng **3088**: `/lol/*` (7880) và `/aov/*` (7900), dashboard tại `/`.
- Mount dùng chung một chỗ: `/game-data/*` → `game-data/`, `/obj-icons/*` → `hud/lol/public/obj-icons/`.
- `hud/lol/` lấy bản `hud-live/` mới nhất + `dark.css`; `hud/aov/` lấy bản `aov-hud/` mới nhất (badge thật, bỏ SVG giả) + `dark.css`.
- Tài liệu gom vào `docs/`: `research/`, `rulebooks/`, `screens/`, `brief-phong-van.md`, `wireframe-hud.html`.
- Bản cũ/tham khảo gom vào `legacy/` (không đưa vào Git); backup ngoài Git trong `backup/`.

### UI & dữ liệu
- Nền preview HUD dùng đen sâu `#020304`, giữ trong suốt cho OBS.
- AOV dùng ảnh phù hiệu thật từ `game-data/aov/assets/badges/` (4 nhánh, 11 phù hiệu bậc 3).
- Thêm catalog local AOV: 130 tướng, 112 trang bị, 9 phép bổ trợ, kèm ảnh local 291 file.
- Web-kit giữ cổng 7780, link HUD đổi sang `http://127.0.0.1:3088/lol/`.

### Kiểm thử
- `web-kit`: 46/46 unit tests pass.
- `hud/aov`: badge integration test pass.
- Trình duyệt: 6 trang `/lol/`, `/lol/control`, `/lol/ocr`, `/aov/`, `/aov/control`, `/aov/ocr` không có 404/pageerror; SSE hoạt động.

## 2026-12-28 — Dọn repo & bản cập nhật LoL HUD

### Thêm mới
- `rulebooks/` — rulebook cơ chế LoL / TFT / VALORANT / Liên Quân Mobile, `ban-pick-engine.md`, `ocr-regions.md`, `research-4games.md`, `sources.md`.
- `README.md` viết lại: chạy `hud-live`/`web-kit`, nguồn dữ liệu Live API vs OCR, nguồn gốc icon, giấy phép.
- **HUD Live (`hud-live/`)**:
  - Giao diện gọn lại (unslop): bỏ timer giả ở góc trái, thẻ Baron/Elder Powerplay gọn, bảng 10 người thoáng hơn, ẩn ô đồ trống, chỉ còn ngọc chính.
  - OCR mới: kills 2 đội + đồng hồ trận (`POST /api/ocr`), ưu tiên khi feed còn tươi (≤2 s), hết hạn quay về Live API.
  - Minimap lấy từ chính màn hình game qua `/ocr` (crop 1650×808, 260×260).
  - Control Room làm gọn: status strip, 2 cột, gom thẻ sự kiện.
  - Thêm thanh nộ placeholder cho tướng không dùng mana (`manaKind: none`).
  - Hiển thị ngọc bổ trợ (keystone + nhánh phụ) từ Live API + icon Data Dragon.
- `web-kit/`: thêm link HUD Live (`/hud-live` trang hub), overlay tự viết có `?debug=1`, cache chữ ký DOM, scrim che scoreboard game.
- Cấu hình mới trong HUD Live: `?btg=arena&debug=1`; `?demo=1` chỉ cho preview layout.

### Sửa lỗi
- `server.cjs`: output `hud.*` ghi vào `HUD_OUT_DIR` (test dùng tmp dir, không ghi đè output thật).
- `web-kit/test/e2e.cjs` + `server.test.cjs`: chạy thư mục tạm khi test.
- `ocr.js`: đọc từng vùng ROI tuần tự (tránh ONNX WASM chạy song song bị hỏng).
- `hud-live/server.cjs`: `OBJ_ICONS` chuyển sang `hud-live/public/obj-icons` (không phụ thuộc `reference/`).

### Dọn dẹp
- Xoá khỏi workspace: `desktop/` (Tauri/Rust cũ), `app/` (Node cũ), `ui-trial/`, `reference/`, `ocr-training/`, `web-kit/third_party/`, `backup/`, video dài, ảnh cũ.
- Git re-init thành 1 commit sạch (`93a3cf2`) để bỏ file nặng/legacy khỏi lịch sử; repo còn ~128 MB local, `.git` ~19 MB.
- Repo GitHub vẫn **private**, không chứa AOV (`aov-live/` nằm local, đã ignore).
- Cập nhật `README.md`, `hud-live/README.md`, `web-kit/README.md`, `THIRD-PARTY-NOTICES.md` bỏ tham chiếu tới thư mục đã xoá.

### Kiểm thử
- `web-kit`: `node --test test/*.test.cjs` → 46/46 pass.
- `hud-live`: `/api/state`, `/obj-icons/*`, `/vision-bundle.js` trả 200; OCR đọc kills/clock từ video mẫu.
- `aov-live` (local, không push): layout broadcast theo mẫu ảnh, demo `?bg=arena&demo=1`, OCR đọc 6/2 + 13:47 từ video mẫu.

## Trước 2026-12-28
- Dự án có nhiều bản cũ (`desktop`, `app`, `ui-trial`) và `web-kit` 2 bản overlay LoL HUD Overlay dùng nội bộ; giờ chỉ giữ phần dùng được trong workspace.
