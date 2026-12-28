# HUD LMHT Live

Thư mục riêng cho HUD in-game, không sửa `web-kit/`. Dùng lại tài nguyên có sẵn trong dự án:
- `../game-data/` (tướng, phép, trang bị, logo đội, video mẫu)
- `public/obj-icons/` (icon Rồng, Linh hồn rồng, Baron, Elder, Trụ, Sâu hư không — copy từ OpenForestUI)
- `../web-kit/public/vision-bundle.js` (reader OCR HSV HP/Mana/Ult/Gold)
- `../web-kit/fixtures/liveclient-demo.json` (demo khi chưa mở game)

## Chạy nhanh

```powershell
cd hud-live
node server.cjs
```
Hoặc double-click `hud-live\start.cmd`.

- **HUD (OBS/vMix trong suốt):** `http://127.0.0.1:7880/`
- **HUD xem thử nền tối + trạng thái:** `http://127.0.0.1:7880/?bg=arena&debug=1`
- **Control Room:** `http://127.0.0.1:7880/control`
- **OCR Video / Màn hình:** `http://127.0.0.1:7880/ocr`
- **API:** `/api/state`, `/api/events` (SSE), `/api/ocr`, `/api/objectives`, `/api/lane-quests`, `/api/config`, `/api/demo`

## Luồng dữ liệu thật
1. Server tự poll Live Client API (`https://127.0.0.1:2999/liveclientdata/allgamedata`) mỗi 1 giây.
   - Đủ 4 rồng nguyên tố → tự bật **Linh hồn rồng**.
   - `BaronKill` / `ElderKill` → tự bật **Powerplay** đếm ngược.
   - Khi chưa mở game → fallback về demo fixture (tắt được trong Control Room).
2. Trang `/ocr` đọc frame 1920×1080 từ **video mẫu**, **video khác**, hoặc **chia sẻ màn hình** rồi gửi `POST /api/ocr` mỗi 250ms (TTL 2 giây): thanh HP/Mana/Ult của 10 người, ảnh minimap, tổng kills 2 đội, đồng hồ trận và vàng (nếu đọc được).
3. **Nhiệm vụ đường (5 vòng tròn role)** bấm được trực tiếp trên HUD hoặc ở Control Room.

## Nguồn từng loại dữ liệu (đã kiểm tra field Live API)

| Dữ liệu trên HUD | Nguồn | Ghi chú |
|---|---|---|
| KDA từng người (kills/deaths/assists) | **Live API** `allPlayers[].scores.{kills,deaths,assists}` | Có trả cho cả 10 người, kể cả spectator. Không có trường KDA gộp |
| CS, điểm tầm nhìn | Live API `scores.creepScore`, `scores.wardScore` | Có trả |
| Đồ tướng (6 ô + trinket) | Live API `items[].itemID` (+ `slot`, `count`) → map `/game-data/icons/items/<id>.png` | API chỉ trả itemID, **không trả URL ảnh** |
| Ảnh tướng | Live API `championName` → tra `game-data/champions.json` → icon | API không trả ảnh, chỉ tên tướng |
| Tên người chơi | Live API `riotIdGameName` / `summonerName` | Có trả |
| Phép bổ trợ | Live API `summonerSpells.summonerSpellOne/Two` | Có trả (displayName/rawDisplayName) |
| Cấp, hồi sinh, đang chết | Live API `level`, `respawnTimer`, `isDead` | Có trả |
| Ngọc bổ trợ | Live API `runes.keystone` / `secondaryRuneTree` → icon Data Dragon | Có trả id và tên; icon tra từ CDN |
| HP / Mana / Ult | **OCR** `/ocr` (bar reader) — `bars` | Live API spectator **không có** `currentHealth/maxHealth/resourceValue/resourceMax` cho allPlayers |
| Tổng kills 2 đội + game clock | **OCR** (vừa link) — `blueKills/redKills/gameClock`; fallback Live API `gameData.gameTime` + cộng kills | OCR ưu tiên khi feed tươi ≤2 s |
| Gold 2 đội | OCR `goldBlue/goldRed` nếu có; fallback Live API tổng `currentGold` (nếu có) + giá item | Trên API thật, allPlayers không có currentGold → cần OCR gold |
| Gold từng người | Live API `currentGold` (nếu có) + tổng giá item | |
| Minimap | **OCR** crop vùng 1650,808 (260×260) từ frame game | Không vẽ lại, dùng minimap ingame |

### Live API trả/không trả gì (thực tế)
- **Có**: `allPlayers[]` gồm `championName`, `rawChampionName`, `isBot`, `isDead`, `items[]` (itemID/slot/count/displayName), `level`, `position`, `respawnTimer`, `riotId/riotIdGameName`, `runes`, `scores{kills,deaths,assists,creepScore,wardScore}`, `summonerSpells`, `team`; `gameData.gameTime`; `events.Events`.
- **Không có cho spectator**: HP/mana hiện tại (`currentHealth`…), gold tức thời từng người, URL ảnh tướng/icon item. Vì vậy HP/Mana, gold, minimap, kills/clock OCR mới cần OCR.
