# Changelog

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
