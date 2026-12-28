# OCR / CV: vùng HUD theo game và hướng xử lý

Quy ước mức kiểm chứng: **đã đo** = có ROI trong code/ảnh đã kiểm; **ước lượng** = suy theo bố cục chuẩn, chưa đo; **chưa đo** = chưa có mẫu.

## League of Legends (1920×1080 spectator)

Đã có trong `web-kit/lib/vision.cjs` và `hud-live/public/vision-fixed.js` (đã dùng trên clip Viper):

| Vùng | Toạ độ/ROI | Trạng thái |
|---|---|---|
| Sidebar 10 tướng (xanh) | x 31..60; 5 hàng y = 206, 309, 412, 515, 618 (pitch 103) | đã đo |
| Sidebar 10 tướng (đỏ) | x 1847..1888; cùng 5 hàng y | đã đo |
| Thanh HP từng hàng | y+52..y+58 | đã đo |
| Thanh Mana/Năng lượng từng hàng | y+61..y+67 | đã đo |
| Minimap | x 1650..1910, y 808..1068 (260×260) | đã đo trong `hud-live/public/ocr.js` |
| Vùng kills/clock trên top bar | x 310,22 (60×46), x 1010,22 (60×46), clock x 920,70 (90×32) | ước lượng — heuristic chưa cho số trên clip Viper |
| KDA/CS bảng dưới (bản Viper cũ) | blue CS x945 y723 w90 h42; red CS x1055 y723 w90 h42; blue KDA x860 y723 w110 h42; red KDA x1120 y723 w120 h42 | đã đo ở bản cũ, chưa tái kiểm chứng |

Đặc điểm dễ đọc: thanh HP/mana (HSV fill ratio), minimap (crop ảnh), tỉ số/đồng hồ nếu ROI đúng font và tương phản. Khó: tên người chơi, KDA do font nhỏ và có thể bị nén; nên dùng ROI cố định + template/CNN chứ không OCR toàn khung.

## Teamfight Tactics (1080p)

Chưa có ROI đo chính thức trong repo. Khung ước lượng theo bố cục client (cần calibrate lại vì client riêng từ 04/11/2026; mốc ngày chưa tự xác minh):

| Vùng | Ước lượng toạ độ | Trạng thái |
|---|---|---|
| Máu/cấp/vàng người chơi | góc dưới-trái, khoảng x 20..260, y 930..1060 | ước lượng |
| Stage/round + timer | trên cùng giữa, khoảng x 760..1160, y 0..70 | ước lượng |
| Bảng 8 người (health/XP/rank) | mép phải, khoảng x 1660..1900, y 80..820 | ước lượng |
| Shop 5 ô | dưới giữa, khoảng x 380..1540, y 900..1060 | ước lượng |
| Sân đấu/tướng + item | giữa màn, khoảng x 300..1620, y 250..850 | ước lượng |
| Vàng/lãi/streak | cạnh thanh shop và góc dưới-trái | ước lượng |

Nên dùng Overwolf GEP cho TFT (dữ liệu cấu trúc, xem `research-4games.md`); OCR chỉ để fallback hoặc lấy thứ GEP không cho.

## VALORANT (1080p)

Chưa có ROI đo trong repo; các vùng theo HUD observer:

| Vùng | Ước lượng | Trạng thái |
|---|---|---|
| Điểm vòng 2 đội + đồng hồ | trên cùng giữa, khoảng x 700..1220, y 10..90 | ước lượng |
| Spike timer / trạng thái Spike | cạnh đồng hồ trên cùng (khi đã đặt) | chưa đo |
| Máu + giáp (người được quan sát) | góc dưới trái hoặc dưới giữa, khoảng x 40..360, y 930..1060 | ước lượng |
| Kinh tế/loadout từng người | bảng đội bên trái/phải hoặc chồng lên HUD | chưa đo |
| K/D/A, agent, ultimate | cạnh tên người chơi ở dưới | ước lượng |

Khuyến nghị: ưu tiên Overwolf GEP (scoreboard, round, spike events) cho dữ liệu cấu trúc; chỉ OCR spike timer và đồng hồ vòng nếu GEP không có timer.

## Liên Quân Mobile (1080p)

Không có ROI cố định: bố cục phụ thuộc bản phát sóng (HUD game hoặc overlay của ban tổ chức). Ước lượng theo HUD mobile:

| Vùng | Ước lượng | Trạng thái |
|---|---|---|
| Điểm hạ gục/vàng/trụ, đồng hồ | trên cùng trái/giữa | chưa đo |
| Minimap | góc trên trái | chưa đo |
| Bảng 5v5 (tướng, KDA, trang bị) | trên cùng hoặc cạnh dưới | chưa đo |
| Nút kỹ năng / thanh máu | góc dưới phải và dưới-trái | chưa đo |

Cần chụp frame 1920×1080 từ đúng nguồn phát sóng rồi calibrate; không dùng toạ độ của LoL.

## Hướng kỹ thuật cho máy broadcast

1. **Ưu tiên dữ liệu cấu trúc**: Live Client API (LoL), Overwolf GEP (LoL/TFT/VALORANT). OCR chỉ lấp phần thiếu (HP/mana/vàng/minimap/spike timer).
2. **ROI + HSV threshold** cho thanh HP/mana (đang dùng tốt với LoL spectator): rất nhẹ CPU, không cần model.
3. **Template matching** cho icon, số cố định và minimap: nhanh, dễ kiểm chứng, chịu được nền tối; phải cập nhật template theo patch.
4. **CNN/ONNX nhỏ (WASM hoặc ONNX Runtime) cho chữ số**: dùng cho kills/clock/tiền/KDA; model nhỏ chạy trong Browser Source hoặc service phụ. Đã có sẵn glyph-ocr/ONNX trong repo.
5. **Tesseract.js**: chỉ dùng cho text dài hoặc tên người chơi, không hợp cho số nhấp nháy/thanh bar; tốn CPU hơn và nhạy font.
6. **PaddleOCR**: mạnh cho tiếng Trung/scoreboard nhưng nặng; không phù hợp nhúng trong Node/OBS Browser Source nếu máy yếu. Nếu cần, chạy Python service riêng.
7. **Tần suất**: 250 ms cho spike/timer; 1 s cho KDA/vàng; 2–5 s cho item/ngọc. Chỉ nhận giá trị khi đọc ổn định 2–3 lần; sai/không đọc được trả `null` để operator nhập tay.

## Rủi ro khi patch

- Đổi bố cục/scale/font: ROI và template hỏng; cần version hoá `roi-profile` theo patch, test bằng ảnh mẫu mỗi lần update.
- Đổi màu/độ sáng: HSV threshold lệch; dùng ngưỡng tương đối + nhiều kênh màu.
- Client TFT chuyển sang standalone (04/11/2026, theo người dùng cung cấp): cửa sổ/crop cũ có thể sai; phải đo lại.
- Mất/không có dữ liệu: HUD không được bịa số; hiển thị trống/`?` và để operator override bằng tay.
- Giới hạn ToS: không đọc/ghi bộ nhớ game; OCR chỉ đọc ảnh hiển thị trên màn hình/NDI/OBS, không đọc gói tin hay tiến trình game.
