# Ghi nhận phỏng vấn: HUD giải cộng đồng LMHT

Trạng thái: ghi nhận lời người dùng trong buổi phỏng vấn ngày 21/11/2026; các phương án và đặc tả vẫn cần duyệt.

## Điều người dùng đã xác nhận

- Dùng cho nhiều giải tự tổ chức và dự án cộng đồng. Ê-kíp khoảng 3–4 người. Cần bộ đồ họa trọn buổi phát, bao gồm cấm chọn, HUD trong trận, chờ, tạm dừng, giữa ván và tổng kết.
- Vai trò được nêu: một người vừa observer vừa cắt highlight, một người đẩy luồng các nền tảng, một người backup, một người kỹ thuật dùng tools.
- vMix là phần mềm sản xuất bắt buộc trên các máy. Hầu hết triển khai cùng LAN có dây, thường dùng GPU từ RTX 4060 trở lên. Có thể khác theo địa điểm và người dùng có kinh nghiệm tự xử lý cấu hình vMix.
- Phạm vi dữ liệu mong muốn: đọc tối đa các trường xuất hiện trên giao diện spectator gốc. Muốn cả tỷ số, mục tiêu, thông tin mười tuyển thủ và đồ họa theo diễn biến. Ảnh spectator, clip và tài sản có thể được gửi sau; người dùng đồng ý nghiên cứu nguồn công khai trước.

## Sơ đồ người dùng mô tả, cần đối chiếu khi chốt

- Máy kỹ thuật vào spectator riêng, đặt camera tại vùng nền tối và giữ bảng gốc để lấy dữ liệu.
- Máy observer phục vụ camera và gửi hình trận tới máy master.
- Máy master nạp lớp HTML trong vMix và tự vận hành chương trình. CasparCG là phương án đồ họa đã được nhắc đến trong phần nghiên cứu ban đầu; không phải yêu cầu của khung HTML hiện tại.

## Phạm vi sau khi làm rõ

- Người dùng yêu cầu tập trung vào bộ HUD HTML theo KV, dùng trong vMix. Ê-kíp tự lo camera, cắt/phát highlight, đường truyền và vận hành chương trình. Sơ đồ ba máy chỉ là bối cảnh cho nơi nạp HTML; không thiết kế lại hạ tầng hay yêu cầu CasparCG.
- Giữ phạm vi đồ họa trọn buổi phát. Ưu tiên khung kỹ thuật, dựng OCR real time từ giao diện spectator gốc cho in-game trước; ban/pick chọn tay theo thứ tự lượt, hỗ trợ luật tiêu chuẩn và Fearless Draft. Thiết kế đẹp làm sau. Khung dùng qua nhiều mùa với KV thay thế được.
- Đầu vào game trên máy kỹ thuật và đầu ra HUD HTML đều lấy chuẩn 1920 × 1080. Người dùng có thể gửi bản SVG đánh dấu ô sau; ảnh PNG gốc để đối chiếu khi có. Khi chạy OCR thu cửa sổ liên tục, không cần chụp tay.
- Nếu OCR không chắc ở một ô, giữ giá trị đáng tin cuối tối đa 2 giây rồi ẩn ô và báo trạng thái trong bảng kỹ thuật. Qua ván mới xóa số live cũ ngay.
- Định vị theo tọa độ SVG trước, kiểm tra bằng mốc giao diện. Nếu lệch, tìm lại từng cụm bảng và chỉ đọc khi xác nhận được mốc; vùng chưa xác nhận đi theo trạng thái mất dữ liệu. Tách OCR chữ/số, nhận dạng icon và trang HTML.
- Mỗi cảnh có URL HTML riêng để ê-kíp chọn trong vMix. Bảng kỹ thuật quản lý đội, tỷ số, kết quả và nhập draft theo lượt, có sửa lượt đã nhập. Fearless khóa tướng đã chọn cho cả hai đội và chỉ cộng những ván đã được xác nhận hợp lệ.
- Mốc thử đã đồng ý, có thể hiệu chỉnh sau khi có mẫu: với đồng hồ, mạng, trụ, vàng và mục tiêu, tối thiểu 99% giá trị đã đưa lên HUD đúng, 95% mẫu đọc được khi bảng hiện rõ và P95 cập nhật tối đa 1 giây kể từ lúc số đổi trên màn hình OCR. Kiểm tra bằng clip đã gắn nhãn và một ván trực tiếp. Icon chưa đạt ngưỡng thử thì tắt.

- Người dùng chọn bố cục B: thanh tỷ số và mục tiêu ở trên, bảng 10 tuyển thủ mặc định hiện ở đáy và có thể ẩn, giữ minimap gốc. Duyệt phạm vi sáu cảnh và KV thay được theo mùa trong trao đổi.

## Bản đặc tả và dữ liệu cần cho buổi thử

- Đã ghi [đặc tả khung HUD để duyệt](docs/superpowers/specs/2026-11-21-lol-hud-design.md), bản 0.2 tự rà ngày 26/11/2026. Những bổ sung sau phỏng vấn về khôi phục nguồn, đổi ván và phép đo là đề xuất đang chờ xem lại, không phải xác nhận mới từ người dùng.
- Người dùng yêu cầu tự làm tiếp phần nghiên cứu, sửa tài liệu và để buổi duyệt khi quay lại; chưa có phản hồi duyệt tài liệu cuối trong phiên này. Chưa triển khai sản phẩm.
- Tọa độ cụ thể và danh sách trường thực sự hiện trên HUD gốc chờ SVG/PNG hoặc clip. Chưa đo kết quả kỹ thuật trên dữ liệu thật.
