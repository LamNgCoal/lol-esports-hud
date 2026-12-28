# Liên Quân Mobile — rulebook cơ chế

Nguồn chính: trang chủ Liên Quân Mobile (Garena Việt Nam), mục *Học viện*: Chế độ chơi, Bảng ngọc, Trang bị, Phụ trợ, Phù hiệu. Ngày lấy: 2026-12-28.

## Thể thức 5v5

- MOBA 5v5 trên mobile (bản Việt Nam phát hành bởi Garena).
- Bản đồ 5v5 tiêu chuẩn **Bình Nguyên Vô Tận**: 3 đường, có rừng và quái vật khổng lồ (Rồng Ánh Sáng / Rồng Hắc Ám (Kraydus), Tà Thần Caesar). Mục tiêu: phá nhà chính đối phương.
- Trận thường có 10 người, chia 2 đội; mỗi đội có 5 vai trò chính tương tự MOBA: đường trên, rừng, đường giữa, đường dưới, hỗ trợ. (LQMB dùng nhãn tướng theo lối chơi, không đặt tên vai trò cố định như LoL.)

## Phân loại tướng

- 6 nhóm trên trang chủ: **Đấu sĩ, Đỡ đòn, Pháp sư, Sát thủ, Trợ thủ, Xạ thủ**.
- Tướng có nội tại + 3 kỹ năng chính (kỹ năng cuối mở theo cấp), nâng cấp theo cấp; cấp tối đa 15.
- Trang bị: mua bằng vàng, nhiều ô trang bị; có lên đồ theo bảng gợi ý và tự chọn.
- Bảng ngọc: 3 hệ màu (Xanh, Tím, Đỏ), mỗi viên cấp I-III:
  - Xanh: phòng thủ (giáp, giáp phép, máu), giảm hồi chiêu.
  - Tím: máu, hồi máu, tốc chạy, hút máu, tỷ lệ chí mạng.
  - Đỏ: công vật lý, công phép, tốc đánh, xuyên giáp, chí mạng, hút máu.
  Ví dụ: Xanh III Giáp +9; Đỏ III Công phép +5,3; Tím III Máu tối đa +75.
- Phụ trợ: kỹ năng phụ trợ dùng ngoài combat (hồi máu, tốc biến... — tên/phiên bản thay đổi).
- Phù hiệu: cây thiên phú/nâng cấp theo nhánh.

## Mục tiêu và nhịp trận

- Đường và trụ phòng thủ; phá trụ để mở đường vào nhà chính.
- Khu rừng: quái thường, quái khổng lồ; Rồng Ánh Sáng / Rồng Hắc Ám (Kraydus) và Tà Thần Caesar cho hiệu ứng/buff cho đội.
- Nhịp trận ngắn hơn LoL; vàng tăng theo thời gian, lính ra đều, hồi sinh có thời gian chờ.

## Chế độ chơi (trang chủ liệt kê)

| Chế độ | Mô tả |
|---|---|
| 5v5 PVP – Cúp Vinh Quang | Chơi cuối tuần 20:00–22:30, mở theo đợt. Chế độ Cấm/Chọn như xếp hạng. Mỗi mùa 4 vòng (4 ngày), mỗi ngày 3 trận; xếp hạng theo số trận thắng: 0 thắng hạng 4, 1 thắng hạng 3, 2 thắng hạng 2, 3 thắng hạng 1. Hạng 1 nhận Cúp. |
| 1v1 PVP – Thành phố đen | Đấu 1v1, bản đồ riêng. |
| 3v3 PVP – Đấu trường bộ ba | Đấu 3v3, bản đồ riêng. |
| 5v5 PVP – Bình Nguyên Vô Tận | Bản đồ 5v5 tiêu chuẩn, 3 đường, rừng và quái khổng lồ. |
| 5v5 ARAM – Hỗn loạn đường giữa | Đấu một đường giữa, chọn tướng ngẫu nhiên. |

## Xếp hạng

- Các bậc phổ biến: Đồng, Bạc, Vàng, Bạch Kim, Kim Cương, Tinh Anh, Cao Thủ, Thách Đấu (chi tiết chia sao thay đổi theo mùa).

## Ban/pick (phải cấu hình theo giải)

- Trang chủ Garena không công bố luật ban/pick cố định cho mọi giải; không có nguồn chính thức cho thứ tự ban/pick trong lần kiểm tra này (chưa xác minh).
- Dự án đang dùng chung engine Ban/Pick với LoL; với Liên Quân, preset theo yêu cầu dự án là **4 ban/đội, Global Ban-Pick BO7** (cấu hình theo giải, không phải luật chung của game).
- Các tham số phải cấu hình được: số ban mỗi đội, thứ tự ban/pick, thời gian mỗi lượt, Fearless/Global Ban-Pick (tướng đã dùng bị khoá ở ván sau), quyền undo/swap. Xem `ban-pick-engine.md`.

## Dữ liệu cho HUD

- Không có Live Client Data API công khai cho bản mobile. HUD phải lấy dữ liệu từ nguồn quay/OCR hoặc API ban tổ chức.
- Chỉ số cần hiển thị: điểm hạ gục, vàng, trụ, Rồng Ánh Sáng / Rồng Hắc Ám (Kraydus), Tà Thần Caesar, đồng hồ, bảng 10 người (tướng, cấp, KDA, CS, trang bị, ngọc/phù hiệu), minimap.
- Lưu ý với OCR: bố cục HUD LQMB khác LoL; toạ độ đọc phải đo riêng cho từng tỉ lệ màn hình và từng bản phát sóng.

## Nguồn

- https://lienquan.garena.vn/
- https://lienquan.garena.vn/hoc-vien/che-do-choi/
- https://lienquan.garena.vn/hoc-vien/che-do-choi/d/5v5-pvp-cup-vinh-quang/
- https://lienquan.garena.vn/hoc-vien/che-do-choi/d/5v5-pvp-binh-nguyen-vo-tan/
- https://lienquan.garena.vn/hoc-vien/bang-ngoc/
- https://lienquan.garena.vn/hoc-vien/trang-bi/
- https://lienquan.garena.vn/hoc-vien/phu-tro/
- https://lienquan.garena.vn/hoc-vien/phu-hieu/
