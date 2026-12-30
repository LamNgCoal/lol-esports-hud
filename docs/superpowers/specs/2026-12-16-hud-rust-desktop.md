# HUD LMHT desktop Rust/Tauri 2 + thiết kế lại Gán đọc

Ngày: 2026-12-16. Trạng thái: đã triển khai bản đầu, chờ người dùng kiểm tra.

## Bối cảnh và phạm vi

Người dùng nói hướng giao diện hiện tại đã tạm đúng ý, nhưng màn **Gán đọc** trông
tệ, hỏi có thật đã dùng skill unslop chưa, cho phép tìm thêm mã nguồn mở HUD để học
và yêu cầu build app bằng Rust. Phạm vi đợt này:

1. Audit và thiết kế lại màn Gán đọc theo skill unslop (CC BY 4.0).
2. Dựng app desktop Rust/Tauri 2, có server HTTP do Rust phục vụ URL HUD cho vMix.
3. Kiểm thử, chụp ảnh, ghi rõ giới hạn; giữ hướng giao diện đã được chấp nhận.

Không nằm trong phạm vi: viết lại toàn bộ state machine/OCR bằng Rust, đóng gói
installer MSI, kiểm thử với vMix/máy phát thật.

## Audit unslop màn Gán đọc (bản trước)

- **Thiếu vật liệu thật:** ảnh tổng hợp chỉ có ba con số trên nền trống; phần lớn khung
  là khoảng đen, không giống một ảnh HUD thật.
- **Nhãn che nội dung:** pill tên trường nằm trong ROI đè lên chính con số cần đọc.
- **Không có cận cảnh:** kéo vùng trên ảnh 1920 thu nhỏ không nhìn rõ số; không có
  cách kiểm tra vùng đã chọn.
- **Copy khung thử:** “Ảnh tổng hợp”, “Bản thử”, “Tạo ảnh thử” lặp lại; người vận hành
  phải tự suy ra đây là công cụ hiệu chuẩn hay form thử.
- **Trọng tâm sai:** phần chrome chiếm chỗ, còn “vật thể” cần hiệu chuẩn lại nhỏ và
  trống.

## Direction (năm dòng)

- **Product.** Bàn hiệu chuẩn cho kỹ thuật viên broadcast LMHT: gán vùng đọc OCR trên
  ảnh HUD thật rồi theo dõi HUD phát sóng.
- **Character.** calm, exact, quietly warm.
- **World.** phòng điều khiển ban đêm: kim loại tối, đèn tally hổ phách, vạch đo trên
  thiết bị.
- **Moments.** khung ảnh HUD thật với vùng đọc mảnh; ảnh cận cảnh vùng đang chọn
  (`29:18`, `6`, …) như kính lúp hiệu chuẩn.
- **Signature.** ô tally hổ phách và keycap cảnh; nhãn vùng chỉ hiện khi chọn, đặt
  ngoài vùng số.

## Thay đổi chính

- Ảnh mẫu thật: **LCK** (ảnh tham chiếu OpenForestUI, chuẩn hoá 1920×1080) và **HUD
  gốc** (ảnh người dùng cung cấp), có tab chuyển; vẫn nạp được ảnh 1920×1080 của người
  dùng. Năm vùng đầu (đồng hồ, mạng hai bên, vàng hai bên) được gán sẵn theo mẫu.
- Thêm ảnh cận cảnh vùng đang chọn vẽ từ chính ảnh nguồn (canvas 608×190, cập nhật khi
  kéo/đổi toạ độ/chọn trường).
- Vùng ROI viền mảnh sáng, có viền tối bảo đảm tương phản; nhãn trường chọn đặt trên
  hoặc dưới ROI (không đè số); các vùng khác không gắn nhãn.
- Bỏ mục “Nguồn” dài dòng ở cột phải; nguồn nằm ở hàng tab phía trên khung, credit nằm
  dưới khung.
- Giữ nguyên cơ chế xác nhận lại sau khi đổi vùng, Bỏ vùng, Đọc thử mô phỏng TTL 2s.
- Ảnh tự nạp giữ vùng hiện tại để chỉnh tiếp nhưng chưa có mẫu đọc mô phỏng.

## Kiến trúc Rust/Tauri 2

- **Cửa sổ:** Tauri 2 + WebView2, nội dung HTML/CSS/JS tĩnh trong `desktop/web`.
- **Rust:** `src-tauri/src/main.rs` mở server `tiny_http` (mặc định `127.0.0.1:4186`),
  nhúng `core.js`, `render.js`, `style.css`, `season.css`, `scene.html`; phục vụ
  `/hud/{draft,live,pause,break,result}`, `/api/state` (chỉ đọc), trang landing `/`.
- **Cầu nối:** WebView gọi Tauri command `publish_snapshot` mỗi 500 ms khi snapshot đổi;
  Rust giữ bản mới nhất; scene page poll `/api/state` 250 ms và vẽ bằng renderer hiện có.
- **Không mở ghi ra LAN:** không có endpoint POST/điều khiển qua HTTP; đổi trạng thái chỉ
  từ command nội bộ. `HUD_HOST=0.0.0.0` chỉ mở phục vụ đọc cho LAN.
- **Phương án đã cân nhắc:** egui/iced native loại vì phải viết lại renderer HUD và vMix
  vẫn cần URL trình duyệt; Node sidecar loại vì mục tiêu là build Rust; Tauri 2 giữ
  được UI đã chấp nhận, asset HUD dùng chung và có cửa sổ desktop thật.

## Build, chạy và kiểm thử

- Build: `powershell -ExecutionPolicy Bypass -File desktop\build.ps1 -Release`.
  Project path có dấu cách nên script trung chuyển crate sang
  `%USERPROFILE%\hud-rust-build\desktop` cho GNU windres; toolchain là Rust GNU +
  w64devkit + WebView2.
- Runtime: chạy `desktop\start-hud.cmd`; launcher chép bản build sang
  `%LOCALAPPDATA%\Programs\HUD-LMHT\HUD-LMHT.exe` rồi mở. Trên máy dựng, chạy exe trực
  tiếp trong thư mục dự án bị WebView2 từ chối (`0x800700AA`); đường cài đặt chạy được.
- Kiểm thử UI trial: 16 nhóm, cả nguồn và bản tự chứa.
- Kiểm thử desktop: `desktop/tools/verify-desktop.cjs` qua CDP + HTTP: UI hiển thị,
  mẫu LCK/HUD gốc + crop, thay đổi UI đến `/api/state`, `/hud/live` + `/hud/draft` vẽ
  đúng, `/hud/wait` 404, landing page.
- Ảnh: `desktop/screens/tauri-mapping-lck.png`, `tauri-mapping-native.png`,
  `vmix-live.png`, `vmix-draft.png`; report `desktop/screens/desktop-report.json`.

## Giới hạn và việc chưa làm

- State trận/draft/demo/OCR vẫn ở JavaScript; Rust chưa phải nguồn sự thật duy nhất.
- OCR vẫn mô phỏng; chưa nối Tesseract thật trong app Rust.
- Chưa test với vMix/observer thật; chưa có installer/MSI.
- Ảnh mẫu LCK/HUD gốc chỉ dùng học tập/nội bộ; quyền tài sản thuộc chủ tương ứng.
