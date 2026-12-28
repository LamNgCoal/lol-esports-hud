# HUD LMHT

HUD phát sóng LMHT chạy local bằng Node và trình duyệt, không cần cài thêm gói nào.
Bản chính hiện tại là `hud-live/` (HUD in-game, Control Room, OCR). `web-kit/` vẫn dùng cho draft thủ công và overlay thử nghiệm.

## Chạy

```powershell
cd hud-live
node server.cjs
```

Hoặc mở `hud-live\start.cmd`.

| Trang | Địa chỉ |
|---|---|
| HUD cho OBS/vMix (nền trong suốt) | http://127.0.0.1:7880/ |
| Xem thử trên nền tối | http://127.0.0.1:7880/?bg=arena |
| Control Room | http://127.0.0.1:7880/control |
| OCR video / màn hình | http://127.0.0.1:7880/ocr |

Thêm `&debug=1` vào URL HUD nếu cần hiện ô trạng thái nguồn dữ liệu.

`web-kit/` chạy riêng ở cổng 7780:

```powershell
cd web-kit
node server.cjs
```

Các trang của web-kit: `/` (control room), `/overlay`, `/hud`, `/draft`, `/video`, `/lol-hud-overlay/`, `/lol-hud-overlay-nocam/`, `/hud-live`.

## HUD Live làm gì

- Thanh tỉ số trên cùng: kills, vàng, trụ, tỉ số series, logo đội, logo giải, đồng hồ trận.
- Rồng, Linh hồn rồng, Sâu hư không; thẻ Baron / Elder Powerplay ở góc trái khi buff còn hiệu lực.
- Nhiệm vụ đường cho 5 role mỗi đội, bấm được ngay trên HUD hoặc trong Control Room.
- Bảng 10 người chơi ở đáy: KDA, CS, đồ, mắt, điểm tầm nhìn, ngọc, phép bổ trợ, cấp, thanh máu, thanh tài nguyên (mana / nộ / năng lượng / thanh trắng), chênh lệch vàng từng đường ở giữa.
- Minimap lấy từ chính khung hình game do trang `/ocr` gửi lên. Không có OCR thì ô minimap ẩn.
- Control Room: sửa tag đội, số trận thắng, Best of, patch, logo giải; bật/tắt demo; thêm rồng, Baron, Elder để thử; bật/tắt nhiệm vụ đường.

## Ảnh

HUD Live, chế độ xem thử nền tối (`/?bg=arena`):

<img src="web-kit/screens/hud-live-unslop-clean.png" alt="HUD Live" width="860">

Control Room và trang OCR:

<img src="web-kit/screens/hud-live-control.png" alt="HUD Live Control Room" width="620">
<img src="web-kit/screens/hud-live-ocr.png" alt="OCR video" width="620">

Overlay của web-kit (bản bỏ camera):

<img src="web-kit/screens/lol-hud-overlay-nocam.png" alt="Overlay web-kit" width="860">

## Nguồn dữ liệu

Server đọc Live Client API ở `https://127.0.0.1:2999/liveclientdata/allgamedata` mỗi giây. Chưa mở game thì lấy fixture demo `web-kit/fixtures/liveclient-demo.json` (tắt được trong Control Room).

Live Client API trả về cho cả 10 người: `championName`, `scores.kills`, `scores.deaths`, `scores.assists`, `scores.creepScore`, `scores.wardScore`, `items[].itemID`, `level`, `isDead`, `respawnTimer`, `summonerSpells`, `runes`. Server tra tên tướng, itemID và rune id sang icon trong `game-data/` hoặc CDN Data Dragon vì API không trả URL ảnh.

Live Client API không trả máu, mana, vàng tức thời của từng người khi xem spectator. Mấy số đó đọc từ màn hình qua trang `/ocr` (cùng với minimap, tổng kills hai đội và đồng hồ trận). Dữ liệu OCR có hạn 2 giây; hết hạn thì HUD quay về số của Live API.

Chi tiết từng field nằm ở [`hud-live/README.md`](hud-live/README.md).

## Thư mục

| Đường dẫn | Nội dung |
|---|---|
| `hud-live/` | HUD in-game, Control Room, trang OCR, server Node cổng 7880 |
| `web-kit/` | Draft thủ công, replay draft, overlay web, đọc video, server Node cổng 7780; 2 bản LoL HUD Overlay dùng nội bộ |
| `game-data/` | Data Dragon 16.24.1: tướng, phép, trang bị, icon; logo đội; video mẫu ngắn (không commit video) |
| `rulebooks/` | Rulebook cơ chế 4 game, ban-pick engine, OCR regions, nghiên cứu API/repo |

Video và dataset không nằm trong git vì dung lượng lớn. Muốn chạy nút "Dùng video mẫu" ở `/ocr` thì chép clip vào `game-data/sample-video/clips/`.


## Kiểm thử

```powershell
cd web-kit
node --test test/*.test.cjs        # 46 test đơn vị
node test/e2e.cjs                  # 14 kiểm tra Playwright/Edge
node test/e2e-manual.cjs           # 16 kiểm tra draft thủ công
```

## Giấy phép và quyền sử dụng

Phần code MIT đã tham chiếu/port (license và commit ghi trong `web-kit/THIRD-PARTY-NOTICES.md`):

- RCVolus/lol-pick-ban-ui (MIT): fixture draft và tham chiếu chuyển đổi LCU.
- shoronpou/lol-broadcast-jp (MIT): state machine draft, API draft, fixture test.

Icon, tướng, trang bị, logo đội, ảnh game và nhãn hiệu Riot/LCK thuộc Riot Games, các đội và ban tổ chức. Repo này để riêng tư, không phát hành lại tài sản của Riot.

Xem thêm [`web-kit/THIRD-PARTY-NOTICES.md`](web-kit/THIRD-PARTY-NOTICES.md).
