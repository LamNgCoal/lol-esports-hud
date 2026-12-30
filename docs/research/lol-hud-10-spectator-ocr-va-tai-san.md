# Đọc HUD Spectator và chọn bộ icon LMHT theo patch

Ghi chú nghiên cứu ngày 21/11/2026. LHM xác nhận dùng OCR trên HUD observer gốc và yêu cầu giữ Score Display, Scoreboard cùng Objective Timers hiển thị. Hướng dẫn LHM hiện nêu 1920 × 1080 ở chế độ cửa sổ không viền và hỗ trợ bộ font English, Chinese và Korean. Đây là bằng chứng về các vùng mà sản phẩm LHM sử dụng. Vùng đọc, kích thước chữ và trạng thái các biểu tượng của dự án này sẽ được xác định trên ảnh không cắt từ máy kỹ thuật. [LHM: giải pháp OCR](https://lhm.gg/blog/lhm-4-11-0-release-notes) · [LHM: cài đặt League of Legends](https://guide.lhm.gg/docs/lhm-basics/games-configurations/league-of-legends/)

## Nguồn tướng, đồ, phép bổ trợ và mục tiêu

- [Data Dragon của Riot](https://developer.riotgames.com/docs/lol#data-dragon): tìm tướng, vật phẩm, phép bổ trợ và dữ liệu bản địa hóa. Chọn bản tương ứng patch giải.
- [Tài liệu đường dẫn CommunityDragon](https://raw.githubusercontent.com/CommunityDragon/Docs/refs/heads/master/assets.md): chỉ nơi tìm ảnh tướng vuông, ảnh tướng tròn trong HUD, ảnh theo skin, biểu tượng kỹ năng và biểu tượng vật phẩm. Đường dẫn có thể đổi theo patch.
- [CDragon: thư mục thông báo trong trận](https://raw.communitydragon.org/latest/game/assets/ux/announcements/): danh mục có ảnh Baron, nhiều loại Rồng Nguyên Tố, Sứ Giả và Voidgrub. [CDragon: thư mục Spectator](https://raw.communitydragon.org/latest/game/assets/ux/spectator/): danh mục có atlas đồng hồ mục tiêu và biểu tượng nhà lính. Kiểm tra vị trí cắt, hình thực tế và các tài sản như biểu tượng trụ trước khi dùng. Đường dẫn `latest` dùng để tra cứu; bộ dùng trên sóng nên chỉ rõ phiên bản.

## Phân loại nguồn khi kiểm tra screenshot hoặc clip

1. Chữ và số: đối chiếu đồng hồ, điểm hạ gục, CS và những số liệu đang hiển thị, kể cả vàng viết tắt nếu có. Giữ độ chính xác như giao diện gốc khi hiển thị số đã đọc.
2. Hình: đối chiếu tướng, trang bị, phép bổ trợ và mục tiêu bằng ảnh crop thực tế. Ảnh gốc từ kho tài sản giúp lập danh mục; crop thật mới thể hiện scaling, trạng thái mờ, sắc độ và nền ảnh mà máy sẽ đọc.
3. Chỉ số tính từ dữ liệu: gắn nhãn và ghi đầu vào của biểu đồ vàng hoặc Baron power play. Chỉ tạo giá trị khi có đủ quan sát cùng mốc thời gian trong ván.
4. Vùng ẩn hoặc độ tin cậy thấp: phân biệt chưa đọc được với giá trị 0; theo dõi ca thiếu do camera, menu, chuyển cảnh hoặc phản chiếu màu. Cần ảnh mẫu cho chế độ kill feed, giao tranh và replay nếu sẽ dùng chúng.

CommunityDragon ghi tài sản thuộc Riot. Kiểm tra điều kiện phát sóng của giải và quyền dùng logo, hình ảnh, font trước khi phân phối bộ đồ họa. [Chính sách Riot về nội dung cộng đồng](https://www.riotgames.com/en/legal)
