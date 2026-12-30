# Bộ mẫu Spectator và checklist nghiệm thu OCR cho HUD LMHT

Tài liệu đi kèm đặc tả khung HUD, tự rà ngày 26/11/2026. Đây là cách chuẩn bị mẫu và ghi kết quả, không phải xác nhận phần mềm đã chạy hay các ngưỡng đã đạt. Các chi tiết bổ sung vẫn chờ xem lại cùng người dùng. Tham chiếu [đặc tả](../docs/superpowers/specs/2026-11-21-lol-hud-design.md) và [chú thích vùng OCR](lol-hud-11-capture-va-vung-ocr.md).

## Mẫu cần có khi thuận tiện

- **Một PNG toàn khung 1920 × 1080** từ cửa sổ Spectator của máy kỹ thuật. Bật bảng điểm, bảng tuyển thủ và đồng hồ mục tiêu; giữ nguyên khung không crop hoặc resize. Ghi patch, ngôn ngữ client và thiết lập tỉ lệ HUD. Ghi rõ mẫu là trận custom đang chạy hay replay.
- **Một SVG cùng khung**, nếu có, với `viewBox="0 0 1920 1080"`. Dùng hình chữ nhật có ID như `game_clock`, `team_blue_gold`, `player_blue_1_cs`. Ghi rõ những ô có thể đổi vị trí trong game. SVG chỉ căn tọa độ gốc; PNG mới dùng để đối chiếu chữ và icon. [MDN: viewBox](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/viewBox)
- **Một clip không cắt từ máy kỹ thuật**, nếu có: chọn đoạn có số vàng, mạng hoặc trạng thái mục tiêu thay đổi và bảng điểm hiển thị. Các tình huống khó có thể bổ sung ở clip riêng để tránh nén lại cả ván. Nếu dùng hai máy quan sát, lấy một đoạn tương ứng của hình phát để đối chiếu đồng bộ.

## Nhãn kiểm thử gợi ý

| Cột | Cách ghi |
| --- | --- |
| Ván, patch, cấu hình | Mỗi mẫu gắn đúng ván và hồ sơ 1080p đã ghi; không trộn nhãn khi đổi bên hoặc đổi patch. |
| Mốc quan sát | Timestamp video khi thấy số hoặc icon, và thời gian trong game nếu nhìn được. Tách hai loại thời gian. |
| Ô và giá trị đúng | ID ô, chữ hiển thị nguyên văn, giá trị chuẩn hóa nếu cần; ghi rõ nếu ô bị che hoặc không có dữ liệu. Giữ độ chính xác như UI gốc khi chỉ có vàng biểu diễn dạng x.xk. |
| Kết quả của tool | Giá trị công bố, giá trị giữ tạm, ô ẩn, mã khung được đọc, phiên chạy, thời điểm giá trị lên trang HTML và quan sát của kỹ thuật. |

## Cách tính mốc thử

Đây là quy tắc thử đề xuất, không phải một chuẩn ngành. Chốt clip và nhãn trước khi chạy tool. Với mỗi trường, chọn mẫu đều theo thời gian (mặc định một mẫu mỗi giây) và đánh dấu thêm tất cả lần giá trị thật thay đổi. So kết quả OCR với đúng khung nguồn đã gắn nhãn, không so số từ hai thời điểm khác nhau. Không tạo thêm mẫu vì tool gửi lặp kết quả.

Trong tập mẫu đã chọn, chỉ các ô nhìn rõ và có thể xác định giá trị thật mới vào mẫu số. Gọi **C** là mẫu đọc mới đúng, **W** là mẫu đọc mới sai và **U** là mẫu bị từ chối, bị ẩn, giữ tạm hoặc không có kết quả mới. Tính riêng từng trường:

| Chỉ tiêu | Cách tính và mốc thử |
| --- | --- |
| Đúng trong số đã công bố | `C / (C + W)` ≥ 99%. Nếu không công bố mẫu nào, ghi chưa đánh giá được, không ghi 100%. |
| Đọc đúng trên số cơ hội hợp lệ | `C / (C + W + U)` ≥ 95%. Cách này không cho phép đạt chỉ bằng việc ẩn gần hết dữ liệu. |
| Độ trễ khi đổi số | Từ frame đầu tiên thấy thay đổi đến khi HTML hiện giá trị đúng; báo P95 ≤ 1 giây, kèm số lần đo. Lần đổi bị bỏ lỡ ghi riêng và tính thất bại về độ phủ; không gán độ trễ bằng 0. |

