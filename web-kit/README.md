# web-kit — LoL draft & overlay kit

Bộ tool web local cho Liên Minh Huyền Thoại: Control room, overlay, draft thủ công, replay và Live Client API. Node built-ins, không cần npm packages.

## Chạy

```powershell
cd web-kit
node server.cjs
```

Mở http://127.0.0.1:7780/.

Các trang còn lại:

| Trang | Chức năng |
|---|---|
| `/` | Control room: cấu hình trận, draft thủ công, replay, series |
| `/overlay` | Overlay 1920×1080 trong suốt cho OBS/vMix |
| `/hud` | Trang HUD tổng hợp |
| `/draft` | Màn hình draft |
| `/hud-live` | Link nhanh sang HUD mới `/lol/` của `hud/` |
| `/api/state` | State JSON/SSE cho overlay |
| `/api/fields` | Field JSON/XML/CSV (`format=json/xml/csv`) |
| `/api/bars` | Nhận reading thanh HP/mana đã chuẩn hoá |

HUD chính thức và OCR mới nằm ở `../hud/lol/`; chạy gateway chung `../hud/server.cjs` (cổng 3088).

## Nguồn dữ liệu

- LCU lockfile → draft session.
- Live Client API `https://127.0.0.1:2999/liveclientdata/allgamedata` (có fixture demo, tắt được).
- Replay fixture / draft state machine.
- `/api/bars` là endpoint dữ liệu thanh máu; không còn trang đọc video dùng HSV reader cũ.

## Kiểm thử

```powershell
node --test test/*.test.cjs
```

E2E cần Playwright/Edge; nếu còn `legacy/app/node_modules/playwright` thì chạy được:

```powershell
node test/e2e.cjs
node test/e2e-manual.cjs
```

## Giấy phép

Các phần port từ dự án MIT:

- **RCVolus/lol-pick-ban-ui** (MIT): fixture draft và tham chiếu chuyển đổi LCU.
- **shoronpou/lol-broadcast-jp** (MIT): state machine draft, API draft, fixture test.

Xem `THIRD-PARTY-NOTICES.md` để có license gốc. Các module/UI không có giấy phép đã bị loại khỏi repo (không còn `third_party/`, `lol-hud-overlay*`, `vision.cjs`, `gold-reader.cjs`, `fields-chud.cjs`, `draft-history.cjs`, `adapter-lolhud.cjs`).

Icon, tướng, trang bị, logo đội, ảnh game và nhãn hiệu Riot/LCK thuộc Riot Games, các đội và ban tổ chức.
