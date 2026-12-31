# ocr-service

Worker OCR end-to-end dùng **PP-OCRv5** (ONNX Runtime) cho HUD.

Thay vì tách từng glyph như `gold-reader.js` / `ocr_glyph_cnn.onnx`, worker chạy
nhận dạng theo dòng/ROI bằng PP-OCRv5 detection + recognition (SVTR/CRNN + CTC).
Vì vậy `17:30`, `88.1k`, `614(12464)` không bị tách ký tự sai.

## Model

- Detection: `models/ch_PP-OCRv5_det_mobile.onnx`
- Recognition: `models/latin_PP-OCRv5_rec_mobile.onnx`
- Engine: `onnxruntime`
- Runtime wrapper: `rapidocr==3.10.1`

Recognition dùng model **latin PP-OCRv5 mobile**. Model này đọc tốt số, dấu câu,
KDA, CS, gold; tên tiếng Việt có thể còn sai một số dấu (ví dụ `Diệm` → `Dim`).
Muốn tên tiếng Việt chính xác 100% cần thêm rec model `vi`/fine-tune charset.

Có thể dùng `PP-OCRv4` bằng cách đổi `Det/Rec.ocr_version` trong `worker.py`;
mặc định đang dùng v5.

## Cài đặt

```powershell
python -m pip install -r ocr-service/requirements.txt
```

Model ONNX đã nằm sẵn trong `ocr-service/models/`. Nếu thiếu, RapidOCR sẽ tự tải
từ ModelScope về thư mục `ocr-service/models/`.

## rois.json

`rois.json` định nghĩa tọa độ theo frame chuẩn `1920x1080` cho 4 game:

- `lol`: mặc định chỉ quét **5 ROI nhẹ trên thanh đỉnh** (`goldBlue`, `goldRed`, `gameClock`, `blueKills`, `redKills`, toàn bộ `det: false`) để bạn giữ bảng dưới ở **tab Trang Bị** còn vàng từng người/lane diff do `hud/lol/server.cjs` tính theo công thức 3 tầng Season 2026 + neo theo Top Gold. Khi cần quét thêm 20 ô bảng dưới + 2 cột tên (`optional: true`), thêm cờ `--full-table`.
- `aov`: clock, kills, gold, tower (theo `DEFAULT_OCR_CONFIG` của AOV)
- `valorant`: vùng timer/score/name tạm thời — cần calibrate với frame thật
- `tft`: vùng stage/timer/name tạm thời — cần calibrate với frame thật

Tọa độ LoL tái sử dụng đúng các ROI đã bind trong `hud/lol/public/ocr.js`.

## Chạy

```powershell
# Test 1 ảnh, in payload
python ocr-service/worker.py --game lol --image backup/game-window.png --dry-run

# Video, 2 lần/giây, POST vào HUD gateway
python ocr-service/worker.py --game lol --video .\match.mp4 --fps 2

# Chia sẻ màn hình Windows
python ocr-service/worker.py --game lol --source screen --fps 2
```

Mặc định POST tới:

```text
http://127.0.0.1:3088/lol/api/ocr
http://127.0.0.1:3088/aov/api/ocr
```

Có thể override bằng `--api http://127.0.0.1:3088/lol/api/ocr`.

## Payload LoL

```json
{
  "source": "ocr-service",
  "goldBlue": 89400,
  "goldRed": 88100,
  "blueKills": 58,
  "redKills": 59,
  "gameClock": "18:19",
  "playerGoldBlue": [17780, 17204, 19877, 16574, 17937],
  "playerGoldRed": [18065, 17867, 17541, 17057, 17566],
  "csBlue": [48, 26, 28, 50, 40],
  "csRed": [45, 30, 63, 24, 30],
  "namesBlue": "...",
  "namesRed": "..."
}
```

`playerGold*` chỉ lấy phần **trong ngoặc** của chuỗi `614(12464)`.

## AOV payload

```json
{
  "source": "ocr-service",
  "values": {
    "clock": "10:52",
    "kills_blue": 3,
    "kills_red": 5,
    "gold_blue": 8900,
    "gold_red": 6900,
    "tower_blue": 1,
    "tower_red": 5
  }
}
```

## Benchmark LoL

Trên frame `backup/game-window.png` (1920x1080):

```text
goldBlue=89400  goldRed=88100  clock=18:19  kills=58/59
playerGoldBlue=[17780,17204,19877,16574,17937]
playerGoldRed =[18065,17867,17541,17057,17566]
csBlue=[48,26,28,50,40]  csRed=[45,30,63,24,30]
```

## Ghi chú

- Worker **không gửi** `bars`; HP/mana/ultimate/spell vẫn lấy từ vision reader trong browser. Server giữ nguyên bars cũ khi payload thiếu field này. Chạy worker riêng mà không mở trang OCR vision thì HP/mana sẽ không có dữ liệu.
- Tên tiếng Việt cần model `vi`/latin tốt hơn để đạt dấu chính xác; hiện worker
  vẫn trả `namesBlue`/`namesRed` nhưng server LoL chưa ingest field này.
- Valorant/TFT chưa có endpoint HUD tương ứng; worker in payload generic.
