# VALORANT — rulebook cơ chế

Nguồn chính: trang hỗ trợ Riot "*Welcome to VALORANT*", trang Agent và trang chính thức VALORANT. Ngày lấy: 2026-12-28. Danh sách agent hiện tại trên trang chủ có hơn 30 agent.

## Thể thức

- Bắn súng chiến thuật góc nhìn thứ nhất 5v5. Một trận gồm hai nửa: đội tấn công (đặt Spike) và đội phòng thủ.
- Mục tiêu vòng: phe tấn công thắng nếu Spike phát nổ hoặc tiêu diệt hết đối phương; phe phòng thủ thắng nếu gỡ Spike hoặc tiêu diệt hết đối phương.
- Mỗi người có một mạng trong mỗi vòng. Đội nào đạt 13 vòng thắng trước thì thắng trận; đổi phe sau 12 vòng.
- Hòa 12-12 sẽ chơi hiệp phụ (overtime), đội thắng cách biệt 2 vòng.

## Cấu trúc vòng

- Buy phase: khoảng 30 giây trước mỗi vòng để mua vũ khí, giáp, năng lực.
- Thời gian vòng khoảng 100 giây. Spike sau khi đặt có bộ đếm khoảng 45 giây; gỡ Spike mất 7 giây (gỡ nửa được 3,5 giây).
- Cây vòng đấu trên HUD: điểm 2 đội, đồng hồ vòng, trạng thái Spike (đã đặt/chưa đặt/đang gỡ), thông tin kinh tế từng người.

## Kinh tế và trang bị

- Người chơi nhận credit (tiền) từ thắng/thua vòng, hạ gục, trợ công, đặt/gỡ Spike; tiết kiệm để mua súng.
- Ví có giới hạn (thường 9.000 credit); tiền chuyển qua các vòng.
- Vũ khí: súng lục, SMG, shotgun, súng trường, súng bắn tỉa, súng máy hạng nhẹ; giáp nhẹ/nặng cho giáp và hồi giáp.
- Sát thương theo vị trí trúng (đầu/thân/chân) và khoảng cách; vũ khí có độ giảm sát thương theo tầm.

## Agent và năng lực

- 4 vai trò agent: Duelist, Initiator, Controller, Sentinel.
- Mỗi agent có một bộ năng lực riêng, gồm năng lực cơ bản (mua bằng credit), năng lực chữ ký (hồi theo thời gian/điểm) và năng lực tối thượng (nạp điểm qua hạ gục/trang bị/mục tiêu/Spike/defuse).
- Năng lực là nguồn thông tin và thay đổi địa hình (khói, tường, mồi, trinh sát, dịch chuyển...). HUD giải đấu thường hiện trạng thái năng lực tối thượng và số lần dùng.

## Chế độ

- Unrated, Competitive, Premier (hệ thống giải theo đội), Swiftplay, Spike Rush, Deathmatch, Team Deathmatch, Escalation, Custom.
- Competitive có hệ thống hạng Iron → Radiant và điểm RR. Premier có hệ thống riêng cho đội: trận hàng tuần, playoff.
- Đấu giải chuyên nghiệp (VCT) dùng luật riêng do Riot/ban tổ chức công bố theo mùa: agent pool, map pool, draft, thời gian; không có trong bộ này.

## Dữ liệu cho HUD

- Không có Live Client Data API cục bộ như LoL PC. HUD cần dữ liệu từ observer/broadcast (giải đấu) hoặc OCR màn hình.
- Chỉ số cần hiển thị: điểm vòng (thường gọi "rounds"), đồng hồ, trạng thái Spike, kinh tế/credits từng người, vũ khí/giáp, K/D/A từng vòng, agent, trạng thái năng lực tối thượng, đội tấn công/phòng thủ.
- Vì vòng đấu ngắn và thay đổi nhanh, HUD cần bảng 10 người và timeline vòng; API Riot công khai chỉ cho dữ liệu sau trận (trừ khi có nguồn giải đấu).

## Nguồn

- https://support.riotgames.com/en-us/valorant/gameplay/welcome-to-valorant
- https://playvalorant.com/en-us/agents/
- https://playvalorant.com/en-us/
