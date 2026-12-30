# HUD OCR và HTML — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Tạo bản chạy thử có HTML xem ngay, năm cảnh dùng với máy chủ LAN, bảng kỹ thuật và luồng OCR số từ ảnh/cửa sổ do người dùng chọn. Màn chờ do GTZIP riêng của vMix đảm nhiệm.

**Architecture:** JavaScript dùng chung cho lõi trạng thái, kiểm tra số, TTL, draft và hình học ROI; Node phục vụ tệp và snapshot. Trình duyệt máy kỹ thuật thu hình và chạy Tesseract.js cục bộ, gửi giá trị có định danh ván/phiên/khung; trang phát chỉ đọc. Tệp preview tự chứa cho phép xem bố cục và dữ liệu mẫu mà không cần máy chủ.

**Tech Stack:** Node 24 đã có, HTML/CSS/JS thuần, Tesseract.js 7.0.0, Playwright 1.65.1 chỉ cho kiểm thử.

**Spec:** ../specs/2026-11-21-lol-hud-design.md

## Global Constraints

- Đầu vào hiệu chỉnh và canvas đầu ra 1920 × 1080; bố cục B mặc định hiện bảng 10 tuyển thủ.
- Giữ dữ liệu đáng tin cuối tối đa 2 giây; không dùng giá trị cũ hoặc frame cũ để gia hạn.
- Mỗi cảnh có URL riêng: draft, live, pause, break, result; dữ liệu demo phải có nhãn rõ.
- Draft nhập tay; Fearless chỉ nhận pick của ván hợp lệ, giữ ID đội khi đổi bên.
- Tỷ lệ gốc là tạm: chỉnh riêng layout đầu ra và ROI đầu vào, không tuyên bố đã căn Spectator.
- Bản đầu chưa nhận dạng icon/tướng tự động, chưa bảo đảm tự dò lại cụm mốc. Chỉ phát OCR các vùng số đã được người vận hành căn và xác nhận; sai kích thước/nguồn thì dừng công bố.
- Cửa sổ capture do người dùng cấp quyền; các tài nguyên OCR phục vụ từ máy chủ sau khi cài. Kiểm thử ảnh tổng hợp không thay thế trận thật.
- Yêu cầu mới 'cứ làm đi' cho phép thực hiện và kiểm thử ngay; không yêu cầu thêm lượt duyệt kế hoạch.

## Review Focus

- Mở trang phát lại, ngắt dịch vụ, hoặc sang ván trong lúc OCR đang xử lý: không hiện số live của ván cũ.
- Khung không mới, số OCR mơ hồ, NaN, tọa độ vượt ảnh: không công bố giá trị phỏng đoán.
- Sửa draft trước đó, remake, xác nhận trùng và đổi bên: không cộng lặp điểm/tướng.
- HTML nhập tên đội hoặc import JSON/SVG: không thực thi mã hay truy cập tệp ngoài thư mục public.
- Bố cục preview phải đúng 16:9, nền live trong suốt, chỉnh tỷ lệ không thay ROI.

## Task 1: Lõi trạng thái và ROI

**Files:** Create `app/public/core.js`, `app/tests/core.test.cjs`.
**Interfaces:** `HudCore.createState()`, `applyAction(state, action, now)`, `snapshot(state, now)`, `parseValue(text, type)`, `validateRoi(roi, width, height)`; state có seriesId/gameId/sessionId/revision; observation có frameId, observedAt, confidence, raw.

- [x] Viết test cho TTL 2s, frame lặp, kết quả ván cũ, dữ liệu số không hợp lệ, đổi bên, Fearless/remake/xác nhận trùng và ROI vượt biên.
- [x] Chạy `node --test --test-isolation=none tests/core.test.cjs`; xác nhận RED vì thiếu lõi.
- [x] Thực hiện lõi thuần, không trộn thao tác DOM hoặc I/O.
- [x] Chạy lại cùng lệnh; tất cả PASS.

## Task 2: Máy chủ và các cảnh HTML

**Files:** Create `app/server.cjs`, `app/public/{index.html,scene.html,style.css,render.js,control.js}`, `app/tests/server.test.cjs`.
**Consumes:** Task 1; snapshot gửi kèm thời hạn còn lại, client tự trừ theo performance.now().
**Produces:** GET `/api/state`, POST `/api/action` chỉ với token điều khiển; GET `/hud/:scene`, `/control` và tệp cục bộ. Dịch vụ bind loopback mặc định, có tùy chọn LAN.

- [x] Viết test máy chủ: đủ cảnh, sửa có token, sai token, đường dẫn ngoài public bị chặn, ván mới xóa live.
- [x] Chạy test trước: RED vì thiếu server.
- [x] Thực hiện server, lưu metadata nhưng không khôi phục live; vẽ các cảnh, đội, 10 hàng, draft và điều khiển layout bằng CSS variables.
- [x] Chạy suite core + server: PASS.

## Task 3: Nguồn hình và OCR

**Files:** Create `app/public/ocr.js`, `app/tests/browser.cjs`, `app/package.json`, `app/scripts/prepare.cjs`.
**Consumes:** ROI và parseValue ở Task 1; action observation ở Task 2.
**Produces:** ảnh PNG hoặc capture 1920×1080, chọn/kéo vùng đọc, sửa ROI bằng số, nhập/xuất hồ sơ JSON, import rect SVG an toàn; crop OCR số qua worker local.

- [x] Viết browser test cho ROI roundtrip, đọc một crop tổng hợp, gắn số đúng vào ván hiện tại; dừng nguồn và thấy số hết hạn.
- [x] Chạy RED khi UI/engine chưa có.
- [x] Thực hiện nguồn, worker và kiểm tra kích thước/nguồn; chụp thông tin ván trước await OCR để không gửi sang ván khác.
- [x] Chạy browser test và suite lõi: PASS; lưu screenshot.

## Task 4: Bản preview và bàn giao

**Files:** Create `app/public/preview.js`, `app/scripts/build-preview.cjs`, `app/preview.html`, `app/README.md`, `app/start-hud.cmd`.
**Consumes:** core + renderer. Preview dùng dữ liệu mẫu cục bộ có nhãn, không giả là OCR thật.
**Produces:** HTML tự chứa xem qua file://; công cụ chuyển cảnh, ẩn bảng, đổi tên đội, chỉnh tỷ lệ và mô phỏng mất dữ liệu.

- [x] Viết browser test: mở preview qua file://, thao tác thay đổi thật DOM, kiểm tra 16:9 và không tràn.
- [x] Xác nhận RED, tạo preview, chạy lại test PASS.
- [x] Rà độc lập toàn bộ bản chạy thử, sửa lỗi quan trọng bằng test trước; chạy đầy đủ suite và chụp trang.
- [x] Ghi README tiếng Việt, đường dẫn chạy và các giới hạn chưa nghiệm thu; trình bày preview và thư mục nguồn/zip nếu tạo được.

## Lưu vết

Thư mục hiện tại không có Git theo kiểm tra trước. Giữ sản phẩm trong `lol-esports-hud/app`, không sửa bản phác cũ; dùng `progress.md` ghi lệnh và kết quả thay cho commit. Không tạo repository hoặc worktree giả. Máy chủ thử nghiệm dùng cổng riêng, không thay máy chủ GUI đang chạy.
