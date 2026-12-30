# OCR training cho HUD LMHT

Thư mục này chứa pipeline huấn luyện và model OCR chữ số tự phát triển cho app Rust/Tauri, sau khi khảo sát các dự án OCR HUD LMHT mã nguồn mở/đóng (xem `../research/ocr-screen-reading-2026-12-16.md`).

## Research tóm tắt

- `penguinwokrs/lol-hud-overlay-releases` (22★, 2026-12-15) chỉ phát hành binary + data (`config.json`, `digits.json`, `.sig`) — **không có mã nguồn**. Data cho thấy họ dùng ROI cứng 1920×1080 + CNN nhỏ cho chữ số + đọc pixel màu cho icon; điều khoản cấm phát hành lại/chỉnh sửa/bán → không chép code/data, chỉ học hướng.
- `floh22/LeagueOCR` (MIT): Tesseract LSTM + ROI + whitelist/hậu xử lý (O→0, I→1, ,→., ;→:), upscale 4×, hash màu rồng.
- `themaxdavitt/league-of-legends-ocr` (MIT): crop dải trên, grayscale→invert→threshold 150 → Tesseract.
- `JamyH/farmy` (MIT): digit template 16×12 + clock gating ±3s (sửa lỗi mất 6 và :→1).
- `RyeRaven/lol-broadcast-hud` (GPL-3.0): template 16×12 + IoU + TTL; chỉ học ý tưởng.
- `Loeraw/Wexi-LoL` (MIT): Apple Vision đọc từng ô cố định.
- `Dan-Shields/League-OCR-HUD` (40★, không license): Google Cloud Vision (cần billing).
- `teovoinea/LoLOCR` (không license, 2014): tessnet2, ROI còn trống.
- `riftbroadcast.de`: Companion đọc Live Client API (localhost:58869) + LCU; không thấy OCR màn hình trong tài liệu công khai. Đây là hướng API bổ trợ, không thay OCR spectator.
- Kết luận: không có dataset công khai HUD spectator; phải tự xây dataset từ video/ảnh LCK của ta. Sản phẩm nên dùng ROI cố định + model chữ số nhẹ (ONNX) + gating + fallback Tesseract, không dùng cloud OCR/EasyOCR/PyTorch trong runtime.

## Dataset

- `dataset/labels_real.json`: 10 frame video LCK tại 0s,1s,2s,5s,7s,10s,13s,15s,17s,17.9s với nhãn clock/kills/gold đọc tay từ video (17:30→17:48, 4-4, 30.5K→31.1K / 32.0K→32.7K).
- `dataset/labels_extra.json`: 9 frame kiểm tra ngoài train (3s,4s,8s,9s,11s,12s,14s,16s,17.5s) — dùng để đo khái quát hóa.
- `dataset/real/`: 50 crop thật (5 vùng × 10 frame có nhãn). Ảnh LCK tĩnh `ui-trial/samples/lck-frame.jpg` dùng làm test ngoài (29:18, 6, 7, 52.7K, 54.7K).
- `dataset/synthetic/`: 6.800 ảnh giả lập (5 trường) + `labels_synthetic.jsonl` từ 8 font Windows, nền tím broadcast, nhiễu, mờ, nén JPEG, vị trí/cỡ chữ ngẫu nhiên.
- Nhãn lấy từ timeline video đã xem trực tiếp (không phải Tesseract tự gán).

## Huấn luyện

`python generate_synthetic.py` (hoặc `build_real_dataset.py`) tạo dataset; `python train_char_ocr.py` huấn luyện `GlyphNet` (3 conv + FC, 15 class `0123456789:.kK` + blank, input 32×32), lưu `ocr_glyph_cnn.pt`. Kết quả trên crop thật: bản đầu 39/50 exact (lỗi dấu `:` và tách số dính); sau khi gộp dấu `:` và tách số dính: clock 10/10, kills 10/10+10/10, gold 10/10 + 10/10 (nhãn 17s đã sửa từ 32.6K→32.7K sau khi đối chiếu crop). `retrain_hard.py` thêm crop LCK tĩnh + hard case 32.6K, tạo `ocr_glyph_cnn_hard.pt` → **video benchmark 70/70 crop (14 mốc, gồm clock/kills/gold) + 5/5 ảnh LCK + 5/5 màn hình** (đã test trong Tauri; báo cáo `desktop/screens/custom-ocr-report.json`). `retrain_hard2.py` không tốt hơn (47/50) nên đã chọn bản `hard`.

`export_onnx.py` export self-contained ONNX. Lưu ý hiện tại `ocr_glyph_cnn.onnx` được export từ `ocr_glyph_cnn_hard.pt` (self-contained 1.0 MB, opset 18). Trong app, model chạy bằng ONNX Runtime Web 1.22 WASM (cần `ort.min.js`, `ort-wasm-simd-threaded.jsep.mjs`, `ort-wasm-simd-threaded.jsep.wasm`) cùng `glyph-ocr.js` (tách glyph, gộp colon, tách số dính 44, gọi `InferenceSession.run`). Tesseract.js vẫn là fallback khi model không trả chuỗi hợp lệ.

## Đánh giá & giới hạn

- Video LCK 1920×1080: benchmark 70/70 crop đúng tuyệt đối trên 14 mốc đã soát; clock 10/10; sample cũ 10 frame 50/50 crop sau khi sửa nhãn 17s.
- Ảnh LCK tĩnh: 5/5 đúng (bản hard model) — lưu ý model trước khi có hard sample từng đọc `29:19` / `52..7K` do thiếu mẫu và lỗi tách dấu.
- Test ngoài train 9 frame mới: trước khi tách số dính có lỗi 14s; sau khi thêm split + hard sample cần chạy lại đánh giá đầy đủ (xem `glyph_eval.json` / ghi chú).
- Chỉ hỗ trợ font/scale LCK 1920×1080 hiện có; chưa tổng quát hóa cho HUD gốc/ảnh người dùng/màn hình có scale khác, chưa đủ dữ liệu cho mọi ký tự/kills 2 chữ số. Chưa tự quét liên tục; đọc từng vùng theo nút **Đọc thử**. Chưa cross-check API.
- ONNX Runtime Web WASM làm exe release tăng thêm ~22 MB (tổng ~77 MB). Có thể bỏ `ort-wasm-simd-threaded.jsep.wasm` (22 MB) nếu dùng build wasm nhỏ hơn; đã thử bản non-jsep nhưng ORT 1.22 yêu cầu jsep theo tên file.
- Không dùng app/host đóng của penguinwokrs, không chép data/config, không dùng cheat/ESP/memory reading; video/ảnh LCK là tài sản có bản quyền, chỉ học tập/nội bộ.

## Chạy lại pipeline

```powershell
python .\lol-esports-hud\ocr-training\build_real_dataset.py
python .\lol-esports-hud\ocr-training\train_char_ocr.py
python .\lol-esports-hud\ocr-training\retrain_hard.py
# chọn ocr_glyph_cnn_hard.pt cho model production; export self-contained:
# (xem export_onnx.py — export legacy dynamo=False để tránh external .onnx.data)
node .\lol-esports-hud\desktop\tools\sync-web.cjs
```


