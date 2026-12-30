# Đối chiếu nguồn dữ liệu cho HUD phát sóng LMHT

Ghi chú nghiên cứu ngày 21/11/2026. Dùng bảng này để xác định nguồn cho từng chỉ số khi lên thiết kế.

| Nguồn | Trường dữ liệu trong tài liệu | Thời điểm và điều kiện |
| --- | --- | --- |
| Spectator-V5 | Trận hiện tại theo PUUID, mã ván, bản đồ, thời điểm bắt đầu, thời gian đã qua, tướng bị cấm, đội, tướng, phép bổ trợ và ngọc của người tham gia. | Dùng để xác định trận và đội hình khi API có dữ liệu của trận. Schema công khai tập trung vào thông tin nhận diện và đội hình. [Spectator-V5](https://developer.riotgames.com/api-details/spectator-v5) |
| Match-V5 | K/D/A, vàng kiếm và tiêu, sát thương lên tướng, trang bị và patch của ván, kèm thông tin người chơi và đội. | Dùng cho tổng kết sau ván khi có quyền truy xuất dữ liệu. Các trường thời gian tạo trận, bắt đầu trận và kết thúc trên máy chủ có ý nghĩa riêng. [Match-V5](https://developer.riotgames.com/api-details/match-v5) |
| GRID | GRID giới thiệu dữ liệu cấm chọn, thứ tự pick, chênh lệch vàng và XP, đồng hồ mục tiêu, hạ gục và trạng thái trụ. | Phạm vi công bố gồm Worlds, MSI, First Stand và giải khu vực theo thỏa thuận bản quyền. Open Access phục vụ học tập và thử nghiệm phi thương mại với dữ liệu có độ trễ. Xác suất thắng nằm trong sản phẩm Prediction Feed. [Phạm vi dữ liệu LoL của GRID](https://grid.gg/data/games/league-of-legends/) · [Open Access](https://grid.gg/riot-open-access/) |

## Các trường cần hỏi khi chọn nguồn phát sóng

Với mỗi chỉ số, ghi nguồn dự kiến, quyền hiển thị, danh sách giải được cấp dữ liệu, thời gian nhận và cách khớp với đồng hồ trên hình phát. Dùng cùng một ván để đo sai lệch tại đầu trận, sau khi tạm dừng và sau khi kết nối lại. Giữ số liệu tổng kết và dữ liệu trong trận theo đúng thời điểm chúng xuất hiện trên chương trình.
