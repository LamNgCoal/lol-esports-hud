# HUD Esports (LoL + Liên Quân Mobile)

Bộ HUD local chạy bằng Node + trình duyệt, không cần cài package ngoài.

## Chạy

```powershell
cd hud
node server.cjs
# hoặc hud\start.cmd
```

Gateway mở tại http://127.0.0.1:3088/:

| Mục | Địa chỉ |
|---|---|
| Dashboard chung | http://127.0.0.1:3088/ |
| HUD LMHT | http://127.0.0.1:3088/lol/ |
| Control LoL | http://127.0.0.1:3088/lol/control |
| OCR LoL | http://127.0.0.1:3088/lol/ocr |
| HUD Liên Quân | http://127.0.0.1:3088/aov/ |
| Control AOV | http://127.0.0.1:3088/aov/control |
| OCR AOV | http://127.0.0.1:3088/aov/ocr |

Thêm `?bg=arena&debug=1` để xem trên nền tối và debug.

## Cấu trúc

```text
lol-esports-hud/
├── hud/          gateway + dashboard, lol/, aov/
├── game-data/    Data Dragon, icon LoL, catalog + ảnh AOV (badges/heroes/items/spells)
├── web-kit/      Draft thủ công (LCU / Fearless / Global B/P), overlay thử nghiệm
├── ocr-training/ script + model OCR
├── docs/         research/, rulebooks/, screens/, superpowers/
└── legacy/       bản cũ/tham khảo: app/, desktop/, ui-trial/, reference/, ...
```

`backup/` là thư mục ngoài Git, dùng để giữ bản sao trước khi sửa.

## Web-kit (draft thủ công)

```powershell
cd web-kit
node server.cjs
```

Mở http://127.0.0.1:7780/ — các trang `/overlay`, `/hud`, `/draft`, `/hud-live`.

## Nguồn dữ liệu

- LoL: Live Client API local (2999), fixture demo trong `web-kit/fixtures/liveclient-demo.json`; OCR thanh HP/tài nguyên + minimap từ `/lol/ocr`, còn kills/gold/clock lấy từ Live API.
- AOV: 100% OCR từ video/màn hình qua `/aov/ocr`; catalog local trong `game-data/aov/`.
- Ảnh/asset dùng chung được `hud/server.cjs` mount tập trung: `/game-data/*`, `/obj-icons/*`.

## Kiểm thử

```powershell
cd web-kit
node --test test/*.test.cjs
cd ..\hud\aov
node --test test/*.cjs
cd ..\hud
node --test test/*.cjs
```
