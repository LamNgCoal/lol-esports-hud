# HUD Liên Quân Mobile (hud/aov)

HUD AOV dùng 100% OCR + catalog local. Chạy gateway chung từ thư mục `hud/`:

```powershell
cd hud
node server.cjs
```

Địa chỉ: http://127.0.0.1:3088/aov/ (HUD), /aov/control, /aov/ocr.

- Ảnh tướng/trang bị/phép/badge: `../../game-data/aov/assets/`.
- Manifest badge: `../../game-data/aov/assets/badges/manifest.json`.
- OCR config: `hud/aov/ocr-config.json` (tạo khi bấm Lưu ocr-config).
- Chạy riêng debug: `cd hud\aov; node server.cjs` (cổng 7900).
