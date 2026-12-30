# Live Client Data API cho HUD phát sóng LMHT

Ghi chú nghiên cứu ngày 21/11/2026. Riot mô tả Game Client API là HTTPS cục bộ dành cho ứng dụng native. Live Client Data API cung cấp dữ liệu trong trận đang chạy. Tài liệu mô tả gameTime, danh sách người chơi, đội, cấp độ, đồ, phép bổ trợ, K/D/A, CS, hẹn hồi sinh và danh sách sự kiện. [Riot Developer Portal](https://developer.riotgames.com/docs/lol#game-client-api_live-client-data-api)

## Mục tiêu và cảnh báo sự kiện

Bộ dữ liệu mẫu có hạ trụ, nhà lính, rồng, Sứ Giả, Baron và hạ gục tướng. Tên người kết liễu trong mẫu là chuỗi tên. Khi thử trên patch của giải, cần kiểm tra việc gắn sự kiện với người chơi và đội, các lượt cập nhật lặp lại sau reconnect và các mục tiêu đặc thù của patch. Mẫu công khai minh họa cấu trúc, với EventID và EventTime bằng 0 trong các mục mẫu. [JSON sự kiện mẫu của Riot](https://static.developer.riotgames.com/docs/lol/liveclientdata_events.json)

## Những điểm cần xác minh trong phòng custom

Ngày 06/10/2020, RiotTuxedo cho biết Riot thiết kế Live Client Data API cho người chơi trên máy chạy trận. Nhiều tính năng chạy được ở chế độ quan sát, và tại thời điểm đó Riot xếp lỗi riêng của chế độ quan sát ngoài phạm vi hỗ trợ. Hành vi trên patch và máy quan sát của giải cần được kiểm tra khi diễn tập. [Phản hồi của RiotTuxedo](https://github.com/RiotGames/developer-relations/issues/236#issuecomment-704176949)

Tài liệu mô tả `currentGold` trong nhóm Active Player. Khi chạy trận custom thử, đối chiếu các trường cần đưa lên sóng với hình observer, nhất là tổng vàng, hồi chiêu của cả mười tuyển thủ và sự kiện mục tiêu. Lặp phép thử khi vào trận, tạm dừng và kết nối lại. [Tài liệu LoL của Riot](https://developer.riotgames.com/docs/lol)
