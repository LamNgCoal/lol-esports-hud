# HUD LoL (hud/lol)

Module HUD LMHT trong HUD chung. Chạy gateway từ thư mục gốc:

```powershell
cd hud
node server.cjs
# hoặc hud\start.cmd
```

Địa chỉ qua gateway: http://127.0.0.1:3088/lol/ (HUD), /lol/control, /lol/ocr.

Chạy riêng để debug: `cd hud\lol; node server.cjs` (cổng 7880).

- Nguồn dữ liệu chung: `../../game-data/` (Data Dragon, logo đội, icon).
- Icon objective: `public/obj-icons/`, được gateway mount tại `/obj-icons/`.
- Fixture demo: `../../web-kit/fixtures/`.
- Ảnh chụp: `../../docs/screens/` hoặc `web-kit/screens/`.
 
- OCR: HP/tài nguyên + minimap; kills/gold/clock lấy từ Live Client API.
