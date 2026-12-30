# Data Dragon và dữ liệu sau trận cho HUD LMHT

Ghi chú nghiên cứu ngày 21/11/2026.

## Data Dragon và tài sản tiếng Việt

Riot cung cấp dữ liệu tĩnh và ảnh theo patch cho tướng, vật phẩm, ngọc và phép bổ trợ. Có locale vi_VN. Riot cập nhật Data Dragon thủ công, nên tệp của patch có thể xuất hiện muộn và phiên bản kho ảnh có thể lệch với phiên bản client của khu vực. Gắn một phiên bản đã xác nhận cho giải và thử trước các trường hợp ảnh thiếu. [Data Dragon](https://developer.riotgames.com/docs/lol#data-dragon) · [Danh sách locale](https://ddragon.leagueoflegends.com/cdn/languages.json) · [Các phiên bản](https://ddragon.leagueoflegends.com/api/versions.json)

## Match-V5, Tournament API và Replay API

Match-V5 thuộc nhóm dịch vụ lịch sử trận, dùng làm ứng viên đối chiếu hoặc làm đồ họa sau trận khi trận có dữ liệu và quyền sử dụng. Tournament API mô tả việc tạo mã cho giải, sự kiện lobby và callback khi trận kết thúc. Replay API điều khiển phát lại và camera. Khi lập bảng nguồn cho từng trường, phân biệt thời điểm dữ liệu xuất hiện trong lobby, trong ván, sau trận hoặc khi phát lại. [Match-V5](https://developer.riotgames.com/apis#match-v5) · [Tournament API](https://developer.riotgames.com/docs/lol#tournament-api) · [Replay API](https://developer.riotgames.com/docs/lol#game-client-api_replay-api)

## Dữ liệu custom và hiển thị

Trang chính sách của Riot nêu điều kiện opt-in khi công khai lịch sử trận custom của người chơi và đề cập RSO cho trường hợp cung cấp dữ liệu riêng cho người chơi. Kiểm tra điều kiện cụ thể của giải và sản phẩm nếu đồ họa sau trận dùng lịch sử custom. [Chính sách LoL của Riot](https://developer.riotgames.com/docs/lol#game-policy)
