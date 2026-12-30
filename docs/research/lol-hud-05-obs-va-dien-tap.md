# OBS và diễn tập HUD phát sóng LMHT

Ghi chú nghiên cứu ngày 21/11/2026.

## Tách hình trận và đồ họa

Trong OBS, Browser Source nạp URL hoặc tệp web cục bộ, có viewport tùy chọn và nền trong suốt theo CSS mặc định. Một cấu hình tham khảo đặt lớp HUD phía trên nguồn hình của máy observer. Trong OBS chính thức, Game Capture là nguồn dành cho Windows. Cần thử nguồn hình phù hợp trên máy dùng để phát, cả lúc lobby lẫn lúc vào trận. [OBS Browser Source](https://obsproject.com/kb/browser-source) · [OBS Game Capture](https://obsproject.com/kb/game-capture-source)

## Xem trước, chuyển cảnh và mất dữ liệu

Studio Mode có Preview và Program để kiểm tra cảnh trước khi chuyển lên sóng. Khi diễn tập, thử ẩn/hiện nguồn, chuyển cảnh, tải lại trang HUD, mất nguồn dữ liệu và giữ hình game trong lúc xử lý. Nếu các thống kê ngừng cập nhật, báo trạng thái cho người vận hành và xác định khi nào ẩn thống kê trong bản phát. Cấu hình Browser Source có tùy chọn dỡ trang khi ẩn hoặc tải lại khi kích hoạt cảnh, nên thử khôi phục trạng thái ván sau các thao tác này. [OBS Studio Overview](https://obsproject.com/kb/obs-studio-overview#studio-mode) · [Thuộc tính Browser Source](https://obsproject.com/kb/browser-source#properties)

## Đồng bộ HUD với video

Khi dùng hai nguồn, đánh dấu cùng một mốc nhìn được trên hình và có thời gian trong dữ liệu, chẳng hạn thời điểm hạ trụ đầu. Đo độ lệch ở đầu và cuối ván, rồi lặp lại sau khi pause hoặc kết nối lại. Chốt ngưỡng sai lệch theo điều kiện của buổi phát, kiểm tra qua bản ghi và mở thử ở độ phân giải đầu ra. [OBS Quick Start Guide](https://obsproject.com/kb/quick-start-guide)
