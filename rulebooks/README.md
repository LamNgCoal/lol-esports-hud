# Rulebook pack — LoL, TFT, VALORANT, Liên Quân Mobile

Gói tham khảo cơ chế và luật chơi cho 4 game, gom ngày 2026-12-28.

Mục đích: nắm luật/cơ chế để thiết kế HUD, đọc dữ liệu, đối chiếu số liệu. Đây là bản tóm tắt tự viết, không sao chép nguyên văn tài liệu của Riot/Garena. Mỗi file có link nguồn chính thức ở cuối.

## Các file

| Game | File | Ghi chú |
|---|---|---|
| League of Legends | [01-league-of-legends.md](01-league-of-legends.md) | 5v5 Summoner's Rift, mục tiêu, kinh tế, chế độ |
| Teamfight Tactics | [02-teamfight-tactics.md](02-teamfight-tactics.md) | Auto battler 8 người, shop/kinh tế/trang bị/augment, Set 19 |
| VALORANT | [03-valorant.md](03-valorant.md) | 5v5 tactical FPS, Spike, kinh tế, agent, chế độ |
| Liên Quân Mobile | [04-lien-quan-mobile.md](04-lien-quan-mobile.md) | 5v5 MOBA mobile, chế độ, trang bị, ngọc, phù hiệu |
| So sánh cơ chế | [mechanics-compare.md](mechanics-compare.md) | Bảng so sánh nhanh và ghi chú cho HUD |
| Ban/Pick engine | [ban-pick-engine.md](ban-pick-engine.md) | Config theo giải: số ban, order, Fearless/Global Ban-Pick, undo/swap |
| OCR/CV | [ocr-regions.md](ocr-regions.md) | ROI đã đo/ước lượng cho từng game, hướng xử lý, rủi ro patch |
| Nghiên cứu 4 game | [research-4games.md](research-4games.md) | API, repo GitHub, OCR, kiến trúc adapter + schema, khuyến nghị Python service |
| Nguồn | [sources.md](sources.md) | Link trực tiếp, ngày lấy, mức kiểm chứng |

## Lưu ý phạm vi

- Luật chơi thay đổi theo patch/mùa. Số liệu cụ thể (thời gian spawn, giá trị kinh tế, tên mục tiêu) phải đối chiếu lại patch hiện tại trước khi đưa vào sản phẩm.
- Riot không phát hành một "rulebook" PDF duy nhất cho toàn bộ các game. Bộ này dùng trang giới thiệu chính thức, trang hỗ trợ, wiki chính thức (LoL), trang chủ Garena Việt Nam (Liên Quân). Rulebook giải đấu riêng (LCS/LEC/VCT/TFT Esports) phát hành theo mùa, không có link tải cố định ổn định trong lần kiểm tra này.
- 3 game còn lại (TFT, VALORANT, Liên Quân) chưa có Live Client Data API công khai như LoL PC, nên HUD phải dựa vào nguồn quay/OCR hoặc dữ liệu giải đấu do ban tổ chức cung cấp.
- Mức kiểm chứng: các số liệu chưa tự đối chiếu patch được ghi rõ "chưa xác minh"/"người dùng cung cấp"; ROI "đã đo" hoặc "ước lượng" ghi trong `ocr-regions.md`.
