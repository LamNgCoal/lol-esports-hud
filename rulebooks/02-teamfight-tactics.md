# Teamfight Tactics — rulebook cơ chế

Nguồn chính: trang Teamfight Tactics của Riot, trang hỗ trợ TFT (Ranked FAQ), trang Compete TFT. Ngày lấy: 2026-12-28. Set hiện tại trên trang chủ: **Set 19 — Prismatic Tour** (Unlocks trở lại).

## Thể thức

- Auto battler 8 người, chơi trên PC/Mac/mobile. Mỗi người có một Tactician với 100 máu.
- Mục tiêu: sống sót tới cuối cùng. Mỗi vòng thua bị trừ máu theo số đơn vị địch còn sống và giai đoạn trận.
- Trận đấu gồm các stage/vòng: vòng chuẩn bị, vòng lính/quái, vòng đấu người với người, vòng carousel (draft chung). Xen kẽ có vòng chọn augment.

## Kinh tế và shop

- Vàng mỗi vòng: thu nhập cơ bản, lãi (1 vàng mỗi 10 vàng, tối đa 5 vàng ở 50), thưởng thắng/thua liên tiếp, bán tướng/trang bị.
- Shop 5 ô tướng. Đổi shop 2 vàng. Mua 4 vàng kinh nghiệm để lên cấp (mỗi lần 4 XP).
- Cấp tối đa 10. Xác suất ra tướng theo bậc (1-5 vàng) phụ thuộc cấp.
- Mỗi tướng có đồng đội trong pool chung của cả 8 người. 3 bản 1 sao thành 2 sao; 9 bản 1 sao (3 bản 2 sao) thành 3 sao.
- Bán tướng hoàn lại vàng; tướng 2 sao/3 sao hoàn theo công thức tương ứng.

## Tướng, tộc/hệ, trang bị

- Tộc/hệ (traits) kích hoạt khi đủ ngưỡng tướng trên sân; ngưỡng và hiệu ứng thay đổi theo Set.
- Tướng có thể lên 3 sao, mỗi sao tăng máu, sát thương và chỉ số kỹ năng.
- Trang bị: xây từ 2 thành phần (item components) hoặc nhận từ carousel/anvil. Tối đa 3 trang bị một tướng; có item tiêu hao, item chức năng (remover, duplicator), augment hỗ trợ không mang.
- Carousel vòng đầu và định kỳ: tướng kèm một thành phần trang bị, chọn theo thứ tự vòng trước.
- Augment (nâng cấp) xuất hiện ở các mốc vòng; chọn 1 trong 3 phương án, có bậc Bạc/Vàng/Lăng Kính.
- Hệ thống giải đấu: Ranked theo LP, các bậc Iron → Challenger; 5 trận xếp hạng đầu mỗi mùa; chia thưởng từ Vàng trở lên; mùa Ranked dài khoảng 4 tháng và đổi theo Set.

## Ghi chú HUD

- Không có Live Client Data API công khai như LoL PC. HUD phải đọc từ video/spectator hoặc API giải đấu.
- Lưu ý client: theo người dùng cung cấp, từ 04/11/2026 TFT chuyển sang client riêng (không còn nằm trong client LMHT). Overwolf GEP docs (2026-12-28) cũng ghi TFT có Game ID riêng 28164 và "standalone (UE5) TFT client" ở một số trường (traits). Vì vậy code bắt cửa sổ LMHT/crop theo toạ độ client cũ phải kiểm tra lại trên client TFT mới. Mốc ngày 04/11/2026 chưa tự xác minh từ thông báo chính thức.
- Không có bảng ngọc trong TFT; hệ thống nâng cấp trong trận là tướng 1-3 sao, trang bị, tộc/hệ và augment.
- Chỉ số cần hiển thị: vòng/stage, đồng hồ vòng, máu từng người, vàng, cấp/XP, streak, tổ đội hình (tên tướng + sao + trang bị), tộc/hệ, shop, bảng xếp hạng sau mỗi vòng.
- Trong ván đấu có 8 người, bảng xếp hạng thay đổi theo từng vòng; HUD nên có panel riêng cho danh sách 8 người và bảng trận.

## Nguồn

- https://teamfighttactics.leagueoflegends.com/en-us/
- https://support.riotgames.com/en-us/tft/account/teamfight-tactics-ranked-faq
- https://competetft.com/en-US/
