# So sánh cơ chế 4 game và ghi chú cho HUD

## Bảng nhanh

| | League of Legends | Teamfight Tactics | VALORANT | Liên Quân Mobile |
|---|---|---|---|---|
| Thể loại | MOBA 5v5 | Auto battler 8 người | Tactical FPS 5v5 | MOBA 5v5 mobile |
| Mục tiêu | Phá Nexus | Sống sót cuối cùng (100 máu) | Đạt 13 vòng thắng | Phá nhà chính |
| Cấu trúc trận | Một trận liên tục, 1 bản đồ | Nhiều vòng theo stage | Nhiều vòng, đổi phe sau vòng 12 | Một trận liên tục, 1 bản đồ |
| Thời gian | 20-45 phút | 20-40 phút | 25-40 phút (theo vòng) | 10-20 phút |
| Kinh tế | Vàng mua trang bị | Vàng shop, lãi, streak | Credit mua súng/giáp/năng lực | Vàng mua trang bị |
| Nguồn sức mạnh | Cấp 18 (đường trên có thể 20 sau role quest) + trang bị (đường dưới có ô thứ 7 từ 2026) + ngọc | Sao tướng + trang bị + augment + trait | Súng + agent abilities + kinh tế | Cấp 15 + trang bị + ngọc + phù hiệu |
| Mục tiêu lớn | Baron, Rồng, Linh hồn, Sứ giả, Sâu hư không | Carousel, quái, PvP | Spike, kinh tế, control map | Rồng Ánh Sáng / Rồng Hắc Ám (Kraydus), Tà Thần Caesar |
| Chế độ chính | Classic, ARAM, Clash, Ranked | Ranked, Double Up, Hyper Roll | Unrated, Competitive, Premier, Spike Rush... | 5v5, 3v3, 1v1, ARAM, Cúp Vinh Quang |
| API live cục bộ | Có (Live Client Data API) | Không | Không | Không |

## Ghi chú cho HUD/OCR

- LoL: API cục bộ cho tướng, KDA, CS, đồ, ngọc, phép, đấu trường, thời gian; máu/mana/vàng tức thời và minimap phải OCR. HUD hiện tại của `hud-live/` bám theo mô hình này.
- TFT: mỗi vòng là một trận nhỏ, HUD nên hiển thị bảng 8 người, máu, vàng, cấp, đội hình (tướng + sao + đồ), trait, augment. Không có API live; nguồn là spectator/OCR.
- VALORANT: nhịp theo vòng; HUD cần điểm vòng, đồng hồ, Spike, kinh tế từng người, K/D/A, agent, ult. Không có API live; nguồn từ broadcast.
- Liên Quân: giống MOBA nhưng nhịp nhanh, bản đồ và HUD khác LoL; cần đo lại toạ độ OCR cho từng bố cục phát sóng. Bảng ngọc/phù hiệu khác LoL nên data model HUD phải thêm trường riêng.

## Điểm khác biệt dễ nhầm khi làm HUD

1. **LoL**: có 1 HUD gốc ở đáy (bảng 10 người) + thanh tỉ số trên. TFT/VALORANT/LQMB mỗi game một bố cục khác hoàn toàn.
2. **Thời gian**: LoL/LQMB dùng đồng hồ trận tăng dần; VALORANT dùng đồng hồ vòng giảm dần; TFT dùng vòng/stage.
3. **Kinh tế**: LoL/LQMB hiển thị vàng; VALORANT hiển thị credit; TFT hiển thị vàng + lãi.
4. **Máu**: LoL/LQMB là thanh máu theo đơn vị (không hiện số tuyệt đối trên HUD broadcast); VALORANT không có thanh máu dạng thanh dài mà hiện giáp + máu số ở góc; TFT là 100 máu Tactician.
5. **Số liệu so sánh**: LoL/LQMB dùng KDA/CS/vàng; VALORANT dùng K/D/A và ADR (sau trận); TFT dùng thứ hạng và LP.