Báo riêng kết quả của mẫu đều theo thời gian và các lần thay đổi; cả hai phải được xem khi đánh giá. Ghi mọi giá trị sai xuất hiện ngoài các mốc lấy mẫu vào danh sách lỗi để không bỏ sót nháy số sai. Với trường ít đổi như số trụ hay mục tiêu, báo số trạng thái/lần đổi thực sự được thử; nhiều khung cùng một số không chứng minh đã nhận đúng các trạng thái khác. Nếu chỉ có một vài mẫu, giữ trạng thái chưa đủ dữ liệu để kết luận.

## Bài thử trước khi phát

- [ ] **Khung hình đúng:** xác nhận cửa sổ về 1080p, mốc của từng cụm khớp với PNG/SVG; nếu chọn nhầm nguồn thì không công bố số liệu.
- [ ] **Vùng xê dịch, bị che hoặc mất:** thử di chuyển cụm, tắt/bật bảng, pause và kết nối lại; xác nhận tự tìm lại ở ca có mốc, từ chối khi không khớp. Thử riêng nguồn ngừng giao khung với nguồn vẫn có khung mới nhưng số mạng không đổi: trường hợp đầu hết hạn, trường hợp sau vẫn được đọc xác nhận lại. Không coi chỉ riêng việc đồng hồ đứng yên là bằng chứng game treo. Ca không có giá trị chắc không biến thành 0; số tin cậy cuối giữ tối đa 2 giây.
- [ ] **Sai số theo từng trường:** lấy mẫu có thay đổi thực sự cho đồng hồ, mạng, trụ, vàng, mục tiêu. Đo tỷ lệ giá trị đúng trên số công bố (mốc 99%) và tỷ lệ lần đọc đúng khi ô hợp lệ, nhìn rõ (mốc 95%). Ghi rõ mẫu quá ít thay vì kết luận đạt. Thử riêng bộ ảnh icon, có ca ô trống và icon mờ.
- [ ] **Thời gian:** đo từ frame trên máy OCR đến khi trang HUD hiện số tương ứng (mốc P95 ≤ 1 giây); tính thay đổi bị bỏ lỡ vào độ phủ. Dùng đồng hồ hoặc cùng một sự kiện so thêm giữa HUD và hình observer đưa lên vMix.
- [ ] **Đổi ván và mất kết nối:** kiểm tra trạng thái không lẫn ván khi đổi bên, remake, mở lại trang hoặc khởi động lại dịch vụ. Trang kết nối xóa live khi nhận ván mới; trang mất kết nối tự hết hạn trong tối đa 2 giây, sau đó lấy lại đúng ván trước khi hiện. Không cấp lại thời gian giữ cho dữ liệu cũ; popup đã qua không phát lại. Thử tua lùi nguồn quan sát để xác nhận dữ liệu dẫn xuất và sự kiện không cộng lặp.
- [ ] **Draft:** thử tiêu chuẩn, Fearless, sửa lượt trước và xác nhận trùng. Khi remake, lịch sử chỉ cộng các ván được xác nhận hợp lệ.
- [ ] **Trang vMix:** thử cả sáu URL ở 1080p, nền trong suốt ở cảnh đè hình, bảng 10 tuyển thủ hiện mặc định và tắt được, minimap không bị che, chữ tiếng Việt dài không tràn, KV đổi mà không ảnh hưởng vùng OCR.

Hướng dẫn kỹ thuật tham chiếu: [thu hình cửa sổ Windows](https://learn.microsoft.com/en-us/windows/apps/develop/media-authoring-processing/screen-capture) · [Tesseract: cải thiện dữ liệu ảnh đầu vào](https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html) · [vMix Web Browser input](https://www.vmix.com/help29/WebBrowser.html).
