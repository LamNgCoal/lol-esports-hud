# Cấu hình máy quan sát khi dùng LHM cho LMHT

Ghi chú nghiên cứu ngày 21/11/2026. LHM mô tả tính năng nhận dạng ký tự từ màn hình (OCR) để lấy một số thống kê cho Ultra HUD, Premium HUD và một số HUD tùy chỉnh. Máy đọc dữ liệu cần chạy game ở 1920 × 1080, chế độ cửa sổ không viền. Ba thành phần cần hiện liên tục gồm Score Display cho tỷ số và mục tiêu, Scoreboard cho K/D/A và chỉ số lính, cùng Objective Timers cho đồng hồ mục tiêu. Tài liệu liệt kê ba bộ font OCR là English, Chinese và Korean. Cần thử khả năng đọc với ngôn ngữ và font mà máy quan sát thực tế dùng. [Cấu hình League of Legends của LHM](https://guide.lhm.gg/docs/lhm-basics/games-configurations/league-of-legends/)

## Cấu hình hai máy

Nếu ê-kíp cần ẩn các bảng gốc khỏi hình phát, LHM mô tả cách dùng hai máy trên cùng mạng và tài khoản hoặc Enterprise workspace. Máy đọc OCR bật các bảng nguyên bản và chạy chế độ Server. Máy dựng HUD chạy chế độ Client. Hướng dẫn Premium HUD yêu cầu đối chiếu thời gian trong trận giữa hai máy khi thử bằng replay. Các thông số trong ghi chú là yêu cầu do nhà cung cấp công bố. Khả năng nhận dạng và độ đồng bộ cần được đo trong một buổi diễn tập. [LHM Premium HUD](https://guide.lhm.gg/docs/lhm-basics/league-of-legends-premium-hud/#using-second-pc-for-data-read)
