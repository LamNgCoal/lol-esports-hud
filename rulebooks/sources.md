# Nguồn

Ngày lấy: 2026-12-28. Trang chính thức có thể thay đổi theo patch/mùa.

## League of Legends

- https://www.leagueoflegends.com/en-us/how-to-play/ — giới thiệu 5v5, Nexus, trụ/ức chế, rừng, 5 vai trò, kinh nghiệm/vàng, kỹ năng/phép/trang bị.
- https://wiki.leagueoflegends.com/en-us/Summoner%27s_Rift — mô tả bản đồ, 3 đường, trụ theo đường, ức chế, rồng nguyên tố, Rift, Baron, Voidgrubs.
- https://developer.riotgames.com/docs/lol — Live Client Data API (allgamedata, events, allPlayers).

## Teamfight Tactics

- https://teamfighttactics.leagueoflegends.com/en-us/ — trang chính, Set 19 Prismatic Tour, mô tả auto battler 8 người.
- https://support.riotgames.com/en-us/tft/account/teamfight-tactics-ranked-faq — hệ thống rank, LP, placement, decay.
- https://competetft.com/en-US/ — hệ thống thi đấu cộng đồng/Tactician's Cup.

## VALORANT

- https://support.riotgames.com/en-us/valorant/gameplay/welcome-to-valorant — 5v5, một mạng mỗi vòng, first to 13, Spike.
- https://playvalorant.com/en-us/agents/ — danh sách agent và vai trò.
- https://playvalorant.com/en-us/ — trang chính.

## Liên Quân Mobile

- https://lienquan.garena.vn/ — trang chủ.
- https://lienquan.garena.vn/hoc-vien/che-do-choi/ — danh sách chế độ chơi.
- https://lienquan.garena.vn/hoc-vien/che-do-choi/d/5v5-pvp-cup-vinh-quang/ — luật Cúp Vinh Quang.
- https://lienquan.garena.vn/hoc-vien/che-do-choi/d/5v5-pvp-binh-nguyen-vo-tan/ — bản đồ 5v5 tiêu chuẩn.
- https://lienquan.garena.vn/hoc-vien/bang-ngoc/ — bảng ngọc và chỉ số từng viên.
- https://lienquan.garena.vn/hoc-vien/trang-bi/ — trang bị.
- https://lienquan.garena.vn/hoc-vien/phu-tro/ — phụ trợ.
- https://lienquan.garena.vn/hoc-vien/phu-hieu/ — phù hiệu.

## Ghi chú kiểm chứng

- Các trang Riot và Garena được lấy qua trang gốc; riêng một số trang render bằng JavaScript nên đọc qua proxy văn bản (r.jina.ai) để lấy nội dung.
- Không tải được PDF rulebook giải đấu (LCS/LEC/VCT/TFT) từ link ổn định trong lần kiểm tra này. Các đường `/rules` của lolesports.com và valorantesports.com trả 404. Nếu cần rulebook giải đấu, phải tìm theo mùa cụ thể từ trang giải hoặc tài liệu ban tổ chức gửi.
- Số liệu chi tiết (giá trị vàng, thời gian hồi, spawn timer, tên item) không chép vào đây để tránh sai theo patch; cần đối chiếu client/wiki trước khi dùng trong sản phẩm.

## API & nền tảng (truy cập 2026-12-28)

- Riot Developer Portal — LoL docs, Live Client Data API, LCU, Tournament API, Data Dragon: https://developer.riotgames.com/docs/lol
  - Ghi chú: LCU "not officially supported for use with third party applications"; Live Client Data API chỉ dùng khi đang trong trận.
- Riot Developer Portal — VALORANT docs, VAL APIs, content catalog, community competition: https://developer.riotgames.com/docs/valorant
- Riot API reference: https://developer.riotgames.com/apis
- Overwolf GEP status/supported games (có LoL, TFT, VALORANT): https://dev.overwolf.com/ow-native/live-game-data-gep/game-events-status-health
- Overwolf LoL events: https://dev.overwolf.com/ow-native/live-game-data-gep/supported-games/league-of-legends/?game-tab=docs
- Overwolf TFT events (có cảnh báo không được hiển thị augment): https://dev.overwolf.com/ow-native/live-game-data-gep/supported-games/teamfight-tactics/?game-tab=docs
- Overwolf VALORANT events: https://dev.overwolf.com/ow-native/live-game-data-gep/supported-games/valorant/?game-tab=docs
- Overwolf Riot GEP changelog (cập nhật trang 2026-05-10): https://dev.overwolf.com/docs/riot-games-gep-changelogs
- GRID plans (Media plan có live API/WebSocket; giá theo hợp đồng): https://grid.gg/plans/ (truy cập 2026-12-28; `/open-access/` chuyển về `/plans/`)
- Riot Games Open Access (trang JS trống khi truy cập 2026-12-28): https://riot.grid.gg/
- GitHub repo dùng trong báo cáo: xem bảng ở `research-4games.md` (dữ liệu GitHub API ngày 2026-12-28).

## Các điểm đánh dấu chưa xác minh

- Mốc TFT chuyển sang client riêng 04/11/2026: người dùng cung cấp, chưa tự xác minh thông báo chính thức.
- Atakhan bị gỡ từ patch 26.1; đường trên lên cấp 20 sau role quest; đường dưới có ô trang bị thứ 7; Rift đổi sau con rồng thứ hai: người dùng cung cấp, chưa tự đối chiếu patch notes.
- Riot Games Open Access/GRID: dữ liệu bị trễ, điều khoản / phạm vi với LMHT và VALORANT chưa tự xác minh (phải đăng ký mới thấy).
- API nội bộ của client VALORANT: chưa xác minh điều khoản Riot áp dụng; không khuyến nghị dùng.
