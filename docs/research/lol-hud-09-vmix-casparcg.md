# vMix và CasparCG trong quy trình HUD ba máy

Ghi chú từ buổi phỏng vấn ngày 21/11/2026. Ê-kíp mô tả máy kỹ thuật vào chế độ quan sát để đọc bảng thông số, máy observer điều khiển camera và gửi hình trận, máy master ghép đồ họa và phát. Cả ba máy cần được xác định vai trò trong buổi diễn tập trước khi chọn đường tín hiệu.

## Nạp lớp đồ họa HTML trên master

vMix Web Browser nạp một trang qua URL, hỗ trợ viewport theo pixel và nền trong suốt. vMix dùng Chromium Embedded Framework. Máy kỹ thuật có thể phục vụ URL và gửi cập nhật trạng thái trận tới trang đó. Master nạp trang một lần và nhận cập nhật sau đó. [vMix Web Browser](https://www.vmix.com/help29/WebBrowser.html)

## Dựng lớp đồ họa bằng CasparCG

HTML Producer của CasparCG nạp trang được phục vụ qua URL. Nếu dùng một trang HUD riêng, việc điều khiển nội dung trang có thể đi qua dữ liệu của ứng dụng. CasparCG có hệ thống channel và layer với fill/key. Tài liệu mô tả xuất fill/key qua DeckLink hoặc Bluefish tùy phần cứng. Tài liệu vMix xác nhận nhận alpha từ nguồn NDI hoặc OMT khi nguồn gửi có alpha. Trước khi chọn tuyến CasparCG → vMix qua NDI, kiểm tra phiên bản, khả năng xuất alpha ở đầu gửi và kiểu straight hay premultiplied ở đầu nhận. [CasparCG HTML Producer](https://casparcg.com/docs/wiki/server/producers/html-producer) · [CasparCG Channels](https://casparcg.com/docs/wiki/server/channels) · [vMix NDI/OMT Alpha](https://www.vmix.com/help29/NDIAlphaChannel.html)

## So sánh trong một lần diễn tập

Dùng cùng một trang HUD, bản ghi trận, độ phân giải và tốc độ khung hình để thử hai đường dựng. Thử lúc có chuyển cảnh, đồ họa động và phát lại highlight đồng thời. Ghi số khung rơi, thời gian dựng, tải máy master, chất lượng viền trong suốt và sai lệch giữa thời điểm số liệu đổi với hình trận. Thử khởi động lại nguồn đồ họa khi master vẫn đang nhận hình trận. vMix có màn hình Statistics theo dõi khung rơi và đồng bộ âm thanh, cùng thống kê truyền cho SRT. [vMix Statistics](https://www.vmix.com/help29/Statistics.html)
