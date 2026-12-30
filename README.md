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
├── hud/          gateway + dashboard, lol/, aov/, draft/
├── game-data/    Data Dragon, icon LoL, catalog + ảnh AOV (badges/heroes/items/spells)
├── ocr-training/ script + model OCR
├── docs/         research/, rulebooks/, screens/, superpowers/
└── legacy/       bản cũ/tham khảo: app/, desktop/, ui-trial/, reference/, ...
```

`backup/` là thư mục ngoài Git, dùng để giữ bản sao trước khi sửa.

## Draft Kit (`hud/draft`)

Draft kit đã gộp vào HUD chung, không còn server riêng:

```powershell
cd hud
node server.cjs
```

Mở http://127.0.0.1:3088/lol/draft/ — các trang `/lol/draft/overlay`, `/lol/draft/draft`, `/lol/draft/hud`.

Chỉ dùng khi cần draft LCU/manual/replay, series/Fearless hoặc overlay thử nghiệm. HUD chính vẫn ở `/lol/` và `/aov/`.

Chạy riêng để debug: `cd hud\draft; node server.cjs` (cổng 7780).

## Nguồn dữ liệu

- LoL: Live Client API local (2999), fixture demo trong `hud/draft/fixtures/liveclient-demo.json`; OCR thanh HP/tài nguyên từ `/lol/ocr`, còn kills/gold/clock lấy từ Live API; minimap không còn được đọc/hiển thị.
- AOV: 100% OCR từ video/màn hình qua `/aov/ocr`; catalog local trong `game-data/aov/`.
- Ảnh/asset dùng chung được `hud/server.cjs` mount tập trung: `/game-data/*`, `/obj-icons/*`.

## Kiểm thử

```powershell
cd hud\draft
node --test test/*.test.cjs
cd ..\lol
node --test test/*.cjs
cd ..\aov
node --test test/*.cjs
cd ..
node --test test/*.cjs
```
