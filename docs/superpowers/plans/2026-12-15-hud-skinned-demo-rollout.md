# HUD mẫu có skin mùa — bàn giao ngắn

**Phạm vi:** tiếp tục bản chạy thử theo 'tiếp tục sửa đi / demo thôi nhé / để tôi còn gán đọc...'. Dữ liệu mẫu gắn nhãn; gắn đọc ảnh/cửa sổ chỉ là thao tác thủ công có ROI xác nhận. Không nối Spectator thật, không hứa độ chính xác OCR.

1. **Ổn định lõi và trình duyệt:** giữ TTL 2 giây, chặn kết quả ván/nguồn cũ; nền document gốc trong suốt; KDA/CS mẫu hết hạn cùng nguồn; hai tab phải xác nhận lại ROI khi nguồn do tab kia thay. TTL, chủ sở hữu và thứ tự sự kiện kiểm bằng Node và Playwright/Edge, dùng ảnh tổng hợp.
2. **KV theo trạng thái:** dùng chung core cho trường mùa/skin. Thao tác có phiên; chỉ nhận đường dẫn/ảnh an toàn và giới hạn chữ. Không ghi đè profile, layout, draft hay trận.
3. **Chỉnh KV trong bảng điều khiển:** `kv.js` và bảng `KV & mùa`; chọn mẫu, màu, chữ, ảnh, xuất/nhập JSON. Mỗi ảnh lưu một lần, không nhân theo từng cảnh; giữ ảnh khi chỉ đổi kiểu. CSS nằm ở `public/season.css` để sửa tay; HTML dùng textContent cho tên đội.
4. **Kiểm, dựng và hướng dẫn:** tái tạo `preview.html`; chạy Node + Playwright, xác nhận giao diện KV hoạt động và lưu kết quả. Cập nhật README và ghi nhật ký. Chỉ hứa kiểm thử ảnh tổng hợp; chưa thử phát sóng thật.

Thực hiện trực tiếp, không Git (workspace chưa từng có repo); kiểm soát duy nhất bằng `app/progress.md`, test và tệp nguồn.
