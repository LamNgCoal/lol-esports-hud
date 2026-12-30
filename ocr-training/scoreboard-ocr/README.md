# Scoreboard OCR prototype (bảng U)

Prototype đọc bảng điểm U (5 hàng mỗi bên) để lấy:

- `goldBlue[5]`, `goldRed[5]` — vàng từ cột `1400(1400)`
- `csBlue[5]`, `csRed[5]` — chỉ số lính

Sau đó POST lên HUD:

```text
POST /lol/api/scoreboard
{ "source": "scoreboard-ocr", "goldBlue": [...], "goldRed": [...], "csBlue": [...], "csRed": [...] }
```

HUD dùng dữ liệu này cho:

- tổng vàng 2 bên
- lane gold diff ở giữa
- CS từng người

trong TTL 10 giây (sau đó fallback về Live API / item value).

## Chạy thử

Yêu cầu: Python + OpenCV + onnxruntime + `rapidocr_onnxruntime`.

```powershell
$env:PYTHONPATH="...\backup\ocr-libs"   # nếu chưa cài global
python ocr-training\scoreboard-ocr\parse_scoreboard.py --image scoreboard.png
python ocr-training\scoreboard-ocr\parse_scoreboard.py --image scoreboard.png --post http://127.0.0.1:3088/lol/api/scoreboard
```

## Trạng thái

- Đang parse **crop bảng U** (layout 5 hàng mỗi bên), chưa tự tìm bảng U trong full-frame 1920×1080.
- Vàng: RapidOCR đọc chuỗi `1400(1400)`.
- CS: GlyphNet local (`ocr_glyph_cnn.onnx`) đọc số đơn lẻ như `0`, vì detector tổng quát bỏ sót.
- Icon tướng chưa dùng để map hàng; hiện dựa vào thứ tự 5 hàng mỗi bên.
- Cần thêm ảnh full-frame lúc bấm U để làm detector ROI và tự capture từ OCR page.
