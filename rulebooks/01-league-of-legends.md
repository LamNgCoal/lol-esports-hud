# League of Legends — rulebook cơ chế

Nguồn chính: trang *How to Play* của Riot, wiki chính thức League of Legends, API Live Client Data. Ngày lấy: 2026-12-28.

## Thể thức

- Game MOBA 5v5 trên máy tính (Windows/macOS). Bản đồ chính: Summoner's Rift.
- Mục tiêu: phá hủy Nexus của đối phương trước. Nexus được bảo vệ bởi 2 trụ Nexus và nằm sau hàng phòng thủ của đường.
- Đường đi: 3 lane (Top, Mid, Bot) cùng khu rừng và con sông. Lính xuất hiện đều theo đợt ở mỗi đội.
- Hai đội xanh (Order) và đỏ (Chaos), khởi đầu ở hai góc đối diện.

## Phòng thủ và mục tiêu

- Mỗi lane phía mỗi đội có: trụ ngoài, trụ trong, trụ ức chế (inhibitor turret), một ức chế.
- Phá ức chế làm bên phía đối phương của đường đó sinh thêm super minions.
- Mục tiêu trong rừng: Baron Nashor, Rồng nguyên tố (sáu loại: Lửa, Đất, Nước, Gió, Hextech, Hóa Kỹ), Linh hồn rồng khi đủ 4 rồng, Rồng cổ, Sứ giả Khe Nứt, Sâu hư không. Atakhan đã bị gỡ khỏi game từ patch 26.1 (người dùng cung cấp; chưa tự đối chiếu patch notes) — không đưa vào schema HUD.
- Sau khi con rồng thứ hai bị hạ, địa hình Rift đổi theo nguyên tố con rồng thứ ba (người dùng cung cấp; chưa tự đối chiếu patch notes). Linh hồn rồng cho hiệu ứng vĩnh viễn.

## Phát triển sức mạnh

- Kinh nghiệm từ lính, quái rừng, hạ gục và trợ công giúp lên cấp. Cấp tối đa thông thường là 18, nhưng đường trên có thể lên 20 sau khi hoàn thành role quest (từ mùa 2026, người dùng cung cấp; chưa tự đối chiếu patch notes). Lên cấp tăng chỉ số và kỹ năng; kỹ năng R mở ở cấp 6/11/16. Schema HUD không được cố định cấp tối đa 18.
- Vàng đến từ lính, quái, trụ, mục tiêu và hạ gục/trợ công. Vàng dùng để mua trang bị ở cửa hàng.
- Số ô trang bị không cố định 6: trang bị chính thường 6 ô, chưa tính ô trinket/mắt. Từ mùa 2026, đường dưới có thêm ô trang bị thứ bảy (người dùng cung cấp; chưa tự đối chiếu patch notes) — schema phải là mảng động, không hardcode 6.
- Runes: ngọc chính (keystone) + nhánh phụ + các ngọc nhỏ; ngọc trưởng thành theo cấp.
- Phép bổ trợ: mang tối đa 2 phép (Flash, Ignite, Teleport, Smite, Heal, Barrier, Exhaust, Ghost, Cleanse...), mỗi phép có hồi chiêu.

## Kỹ năng và chiến đấu

- Tướng có bộ kỹ năng riêng: nội tại + 4 kỹ năng chính (Q/W/E/R) và 2 phép bổ trợ.
- 5 vai trò: Top, Jungle, Mid, Bottom, Support. Tướng có thể đi nhiều đường.
- Cơ chế điều khiển (CC): làm chậm, choáng, đẩy lùi, hất tung, câm lặng... kháng/giảm tùy hiệu ứng.
- Kinh tế cá nhân thường dùng để so sánh sức mạnh: CS (lính hạ), KDA, vàng cá nhân, chênh vàng từng đường.

## Chế độ và queue

- Classic trên Summoner's Rift: Blind pick, Draft pick, Ranked, Swiftplay, Custom.
- ARAM trên Howling Abyss (đấu một đường, chọn tướng ngẫu nhiên).
- Clash (tournament draft) và các mode xoay vòng theo sự kiện (URF, Ultimate Spellbook, Arena...).
- Đấu giải chuyên nghiệp dùng tournament draft (ban/pick) trên Summoner's Rift; nhiều giải dùng Fearless Draft (tướng đã chọn trong series bị khoá ở các ván sau).

## Ban/pick (phải cấu hình theo giải)

- Số ban mỗi đội, thứ tự ban/pick, thời gian mỗi lượt và luật Fearless/Global Ban-Pick khác nhau giữa các giải/mùa. Không hardcode trong engine.
- Engine dùng chung cần nhận cấu hình: `banCountPerSide`, `banOrder`, `pickOrder`, `fearless`, `globalBan`, `turnMs`, `sideSwapRule`, `undoEnabled`, `swapEnabled`. Xem `ban-pick-engine.md`.
- LoL thường dùng tournament draft; nhiều giải áp dụng Fearless (tướng đã chọn trong series không được chọn lại). Danh sách tướng cấm theo từng ván có thể cộng dồn từ ván trước.

## Dữ liệu cho HUD

- Live Client Data API cục bộ tại `https://127.0.0.1:2999/liveclientdata/allgamedata` — chỉ dùng khi đang trong trận; mở client mà không vào trận thì không có dữ liệu.
- Trả về: `gameData.gameTime`, `events.Events` (BaronKill, DragonKill, TurretKilled...), `allPlayers[]` với `championName`, `scores.{kills,deaths,assists,creepScore,wardScore}`, `items[].itemID`, `level`, `respawnTimer`, `isDead`, `summonerSpells`, `runes`, `team`.
- Không trả cho spectator: currentHealth/maxHealth/resourceValue/resourceMax và currentGold từng người — cần OCR thanh máu/mana/nộ, vàng và minimap nếu muốn HUD giống broadcast.
- HUD thường cần: kills/gold 2 đội, trụ, rồng + linh hồn, Sâu hư không, Baron/Elder (powerplay), đồng hồ trận, bảng 10 người (KDA/CS/đồ/mắt/ngọc/phép), chênh vàng từng đường.

## Nguồn

- https://www.leagueoflegends.com/en-us/how-to-play/
- https://wiki.leagueoflegends.com/en-us/Summoner%27s_Rift
- https://developer.riotgames.com/docs/lol#game-client-api （Live Client Data API）
