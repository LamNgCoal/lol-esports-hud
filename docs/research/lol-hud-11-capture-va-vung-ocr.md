# Thu hình Windows và đọc từng vùng trên Spectator LMHT

Tài liệu nghiên cứu ngày 21/11/2026 cho khung OCR real time. Hình 1920 × 1080 của máy kỹ thuật là đầu vào đọc. Canvas 1920 × 1080 đưa vào vMix là đầu ra đồ họa riêng. Hai hệ tọa độ có cùng kích thước nhưng phục vụ hai mục đích khác nhau.

## Thu hình, SVG đánh dấu và ảnh đối chiếu

Tài liệu Windows.Graphics.Capture mô tả lấy khung hình từ màn hình hoặc cửa sổ do người vận hành chọn. API có kích thước nội dung và timestamp đồng hồ đơn điệu trên máy thu. Dùng timestamp này để đo thời gian xử lý tại máy; đối chiếu đồng hồ trên hình trận để kiểm tra khác biệt giữa các máy. Cần thử tính tương thích cửa sổ Spectator trên máy kỹ thuật. [Microsoft Learn: Screen capture](https://learn.microsoft.com/en-us/windows/apps/develop/media-authoring-processing/screen-capture)

Ảnh PNG gốc toàn khung dùng để thử chữ, màu, vật thể che và chế độ game. SVG đi kèm dùng để đánh dấu tọa độ. `viewBox` là hệ tọa độ gốc gồm min-x, min-y, chiều rộng, chiều cao; chọn `0 0 1920 1080` cho PNG tương ứng. Mỗi hình chữ nhật có tên dễ hiểu, ví dụ `game_clock` hay `blue_team_gold`. Chụp thêm khi pause, khi có mục tiêu hoặc khi bảng biến mất để thử tình huống ngoài trạng thái bình thường. [MDN: SVG viewBox](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/viewBox)

## Bộ đọc chữ và ảnh biểu tượng

Tesseract có chế độ nhận từng dòng hoặc ký tự, khả năng giới hạn tập ký tự và hướng dẫn xử lý crop. Các ô số có thể dùng tập ký tự phù hợp với kiểu dữ liệu: chữ số, phân cách thời gian hoặc ký tự thập phân và hậu tố nếu UI dùng vàng rút gọn. OpenCV mô tả template matching để so mẫu ảnh với khu vực quan sát. Vùng tướng, đồ, phép bổ trợ và mục tiêu cần đối chiếu các biến thể thu nhỏ, mờ hoặc tối bằng crop thật. Công cụ đọc được chọn qua kết quả thử; tài liệu không xác nhận độ chính xác trên giao diện LMHT. [Tesseract: Improve Quality](https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html) · [OpenCV: Template Matching](https://raw.githubusercontent.com/opencv/opencv/4.x/doc/py_tutorials/py_imgproc/py_template_matching/py_template_matching.markdown)

## Đo riêng từng nhóm trường

Ghi số mẫu đọc đúng, số mẫu đọc sai đã được công bố, số mẫu bị từ chối và thời gian từ lúc số đổi trên hình đến khi hiện trên HUD. Lưu nhãn thử đúng cho giá trị 0, ô rỗng, ô bị che, overlay ngoài trận, kết nối lại và sang ván mới. Với số không chắc, người dùng chọn giữ giá trị cuối trong thời gian ngắn rồi ẩn trường; ngưỡng cần đo trên clip và thống nhất khi thiết kế nghiệm thu.
