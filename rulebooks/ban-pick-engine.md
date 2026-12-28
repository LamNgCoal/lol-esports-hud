# Ban/Pick engine dùng chung cho LMHT và Liên Quân Mobile

Mục tiêu: một turn machine duy nhất, cấu hình theo giải; không hardcode số ban, thứ tự lượt hay luật Fearless/Global Ban-Pick.

## 1. Cấu hình theo giải

```json
{
  "gameId": "lol",
  "preset": "lol-tournament",
  "series": { "bestOf": 5, "gameNo": 1 },
  "rules": {
    "banCountPerSide": 4,
    "banOrder": ["B1", "R1", "B2", "R2", "B3", "R3", "B4", "R4"],
    "pickOrder": ["B1", "R1", "R1", "B2", "B2", "R2", "R2", "B3", "B3", "R3"],
    "fearless": true,
    "globalBan": true,
    "lockBansAcrossSeries": true,
    "lockPicksAcrossSeries": true,
    "turnMs": { "ban": 30, "pick": 30, "final": 60 },
    "onExpire": "keep",
    "undoWindowMs": 3000,
    "swapAllowed": true,
    "swapRule": "same-role"
  },
  "slots": []
}
```

- `preset` chỉ là dữ liệu mẫu; mỗi giải nạp bộ `rules` riêng.
- Với Liên Quân, preset theo yêu cầu dự án: `banCountPerSide: 4`, `globalBan: true`, `bestOf: 7`.
- LoL: lấy đúng số ban/order theo điều lệ giải đang chạy; không giả định 3 ban hay 5 ban.
- VALORANT/TFT có thể dùng cùng engine cho map veto/draft nếu cần, chỉ thay `entityType: 'champion' | 'map' | 'mode'`.

## 2. Dữ liệu trạng thái

```json
{
  "phase": "BAN_2",
  "activeSlot": { "type": "ban", "side": "red", "index": 2 },
  "turn": { "startedAt": 0, "deadline": 0, "remainingMs": 0 },
  "bans": { "blue": ["Ahri", null, null, null], "red": [null, null, null, null] },
  "picks": { "blue": [{ "champion": null, "role": null, "state": "pending" }], "red": [] },
  "seriesLocked": { "blue": [], "red": [] },
  "history": [],
  "seq": 42
}
```

- Mỗi slot có state `pending | hover | locked`; hover chỉ để hiển thị, lock mới ghi vào `bans`/`picks`.
- `seriesLocked` chứa các tướng bị khoá do Fearless/Global Ban-Pick từ các ván trước.
- Timer tính bằng deadline tuyệt đối trên server, client chỉ vẽ `max(0, deadline - now)`; SSE gửi lại khi có thay đổi hoặc khi hết giờ.

## 3. Luật Global Ban-Pick / Fearless

- Khi kết thúc ván, lưu vào series: tướng đã pick (và nếu bật, tướng đã ban) theo đội.
- Sang ván sau: `seriesLocked[side]` = union các tướng bị khoá của đội đó (hoặc toàn bộ tướng đã xuất hiện nếu điều lệ quy định global).
- Luật phải cấu hình được:
  - `fearless`: bật/tắt.
  - `lockBansAcrossSeries` / `lockPicksAcrossSeries`: ban có bị khoá lại hay không.
  - `globalBanScope`: `team` (chỉ đội đã dùng) hay `all` (cả hai đội).
  - `resetOnSeriesEnd`: xoá khi sang series mới.
- Thao tác ban/pick phải chặn tướng trong `seriesLocked` và xoá lựa chọn nếu đang là slot của ván trước.

## 4. Undo và swap

- `undo`: dùng `history` snapshot trước mỗi lệnh; chỉ cho phép trong `undoWindowMs` hoặc đến khi slot bị lock; cấu hình tắt được.
- `swap`: đổi thứ tự hai lượt pick trong cùng đội (ví dụ R1/R2), áp dụng sau khi cả hai lượt đã lock; kiểm tra `swapRule` (theo role).
- Mọi lệnh gửi qua một endpoint `POST /api/draft/cmd` với `cmd: start|next|ban|pick|hover|undo|swap|reset|stop`, idempotent theo `seq`.

## 5. Preset mẫu

| Preset | Game | Ghi chú |
|---|---|---|
| `lol-standard` | LoL | `fearless: false`, order lấy từ điều lệ giải; điền sau khi chốt giải |
| `lol-fearless` | LoL | `fearless: true`, khoá pick các ván trước |
| `aov-global-bo7` | Liên Quân | `banCountPerSide: 4`, `globalBan: true`, `bestOf: 7` theo yêu cầu dự án |

## 6. Nguồn dữ liệu

- LoL: LCU/LCU events (không chính thức, xem `research-4games.md`) hoặc nhập tay từ control room; Live Client Data API không phục vụ ban/pick.
- Liên Quân: không có API ban/pick công khai; nhập tay/observer là nguồn chính. Engine không phụ thuộc nguồn.
- Adapter chỉ chuyển sự kiện vào engine; UI overlay đọc state đã chuẩn hoá qua SSE.
