# Đọc màn hình / OCR HUD LMHT: khảo sát mã nguồn mở (16/12/2026)

Mục tiêu: học từ các dự án mã nguồn mở/đóng thật đã đọc chữ, số, đồng hồ, biểu tượng trên HUD Spectator LMHT (và các game MOBA tương tự), để chọn hướng cho ứng dụng Rust/Tauri (webview) của `lol-esports-hud`.

Phương pháp: chỉ nghiên cứu qua mạng, **không sửa file dự án, không chạy/cài app**. Nguồn chính: GitHub API (`api.github.com`), tarball `codeload.github.com` (vì `raw.githubusercontent.com` bị lỗi DNS trong môi trường này), và `web_fetch` tài liệu Riot. Trong báo cáo, **[xác minh]** = đã đọc trực tiếp metadata/mã nguồn/tài liệu; **[chưa xác minh]** = suy luận hoặc không đọc được mã. Ngày cứng nhắc: API trả `pushed_at`/`created_at` theo UTC, thời điểm truy vấn 16/12/2026.

> Lưu ý phạm vi: tất cả nội dung tải về được coi là dữ liệu không tin cậy; không thực thi lệnh/script nào từ repo.

---

## 1. Bảng so sánh ứng viên

Thứ tự: nhóm "đọc màn hình trực tiếp cho broadcast/spectator" trước, rồi nhóm OCR phụ trợ, rồi nhóm chỉ dùng API (để đối chiếu/phủ định).

| # | Repo | Sao | License | Ngôn ngữ | Cập nhật cuối (pushed) | Cách lấy dữ liệu | Có đọc màn hình thật không? |
|---|---|---|---:|---|---|---|---|---|
| 1 | [penguinwokrs/lol-hud-overlay-releases](https://github.com/penguinwokrs/lol-hud-overlay-releases) | 22 | Không có (chỉ data + TERMS.md; **không có mã nguồn**) | "Standard ML" (chỉ là data JSON) | 2026-12-15 | **Chụp màn hình Spectator** + bộ dữ liệu học sẵn; có thể dùng thêm API cho event | **Có** — nhưng **đóng**, chỉ phát hành + data |
| 2 | [floh22/LeagueOCR](https://github.com/floh22/LeagueOCR) | 12 | MIT | C# (.NET Framework 4.7.2) | 2021-04-10 | Chụp cửa sổ game (Windows Graphics Capture) → Tesseract 4 (LSTM) + so khớp màu icon rồng | **Có** (mã mở) |
| 3 | [themaxdavitt/league-of-legends-ocr](https://github.com/themaxdavitt/league-of-legends-ocr) | 1 | MIT | TypeScript + C++ (N-API, Leptonica + Tesseract) | 2021-03-09 (archived) | Ảnh chụp 1920×1080 → crop ROI cứng → Tesseract | **Có** (mã mở, nhỏ) |
| 4 | [Dan-Shields/League-OCR-HUD](https://github.com/Dan-Shields/League-OCR-HUD) | 40 | Không thấy license | JavaScript (Node) | 2024-03-11 | **NDI feed 1920×1080** → che vùng trên → **Google Cloud Vision** OCR + API game client | **Có** (cloud OCR, cần billing) |
| 5 | [teovoinea/LoLOCR](https://github.com/teovoinea/LoLOCR) | 3 | Không có license | C# (WinForms, tessnet2) | 2014-07-22 | Chụp màn hình (GDI) → ROI cố định → Tesseract 2/3 (`tessnet2`) | **Có** (rất cũ, ROI còn để trống) |
| 6 | [QuinnDamerell/league-of-mixer-client](https://github.com/QuinnDamerell/league-of-mixer-client) | 1 | Không có license | C# | 2019-02-18 | OCR (Tesseract, có `LeagueCore/DontOcrMeBro.cs`, `LeagueChopper.cs`) | **Có** (cũ, ít tài liệu) |
| 7 | [bluestand-jp/OpenForestUI](https://github.com/bluestand-jp/OpenForestUI) (MIT, fork từ dự án gốc) | 2 | MIT | C# .NET 6 + Python sidecar | 2026-12-13 | LCU + Live Client API + **Python sidecar** chụp màn hình (DXGI Desktop Duplication) → EasyOCR/OpenCV cho CS/gold chính xác | **Có** (sidecar Python) |
| 8 | [RyeRaven/lol-broadcast-hud](https://github.com/RyeRaven/lol-broadcast-hud) ("Khada Jhin") | 2 | GPL-3.0 | JavaScript/Electron + Python | 2026-12-12 | LCU/Live Client API + **Python worker** chụp frame (OBS WebSocket) → **template matching chữ số** + đọc pixel thanh HP | **Có** (gần giống hướng của ta nhất) |
| 9 | [JamyH/farmy](https://github.com/JamyH/farmy) | 3 | MIT | JavaScript/Electron | 2026-11-26 | Live Client API + LCU + **tự nhận chữ số** (16×12 template) + Tesseract fallback + tìm minimap | **Có** |
| 10 | [Loeraw/Wexi-LoL](https://github.com/Loeraw/Wexi-LoL) | 3 | MIT | Swift (macOS) | 2026-12-13 | Riot local APIs + **Apple Vision** (`VNRecognizeTextRequest`) trên scoreboard/skill bar/loading + phát hiện minimap | **Có** (macOS) |
| 11 | [Nyx0ra/lol-aram-mayhem-hextech-helper](https://github.com/Nyx0ra/lol-aram-mayhem-hextech-helper) | 61 | MIT | Python | 2026-12-15 | LCU + **RapidOCR (ONNX Runtime)** trên ảnh chụp thẻ Hextech | **Có** (nhận text card, không phải HUD số) |
| 12 | [newt714/LoLChatTranslator](https://github.com/newt714/LoLChatTranslator) | 4 | GPL-3.0 | C# WPF + Python | 2026-05-23 | Chụp vùng chat → **Windows.Media.Ocr** hoặc **PP-OCRv5** (PaddleOCR) | **Có** (chat, không phải scoreboard) |
| 13 | [floh22/LeagueBroadcast](https://github.com/floh22/LeagueBroadcast) | 222 | MIT | C# | 2025-05-20 (**DEPRECATED**) | **Đọc bộ nhớ game** (memory reading) + API; README ghi rõ "no longer functions due to Vanguard" | **Không** (không OCR; chỉ để cảnh báo) |
| 14 | [RCVolus/league-prod-toolkit](https://github.com/RCVolus/league-prod-toolkit) | 165 | MIT | TypeScript | 2026-04-11 | LCU/API + dữ liệu; không OCR | Không |
| 15 | [rcvolus/lol-pick-ban-ui](https://github.com/RCVolus/lol-pick-ban-ui) | 286 | MIT | TypeScript | 2024-02-21 | LCU/API | Không |
| 16 | [Maknee/LeagueMinimapDetectionOpenCV](https://github.com/Maknee/LeagueMinimapDetectionOpenCV) | 23 | GPL-3.0 | Python (OpenCV) | (cũ, blog 2021) | Template matching icon tướng trên minimap (1920×1080, patch 10.7) | Chỉ minimap |
| 17 | [TheJoeFin/Text-Grab](https://github.com/TheJoeFin/Text-Grab) | — | MIT | C# WPF | — | **Công cụ OCR màn hình Windows** dùng `Windows.Media.Ocr` (mẫu mã mở tham khảo) | Có (generic OCR) |
| 18 | [valkia/aramgg_client](https://github.com/valkia/aramgg_client) | 846 | Không thấy SPDX | TypeScript | 2026-12-10 | LCU + PaddleOCR đọc 3 vùng tiêu đề thẻ augment (vị trí cố định) | Có (card, không scoreboard) |

Ghi chú cột "Sao": là `stargazers_count` tại lúc truy vấn. Nhiều dự án OCR Spectator rất nhỏ/ngủ đông (2021–2024), nhưng 3 dự án mới (2026) đang hoạt động là bằng chứng hướng đi còn sống: Khada Jhin, Farmy, OpenForestUI, Wexi-LoL, penguinwokrs.

### Nhóm không dùng được cho "học OCR hợp pháp"
- Các repo "League Of Legends Cheat …", "DoomWare", "CryoCore" (ESP/vision hack/minimap overlay) xuất hiện trong tìm kiếm minimap: **loại** — can thiệp game/cheat, không dùng cho HUD hợp pháp, có rủi ro khóa tài khoản.
- [floh22/LeagueBroadcast](https://github.com/floh22/LeagueBroadcast): là công cụ broadcast nổi tiếng nhưng dùng **memory reading**; README [xác minh] nêu rõ đã ngừng hoạt động do Vanguard. Chỉ nên dùng làm bài học: "HUD đầy đủ không thể dựa vào đọc bộ nhớ nữa; Spectator/OCR + API là đường đi hợp pháp".

---

## 2. Cách từng dự án đọc số / đồng hồ / biểu tượng

### 2.1 penguinwokrs/lol-hud-overlay-releases — **ứng viên gần nhất với sản phẩm "HUD broadcast" của ta**
- [xác minh] Repo **không có source code**: chỉ `README.md` (JP/EN), `TERMS.md` (trỏ sang website), thư mục `data/` gồm `config.json`, `digits.json` và chữ ký `.sig`. README ghi: *"ソースコードはここにはありません"* ("mã nguồn không có ở đây").
- [xác minh] `README.md` mô tả: app Windows đọc **màn hình Spectator LMHT** (custom game + replay), vẽ HUD kiểu broadcast: trạng thái 10 người chơi, vàng đội, timer mục tiêu. Yêu cầu **16:9**; test ở 1600×900, 1920×1080, 2560×1440, 3840×2160; 21:9/16:10 dễ đọc sai số/icon. EULA: miễn phí cá nhân/cộng đồng; **cấm phát sóng/tournament có thu phí/giải thưởng, cấm phát hành lại/chỉnh sửa/bán** (theo README và TERMS.md trỏ sang `https://lolhud.penguinwokrs.app/en/terms/`; điều khoản chi tiết ở website, chưa tải về kiểm từng câu).
- [xác minh] `data/config.json` chứa **tọa độ ROI cứng cho 1920×1080** và ghi chú "scaleRect theo chiều cao game" cho 900/1440/2160. Ví dụ:
  - `topHud`: `y:8, w:35, h:27`; `gold: {xs:[802,1106], y:14, w:60, h:24}`; `towers: [739,1182]`; `dragons:[515,1404]`; `barons:[590,1326]`; `grubs:[660,1248]` — ghi chú nêu `gold` đọc chuỗi như `"56.2k"`.
  - `scoreboardHud`: đọc từng hàng (chỉ số vàng, KDA, CS) — có `rowH`, `everyMs`, `cs`.
  - `ultHud`: tâm icon chiêu cuối: `xs:[72,1847]`, `ys:[163,266,369,472,575]`, `radii:[5,7]` — nghĩa là đọc **trạng thái ult bằng màu pixel trong hình tròn**, không phải OCR.
- [xác minh] `data/digits.json` có:
  - `"0".."9"`: nhiều chuỗi **bitmap 5×7** (mỗi chuỗi 35 ký tự `0/1`) — template glyph số kiểu game; `_note` nói làm từ "số kỹ năng/scoreboard CS" chuẩn của game.
  - `stack`: template chữ số trắng nhỏ hơn (9px) cho **stack/count/CD** ở góc scoreboard, thu từ frame replay 1080p (2026-11-17) và 900/1440/2160 (2026-11-18).
  - `model`: **CNN nhỏ**: `sizes:[20,48]` (chiều cao chữ học, px/1080), `ghRatio:0.46875, 0.55`, `c1` 8, `b1` 8, `c2` 16, `b2` 16, `fc` 10, `fb` 10; `_note`: *"tools/reader/train.py … 25 epoch"*, `minP=0.9` (nếu độ tin cậy thấp thì **không đọc**), size ngoài 0.95×–1.25× thì không dùng ("hình chữ khác, dễ đọc sai").
  - `reader._note`: `use: "new"` (số đọc bằng model/stack.model CNN; icon đọc bằng cột màu; dragon thuộc tính tương đối) hoặc `old` (5×7 template + dò icon + chênh lệch tuyệt đối); `shadow` để chạy song song và đếm sai lệch.
- [xác minh] Vì repo đóng, ta **không thấy** `web/read.js`, `modelFor`, `readStack`, `scaleRect`, `readerDiag` — chỉ thấy mô tả trong config và trọng số CNN. Đây là "reverse-engineering bằng data": đủ để tin **hướng làm** (ROI cứng + CNN/template số + pixel màu cho icon), không thể sao chép implementation.
- **Rủi ro/đạo đức**: không được phát hành lại/chỉnh sửa/bán; data `digits.json`/`config.json` thuộc sản phẩm đóng, không rõ giấy phép → **không nên chép nguyên data/config của họ** vào sản phẩm ta. Chỉ học ý tưởng.
- [xác minh] Ngoài OCR màn hình, README nói Elder Dragon / Ornn upgrade chỉ đọc từ màn hình ở 16:9 ≥ một số độ phân giải; 1280×720 thì Elder không đọc từ hình (dùng API event), Ornn không đọc. → tức là có **kết hợp OCR + API event**.

### 2.2 floh22/LeagueOCR (MIT) — mẫu Tesseract hoàn chỉnh nhất
- [xác minh] `OCR/OCREngine.cs`:
  - `TesseractEngine("./tessdata", "eng", EngineMode.LstmOnly)`.
  - Vàng đội: `tessedit_char_whitelist = "0Oo1lI2345S678B9.,k"`, `PageSegMode.SingleBlock`, rồi hậu xử lý `O/o→0`, `I/l→1`, `,→.`, `S→5`, `B→8` (chính code comment thừa nhận "không chắc có luôn hữu ích").
  - Time: whitelist `"0Oo1lI2345S678B9:;"`, `S→5`, `B→8`, `;→:`.
  - `GetTextInSubregion`: `SingleLine`, xóa `\n\r `.
- [xác minh] ROI 1920×1080 trong `CaptureSampleCore/BasicSampleApplication.cs`:
  - `Blue_Gold = (757,15,90,25)`, `Red_Gold = (1140,15,90,25)`.
  - Timer esports: `Dragon_Timer=(90,45,50,20)` + `Dragon_Type=(40,35,42,42)`; `Baron_Timer=(1815,45,60,20)`.
  - Timer thường: `Dragon_Timer=(1862,748,58,20)`, `Dragon_Type=(1837,746,25,25)`, `Baron_Timer=(1770,748,60,20)`.
- [xác minh] Pipeline (`MainWindow.xaml.cs` `OCRThread.StartGoldOCR`): cắt ROI → `ApplyUpscale(upscaleFactor)` → `BlueTextColorPass` cho vàng xanh / `ApplyBrightnessColorMask` cho vàng đỏ & timer → OCR. `OCR/Utils.cs` có `ApplyContrast`, `ApplyThreshold`, `ApplyMonoInvert`, `ApplyInvert`.
- [xác minh] Icon rồng: **không OCR**, mà hash màu — `DataManager.cs` `CalcDragonHashes()`: đặt `ApplyFullOpaque`+`ApplyBrightnessColorMask` lên ảnh icon mẫu `cache/dragon_icons/*.png` rồi lấy màu trung bình (`CalculateAverageColor`), so `GetDistance(hash, pair.Value)` với màu trung bình vùng rồng; có 2 bộ template "Normal" và "ESports" (icon to/nhỏ), confidence = `1 - dist/(255*3)`. Ngoài ra `CreateBoolListHash` (16×16 nhị phân) cho item/summoner.
- [xác minh] Yêu cầu: UI scale 100, 16:9, 1080p native; README nêu hỗ trợ "default & eSports timers". Output HTTP `localhost:3002/api/objectives`, `/api/teams`; có tùy chọn "OnlyIncreaseGold" (gold chỉ tăng) và `SaveImage` để lưu crop debug (`MainWindow.saveNextFrame`).
- Hạn chế: code 2021, .NET Framework, `TesseractEngine` khởi tạo mỗi lần gọi trong `OCRThread` (chậm), chưa có bộ gating chống đọc sai mạnh.

### 2.3 themaxdavitt/league-of-legends-ocr (MIT, archived) — pipeline nhỏ, dễ đọc nhất
- [xác minh] `addon.cc` (C++/N-API + Leptonica + Tesseract):
  1. `pixReadMem` ảnh 1920×1080; `pixClipRectangle(0,0,1920,93)` — **chỉ đọc dải trên 93px** của màn hình Spectator.
  2. `pixConvertRGBToGrayMinMax(..., L_CHOOSE_MAX)` → `pixInvert` → `pixThresholdToBinary(img, 150)`.
  3. `tess->Init(tess_data, ..., "eng", OEM_DEFAULT, ...)`.
  4. `SetRectangle` + `GetUTF8Text()` cho từng vùng:
     - `blueGold (759,16,96,24)`, `redGold (1141,16,96,24)`;
     - `time (933,78,64,15)`;
     - `blueTowers (669,16,58,24)`, `redTowers (1261,16,58,24)`;
     - `blueKills (904,8,48,54)`, `redKills (980,8,48,54)`.
- [xác minh] `index.ts` ghi rõ lỗi thường gặp: gold nhầm `,`/`.` và `0`/`O`; time nhầm `0`/`O` và *"particularly suspect to breaking"* → khuyên **kiểm tra chéo với Live Client Data API**; towers/kills thay `o→0`. README: *"works but please don't use it yet"*.
- Đây là "bản mẫu" cho ROI + threshold + Tesseract, nhưng **chưa có gating/calibration**; rất đáng tham khảo vì gọn.

### 2.4 Dan-Shields/League-OCR-HUD (không license) — kiến trúc ROI + Cloud Vision
- [xác minh] `src/index.js`:
  - Nhận frame **NDI 1920×1080** (`ndi.js`); cắt `crop(0,0,1920,70)` dải trên; `mask(maskImg,0,0)` để giấu vùng chữ không cần; `.contrast(1).threshold({max:50})`; phủ nền đen (`BLEND_DESTINATION_OVER`) — biến ảnh thành chữ trắng trên nền đen.
  - Gửi ảnh lên **Google Cloud Vision** (`client.textDetection`, `languageHints:['en']`); post-process `'D'→'0'` (chú thích: chống `0` bị nhận thành `D`).
  - `sectors.json` (ROI, 1920×1080): `drake_timer (79,36,69,34)`, `baron_timer (1810,36,72,35)`, `left_drakes (532,5,58,32)`, `left_towers (707,5,58,32)`, `left_heralds (619,5,58,32)`, `left_gold (790,7,70,45)`, `left_kills (897,17,55,36)`, `right_kills (980,17,55,36)`, `right_gold (1112,7,70,45)`, `right_towers (1233,5,58,32)`, `right_heralds (1315,5,58,32)`, `right_drakes (1401,5,58,32)`.
  - Gán kết quả theo `boundingPoly` nằm trong sector; validate: timer khớp regex `^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$`; gold khớp `^[0-9.]*k$`; kills/towers `parseInt`; timer rỗng thì coi đã chết.
  - Lấy phần còn lại từ League Game Client API (`left_towers` v.v. bổ sung/bảo đảm). Ghi file `*.txt` (OBS/vMix đọc).
- Hạn chế: cần **Google Cloud Vision account có billing** (chi phí + gửi ảnh lên cloud), không license rõ ràng → chỉ nên học ý tưởng (mask + threshold + sector-validate).

### 2.5 teovoinea/LoLOCR (không license) & QuinnDamerell/league-of-mixer-client (không license)
- [xác minh] `LoLOCR/OCRSharp/Form1.cs`: dùng `tessnet2.Tesseract` (Tesseract 2/3), ảnh chụp toàn màn hình (GDI), `readOnce[12]`, `constantLocation[7]`, `score[20]` (KDA, CS từng người), `gold[10]`; nhưng tác giả để lại **các mảng Rectangle trống** vì "I was going to do that but my resolution is 1366" → ROI chưa hoàn thiện; `isGoldPage` cho bảng vàng; cần 1920×1080 (README: "next on the list"). Kết luận: **chỉ để tham khảo ý tưởng** (đọc bảng scoreboard từng người), không dùng được.
- [xác minh] `league-of-mixer-client`: có `LeagueCore/DontOcrMeBro.cs`, `LeagueChopper.cs`, `LeagueGrabber.cs`, `tessdata` đầy đủ; tên file gợi ý crop vùng tổng hợp; không README, 2019, không license. Chưa đọc sâu (không cần).

### 2.6 OpenForestUI (MIT) — README + `OcrGoldController.cs` (chưa thấy `ocr-poc/` trong tarball)
- [xác minh] README [xác minh]:
  - Overlay broadcast mã nguồn mở (MIT; tarball LICENSE: "Copyright (c) 2021 Lars Eble / 2026 BlueStand"); C# .NET 6 WPF + TypeScript Phaser cho overlay.
  - *"Accurate CS/Gold are read from the in-game HUD via a small Python OCR sidecar (`ocr-poc/goldcap.py`), because the spectator Live Client Data API does not expose exact values."*
  - OCR sidecar: Python 3, EasyOCR (PyTorch) + OpenCV + **dxcam** (DXGI Desktop Duplication) + NumPy + Pillow. Ảnh chụp màn hình thật (không đọc memory cho OCR).
  - Điều kiện: **1920×1080 borderless**, HUD scale 100, thanh trên + bảng scoreboard chi tiết luôn hiện, không bị che, màn hình chính; ngoài độ phân giải khác auto-scale nhưng "HUD không scale tuyến tính hoàn hảo" → cần recalibrate.
  - Ghi chú kỹ thuật: *"The spectator Live Client Data API floors CS to multiples of 10 and never exposes team gold or objective-monster counts"* → lý do phải OCR CS/gold.
- [xác minh] `OpenForestUI/Common/Controllers/OcrGoldController.cs`: 
  - "Stage 3: launches the Python OCR sidecar (`ocr-poc/goldcap.py --live`) as a child process". Sidecar làm "OCR + gating (median / strict-monotonic / cross-team / freshness guard)"; app có dead-sidecar guard ("a full OCR pass on CPU (gold + tower + CS + objectives) takes ~6-7s/frame", lines arrive only every few seconds) → **EasyOCR chậm**, phải lọc theo thay đổi.
  - Có thêm `OcrEnvController.cs`: tự tải Python embeddable 3.12 + pip install easyocr/torch/opencv/dxcam/numpy/Pillow (một lần).
  - Trong tarball codeload **không có** thư mục `ocr-poc/` (có thể do nhánh/submodule/publish); không đọc được `goldcap.py` → [chưa xác minh] chi tiết ROI/code.
- [xác minh] README nêu `ocr-poc/README.md`, `docs/lck-scoreboard/` spec, `docs/prm-overlay/` — đáng xem khi cần spec bố cục HUD LCK.
- So sánh: dùng EasyOCR (PyTorch) cho vài ô số là **nặng**; phù hợp như "bản tham chiếu chậm", không phải lựa chọn real-time cho ta.

### 2.7 RyeRaven/lol-broadcast-hud ("Khada Jhin", GPL-3.0) — **gần với kiến trúc Rust/Tauri của ta**
- [xác minh] Kiến trúc (`ARCHITECTURE.md`, README): Electron shell + Node server (port 3210) + Python worker (`tools/ocr/run_ocr.py`, `tools/pixel-bars/hp_bars.py`, `econ_ocr.py`), đóng gói `build/ocr-runtime` (Python embeddable 3.12 + numpy + Pillow). Dữ liệu chính: LCU + Live Client Data API (`https://127.0.0.1:2999`) + Data Dragon; **OCR là lớp bổ sung** cho thứ API thiếu.
- [xác minh] `src/econ-ocr.js` (chú thích): Live Client Data **không có vàng từng người**, nên đọc bảng kinh tế trong HUD ("X panel") bằng **chụp màn hình cùng máy + template khớp chữ số** (`tools/pixel-bars/econ_ocr.py`); "2560x1440 đo thực tế 10/10 hàng khớp totalGold của LCU timeline"; từng hàng giữ giá trị cũ tối đa `ECON_OCR_TTL_MS = 6000` ms khi frame lỗi, quá hạn thì `unavailable` — **không bao giờ bịa số**; payload validate chặt (`side` blue/red, `rowIndex 0..4`, `totalGold 0..999999`, `confidence 0..1`).
- [xác minh] `tools/pixel-bars/econ_ocr.py` docstring:
  1. **Lọc trắng**: `min(R,G,B) > 150` và `max-min < 45` (chữ trắng; số cấp/CS màu vàng bị loại tự nhiên).
  2. **XY-cut**: cắt cột theo projection (gap `COL_GAP_FRAC=0.008H`; giữ `"107(1457)"` nguyên cụm), cắt hàng trong đoạn (`ROW_GAP_FRAC=0.004H`), cắt glyph trong hàng; `SEARCH_TOP_FRAC=0.70` chỉ quét 30% dưới màn hình.
  3. **Kiểm cả cụm**: mọi glyph `IoU >= 0.30` và chênh với nhãn nhì `>= 0.08`; chuỗi khớp `^(\d+)\((\d+)\)$`; ngoặc cao hơn số; `cur <= total`; `total <= 999999` — KDA sai/OBS rác bị loại.
  4. **Glyph bbox → chuẩn hóa cao 16** (bilinear), pad giữa khung **16×12**, so **IoU** với `digit_templates.npz` (labels + masks nhị phân).
  5. `xc < W/2` → blue, còn lại red; mỗi bên lấy 5 hàng theo y = rowIndex 0..4.
  - Có `--selftest` (LOOCV template), `--image` (offline), `--once --dump` (debug ảnh).
- [xác minh] `tools/pixel-bars/hp_bars.py`: đọc **thanh HP/resource** từ 2 cột người chơi (mỗi bên 5 khung, rowIndex 0..4; mỗi khung 2 thanh). Trên 1920×1080: hàng cách ~103.3px, thanh HP cao ~7px, khung rộng ~42px, x xanh ≈31, x đỏ ≈1847; đọc từ trái sang phải; tự hiệu chuẩn lại mỗi frame theo "điểm giữa đoạn xanh"; lưu `calib-state.json`; không đọc được → `absent`/`null`; 10Hz; chụp qua **OBS WebSocket `GetSourceScreenshot`** (không cần game window active).
- [xác minh] `src/ocr-supervisor.js`: spawn worker `hp` 10Hz, `econ` 1Hz; restart backoff 1s→30s; chỉ bật khi `RB_OCR_SUPERVISE=1`.
- [xác minh] Giấy phép **GPL-3.0** → ta **không copy code** nếu sản phẩm muốn license khác; chỉ học ý tưởng (coi chừng derivative work). Đây là bài học kiến trúc quan trọng: worker Python tách rời + template matching nhanh + gating + TTL + HTTP nội bộ.

### 2.8 JamyH/farmy (MIT) — **nhận chữ số tự viết, không cần Tesseract**
- [xác minh] README: *"Exact CS, cooldowns, XP, scoreboard | Small screen regions, analysed locally (own digit recognition, Tesseract as fallback)"*; chỉ dùng dữ liệu người chơi thấy được (Live Client API + LCU + ảnh chụp vùng nhỏ), không đọc memory/inject/input.
- [xác minh] `src/screen/digits.js`:
  - Raster **16 hàng × 12 cột**; vùng chữ số tách bằng connected components 8-lân cận, merge nếu chồng theo x và `vGap <= 2`; lọc glyph quá thấp (`>= tall*0.6`) và quá ít pixel (`n >= max(4, 0.9*h)` — chú thích: 1080p chữ "1" chỉ 1px rộng, 8px cao, 9 pixel; ngưỡng 1.2× trước đó đã nuốt mất "1" → "115" thành "5").
  - `normalize`: lấy mẫu 3×3 cho mỗi ô lưới → vector `Float32Array` giá trị 0..1 (diện tích phủ).
  - `distance`: L1 trung bình; `MAX_DISTANCE = 0.2`; `MIN_MARGIN = 0.04` (phải cách nhì ≥0.04, nếu không trả `null` → caller fallback Tesseract).
  - `central`: chỉ đọc chữ số ở giữa (bỏ số stack ở góc item).
  - Mask theo màu: `isWhite`, `isYellow` (RGB test) — tách chữ số vàng CS / trắng cooldown.
- [xác minh] `src/screen/clock.js`: **chống đọc sai đồng hồ**: chỉ nhận reading nếu khớp clock dự đoán ±3s; clock không được lệch Live API >30s (trừ practice tool); reading nhảy thì phải 2 reading liên tiếp khớp mới nhận; giữa các reading thì tự cộng thời gian. Chú thích nêu lỗi thực tế: mất số "6" (clock đứng ở 5:59, 15:59…), đọc ":" thành "1" ("4:15"→"41:15").
- [xác minh] `tools/digit-samples.js`: **quy trình tạo dataset/template**: chụp crop ví dụ (cooldown spell từ `debug/spells/*.png`, CS từ screenshot), gán nhãn ban đầu bằng Tesseract (`tools/digit-labels.json` để sửa tay), xuất `debug/digit-sheet.png` xem lại, `--learn` ghi template vào `src/screen/digits.json`; báo lỗi LOOCV (lần lượt bỏ mẫu đang xét khi học).
- [xác minh] `src/screen/ocr.js`: Tesseract.js v5 (`createWorker('eng', 1, ...)`) với `tessedit_char_whitelist: '0123456789'`, `tessedit_pageseg_mode: PSM.SINGLE_LINE`; tự cung cấp `eng.traineddata` local (`assets/tessdata/eng.traineddata.gz`, 2.95MB) tránh tải từ CDN; fallback cho text khác (tên, chat).
- [xác minh] `src/screen/minimap.js`, `layout.js`: tìm minimap trên màn hình, tính vùng theo cửa sổ game + HUD scale (đọc `Config/game.cfg`); `screen-reader.js` lập lịch đọc CS/cooldown.
- Rất đáng học: template matching cho từng loại font/màu (vàng CS, trắng cooldown), clock gating, quy trình label bằng Tesseract + sửa tay.

### 2.9 Loeraw/Wexi-LoL (MIT, macOS Swift) — Vision framework
- [xác minh] `App/RiftCore/GameFrameRecognition.swift`: dùng `VNRecognizeTextRequest` (Apple Vision), `recognitionLevel = .accurate`, `usesLanguageCorrection = false`, `regionOfInterest`, `minimumTextHeight`, `customWords = ["Q","W","E","R","D","F"]`, `topCandidates(3)`.
  - Đọc scoreboard full-frame nhưng chú thích: *"A full-frame Vision pass tends to reverse or merge the tiny timer glyphs (for example 0:22 becomes 22:0). Reading Riot's four fixed cells independently preserves both the digits and their slot order."* → vòng lặp 4 ô cố định `centerX in [0.469,0.499,0.529,0.559]`, crop `±0.018w`, `height 0.045h`, `minimumTextHeight=0.05`, lọc candidate có `:`.
  - `skillLines`: ROI skill bar `(0.2,0,0.6,0.22)`, `customWords` hotkey; chấp nhận token rời thay vì loại cả dòng.
  - `MinimapRecognition.swift`: tìm minimap bằng ảnh; `AutoRecognition.swift`.
- [xác minh] README: screen recording chỉ đọc cửa sổ LoL foreground cho skill bar, augment, Tab scoreboard; không lưu/không upload ảnh; dữ liệu khác từ Riot local API.
- Bài học: **đọc từng ô timer riêng thay vì OCR cả màn**; `usesLanguageCorrection=false`; ROI theo tỉ lệ phần trăm (0..1) rất tiện cho đa độ phân giải; không dùng làm code (Swift) nhưng chiến lược thì tốt. Có thể thử `Windows.Media.Ocr` (tương đương gốc Windows) cho bản Tauri/Rust nếu cần OCR text tên/chat.

### 2.10 Các dự án OCR "phụ trợ" (augment/chat) — hữu ích cho kỹ thuật OCR chung
- **Nyx0ra/lol-aram-mayhem-hextech-helper** [xác minh, MIT, Python]: `rapidocr_onnxruntime<=1.4.4` (RapidOCR = PaddleOCR ONNX), `RapidOCR(use_cls=False, det_limit_side_len=192, ...)`; crop 3 vùng thẻ (`left/center/right`), resize 2× grayscale, threshold màu, `cv2.normalize` khi retry; khớp tên bằng `thefuzz`; có cơ chế "frame tĩnh" (chống OCR ảnh động) và "position-stable" (không lấy text ngoài vùng); hệ số tỉ lệ theo client area 2K; dùng `mss` chụp màn hình. → Gợi ý: RapidOCR ONNX **nhẹ, không cần Python nặng nếu chạy ONNX Runtime từ Rust** (có crate `ort`), nhưng vẫn là model det+rec 2 stage, chậm hơn template matching nhiều.
- **valkia/aramgg_client** [xác minh README, 846 sao, không license rõ]: LCU read-only + **PaddleOCR** đọc 3 vùng title cố định; "An unread slot stays empty instead of borrowing broad OCR text that could reorder characters".
- **newt714/LoLChatTranslator** [xác minh, GPL-3.0, C# WPF]: chụp vùng chat do người dùng chọn; 2 engine: **Windows.Media.Ocr** (có sẵn Windows, nhanh, không cần model) và **PP-OCRv5** qua Python worker (det mobile/server, rec mobile); preprocessing có 4 chế độ so sánh trong app: `原图 OCR` / `灰度` / `对比度 1.5` / `二值化 (Otsu)`; `ImageScale 1..4`, `Contrast 0.5..3.0`, `Sharpen`; tracking dirty-region/`dirty mask`; hậu xử lý chuỗi (`OcrTextFixer`, ghép dòng, thứ tự đọc theo tọa độ). → Rất giống nhu cầu "công cụ OCR test & so sánh preprocessing" ta nên có.
- **TheJoeFin/Text-Grab** [xác minh, MIT]: mẫu mở về `Windows.Media.Ocr` (có bounding box từng chữ), Grab Frame; để tham khảo nếu chọn Windows OCR.
- **Maknee/LeagueMinimapDetectionOpenCV** [xác minh README, GPL-3.0]: template matching icon tướng trên minimap (patch 10.7, 1920×1080, `minimap_ratio`, `icon_ratio`); có blog `maknee.github.io/blog/2021/League-ML-Minimap-Detection1/` (chưa đọc). Học được: minimap có thể dùng template/color match; cần bộ icon theo patch.
- **jparedesDS/lol-map-tracking-object-detection** [xác minh metadata]: đã archive, chuyển sang `jparedesDS/object-detection-models` (YOLO cho minimap tracking) — [chưa xác minh] chất lượng/license.

---

## 3. Tổng hợp kỹ thuật: cách đọc HUD số/đồng hồ

1. **ROI cứng theo 1920×1080 (hoặc chuẩn hóa theo chiều cao game)**: mọi dự án HUD đều dùng ROI + offset/scale; `1080p` là chuẩn thực tế; các độ phân giải 16:9 khác scale theo chiều cao **không tuyến tính hoàn toàn** ở HUD (OpenForestUI, penguinwokrs, Khada Jhin đều cảnh báo) → nên calibrate theo từng "họ độ phân giải" (900/1080/1440/2160) và lưu profile.
2. **Tiền xử lý**: chọn theo **màu chữ** (vàng/trắng/xanh) thay vì threshold cả ảnh: mask `min(R,G,B)>150 & max-min<45` (Khada Jhin), `BlueTextColorPass` (LeagueOCR), `isYellow/isWhite` (Farmy), grayscale + invert + threshold 150 (themaxdavitt). Rồi **upscale** trước khi Tesseract (LeagueOCR 2×–4×), hoặc **binarize + pad**.
3. **Engine**: 
   - Tesseract (LSTM/legacy) — phổ biến nhưng 2 lỗi cố hữu: `0↔O`, `,↔.`, `:`↔`1`; cần whitelist + sửa tay + regex validate. Chậm (vài chục–vài trăm ms/ROI; EasyOCR ~6–7s/frame cho 4 nhóm).
   - **Template matching/CNN chữ số nhỏ** — nhanh hơn nhiều, chính xác hơn cho font game: Farmy (16×12 L1), Khada Jhin (16×12 IoU, 16 cao), penguinwokrs (5×7 glyph + CNN 8/16 conv). Tất cả **giả định font/scale cố định theo HUD scale 100% và 1080p (hoặc scale theo chiều cao)**.
   - Ml/OCR đám đông: Cloud Vision (Dan-Shields), EasyOCR (OpenForestUI), PaddleOCR/PP-OCRv5 (LoLChatTranslator, valkia), RapidOCR (Nyx0ra), Apple Vision (Wexi), Windows OCR (Text-Grab, LoLChatTranslator). Chỉ đáng dùng cho **văn bản biến đổi** (tên người chơi, chat, thông báo), không cho ô số đơn.
4. **Biểu tượng/trạng thái**: 
   - Icon tướng/nguồn/trụ trên minimap: template khớp hoặc hash màu.
   - Rồng: hash màu trung bình + mask sáng (LeagueOCR), chấp nhận vì 5 loại rồng có palette khác.
   - Trạng thái chiêu cuối/health bar: đọc **pixel/màu** theo tọa độ cố định, không OCR (penguinwokrs `ultHud`; Khada Jhin `hp_bars`; Farmy item CD).
5. **Gating/chống sai số** là phần quan trọng ngang OCR:
   - Validate hình thức: regex (giờ `\d{1,2}:\d{2}`, vàng `^\d+(\.\d+)?k$`), ngữ nghĩa (`cur<=total`, `gold<=999999`, kills tăng dần `OnlyIncreaseGold`, timer chỉ giảm).
   - `confidence` + `margin to runner-up` → bỏ ô mơ hồ, giữ giá trị cũ **có TTL** (Khada Jhin 6000ms; OpenForestUI freshness guard; Farmy clock ±3s/±30s) thay vì bịa.
   - Cross-check với API khi có (Live Client Data: `gameTime`, `scores.creepScore` floored/10, `team`; — chú ý: **không có vàng đội, không có CS exact, không có objective count** theo OpenForestUI). `league-prod-toolkit`/`lol-pick-ban-ui`/Khada Jhin/Wexi dùng API cho event (Baron/Rồng) để bù.
6. **Kiến trúc triển khai**: app chính + **worker tách rời** (Python sidecar hoặc Rust worker) là mẫu chung (OpenForestUI, Khada Jhin, LoLChatTranslator, Nyx0ra) để tránh treo/GC main loop; giao tiếp HTTP nội bộ/JSON; đóng gói Python embeddable + numpy + Pillow (~15–50MB). Với Tauri/Rust có thể làm **Rust worker** (template + ONNX Runtime `ort`) thay vì Python để giảm phụ thuộc.

---

## 4. Bằng chứng/license & cảnh báo pháp lý

- **Riot**:
  - [Developer API Policy](https://developer.riotgames.com/docs/lol) [xác minh] — Game Integrity: *"Products must not use or incorporate information not present in the game client that would give players a competitive edge (e.g., automatically or manually allowing tracking enemy ultimate cooldowns)"*; *"Products may not provide any game-session-specific information that would be previously unknown to the player."* → Tool đọc màn hình để hiển thị lại thứ người xem/nhà đài **đã thấy trên sóng** (vàng, KDA, đồng hồ, timer mục tiêu) là hướng hợp lệ cho **broadcast/spectator**; **không** được dùng để lấy thông tin ẩn cho người chơi (như cooldown ult địch chưa thấy). Lưu ý: "Game overlays that provide static data available prior to the game" là use case được chấp thuận; "tracking enemy ultimate cooldowns" bị nêu rõ là không.
  - [Legal Jibber Jabber](https://www.riotgames.com/en/legal) [xác minh]: fan project **phi thương mại** (trừ ngoại lệ quảng cáo/quyên góp/tournament); **cần câu thông báo** "…was created under Riot Games' 'Legal Jibber Jabber' policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project."; không dùng logo/thương hiệu Riot; không tạo app/game dùng IP Riot.
  - [Live Client Data API](https://developer.riotgames.com/docs/lol#game-client-api_live-client-data-api) [xác minh]: `https://127.0.0.1:2999/liveclientdata/allgamedata` (cert tự ký, có `riotgames.pem`), `playerscores` (creepScore), `eventdata`, `gamestats` (gameTime), Replay API (cần `EnableReplayApi=1` trong `game.cfg`). README OpenForestUI [xác minh] nói CS bị floor bội 10, không có team gold/objective-monster counts — phù hợp với mã nguồn API; ta nên tự kiểm lại trên bản patch hiện tại.
  - **Cheat/ESP/minimap vẽ đè thông tin ẩn** → không dùng, rủi ro khóa tài khoản; không sao chép.
- **License từng repo** (đã kiểm qua API/tarball LICENSE): LeagueOCR MIT; themaxdavitt MIT; Farmy MIT; OpenForestUI MIT; Wexi MIT; LeagueKit MIT; LeagueBroadcast MIT; Nyx0ra MIT; LoLChatTranslator GPL-3.0; Khada Jhin GPL-3.0; Maknee GPL-3.0; Text-Grab MIT. **Không license/không rõ**: Dan-Shields, teovoinea, QuinnDamerell, penguinwokrs, valkia, LeagueMinimapDetection (chỉ GPL-3.0 cho Maknee). → chỉ dùng code MIT/BSD/Apache để tham khảo/port; tránh chép GPL vào sản phẩm đóng; **không chép data/config của penguinwokrs**.
- **Rủi ro kỹ thuật**: mọi repo trên đều giả định patch/font HUD cố định; font/scale thay đổi theo patch → ROI và template cần bộ **calibrate + kiểm hồi quy** trước mỗi giải.

---

## 5. Kế hoạch thực tế cho app Rust/Tauri webview (lol-esports-hud)

Bối cảnh ta có: ảnh/frame LCK mẫu (1920×1080), capture màn hình hoặc frame video; cần đọc: số kills/tower/gold/CS (top bar + scoreboard), game clock, timer mục tiêu, enum trạng thái (rồng, Baron, nhà lính), icon tướng/đồ.

### Giai đoạn 0 — Chuẩn bị dữ liệu (½–1 ngày)
1. **Chốt 1 độ phân giải & HUD scale** (khuyến nghị 1920×1080, HUD 100, borderless; ghi rõ trong UI), lưu `rois.json` theo hệ tọa độ chuẩn 1920×1080; mỗi ROI có `name, x, y, w, h, kind (digits/time/gold/k percent/text/icon), color (white/yellow/blue/red), scaleProfile`.
2. **Dataset**: từ video LCK mẫu (không cắt) render các frame tại các mốc (mỗi 1–2s, khi có kill/objective, khi pause, replay, overlay hiện/ẩn, camera che), cắt ROI; lưu `frame_XXXX.png` gốc + crop + metadata `{gameTime, source, resolution, scale, value}`.
   - Cần tối thiểu ~300–500 crop/loại ô; ưu tiên cảnh khó (nền sáng, hiệu ứng, chữ bị che, camera + HUD).
   - Ghi nhãn: **công cụ hậu kỳ nhẹ** (Python/script) dùng GroundTruth từ video nếu có bảng điểm, hoặc gán tay/label ban đầu bằng Tesseract rồi **sửa tay** (quy trình Farmy `digit-samples.js` + `digit-labels.json`).
3. **Tách nhóm dữ liệu train/val/test theo video** (không theo frame) để đánh giá trung thực; khóa test.

### Giai đoạn 1 — Thử nhanh 2 engine (2–3 ngày)
- **A. Tesseract (Rust crate `leptess`/gọi CLI tesseract, hoặc Tesseract.js nếu làm JS)**:
  - Tiền xử lý như LeagueOCR/themaxdavitt: crop ROI → lọc màu chữ (vàng/trắng) → grayscale/invert → upscale 2–3× → threshold/Otsu → pad viền đen.
  - `tessedit_pageseg_mode=7/6` (single line/block), `tessedit_char_whitelist` riêng cho từng loại (digits `0123456789`, time `0123456789:`, gold `0123456789.k`), `load_system_dawg=0`, `load_freq_dawg=0`, `tessedit_char_blacklist` ký tự dễ nhầm.
  - Hậu xử lý: thay `O→0`, `l/I→1`, `,→.`, `;→:`; regex validate; bỏ nếu không khớp.
  - Tải `eng.traineddata` (tessdata_best / tessdata_fast — Apache 2.0, [tesseract-ocr/tessdata_best](https://github.com/tesseract-ocr/tessdata_best)); có thể train thêm font HUD bằng `tesstrain` nếu cần (Linux/WSL, công phu).
  - Đo: ms/ROI, accuracy theo từng trường; kỳ vọng Tesseract có thể đạt 95%+ cho ô number sạch, nhưng lỗi ngẫu nhiên `0/8`, `1/7`, `,/.` — phải gating.
- **B. Template matching/Custom digit classifier (khuyến nghị chính)**:
  - Bắt chước Farmy/Khada Jhin: mask màu (trắng/vàng), connected components → glyph bbox → chuẩn hóa 16×12 (hoặc 20×12) → so template L1/IoU; `MAX_DISTANCE`, `MIN_MARGIN`; hoặc **mạng CNN nhỏ kiểu penguinwokrs** (input 20–48px cao, 2 conv + FC, output 10 chữ số; ~20–50k tham số) train trên dataset của ta, xuất ONNX và chạy bằng `ort` crate (hoặc `tract` thuần Rust) trong app — **không cần Python**.
  - Nhận được cả **độ tin cậy theo từng glyph** + margin → gating; xử lý `0/O` gần như triệt tiêu.
  - Chữ "k" (gold `56.2k`): thêm lớp/ký tự `k`, `.`; hoặc đọc riêng phần đuôi bằng mask.
  - Nếu font đổi giữa các patch: giữ nhiều bộ template/CNN theo `hudScaleProfile`; quy trình cập nhật = chụp 5–10 mẫu mới → re-label → append dataset → fine-tune/fit (dễ hơn Tesseract).
- **C. Windows.Media.Ocr** (bonus, nhanh, có sẵn trên Windows 10/11, miễn phí) — dùng cho **văn bản** (tên người chơi, tên tướng nếu cần, thông báo); không ưu tiên cho ô số nhỏ (bounding box theo từ, kém chính xác hơn template).
- **D. ONNX OCR đám đông (PP-OCRv5/RapidOCR/EasyOCR)**: chỉ thử nếu cần tên/text đa ngôn ngữ; nhẹ nhất là **PP-OCRv5 mobile det+rec** (PaddleOCR, Apache-2.0) xuất ONNX chạy `ort`, hoặc `rapidocr_onnxruntime`; chấp nhận 100–500ms/ảnh; không phù hợp real-time nhiều ROI.

### Giai đoạn 2 — Gating & kiến trúc (2–3 ngày)
- Worker Rust (thread riêng hoặc process) đọc ROI theo tần suất: clock 2–5Hz, top bar 1–2Hz, scoreboard khi hiện 1Hz; chỉ OCR khi **ROI thay đổi** (dirty diff/pixel hash) để giảm CPU.
- **State machine theo trường**: `reading {value, conf, ts}` → giữ giá trị cũ tối đa `TTL` (500–6000ms tùy trường) → `stale/unknown` (hiển thị "—", không bịa); clock: model dự phòng chạy từ anchor ±3s, cross-check Live API nếu có.
- **Cross-check**: `gameTime` từ API (nếu dùng Live Client Data) để giới hạn clock OCR; kills/towers đơn điệu tăng; gold giảm nhẹ được phép do OCR lỗi nếu `OnlyIncrease` không bật; timer chỉ giảm.
- Overlay debug: hiển thị ROI + giá trị + conf + lỗi; nút "recalibrate" cho người vận hành (chụp màn hình hiện tại, kéo ROI, tự lưu profile).
- Đóng gói: model/template + `rois.json` + dữ liệu chuẩn nằm trong resources; không cần Python nếu chọn template/CNN ONNX; nếu chọn Tesseract → nhúng `tesseract.dll`/`leptonica` hoặc gọi binary (kèm tessdata vào installer, chú ý kích thước ~15–30MB).

### Giai đoạn 3 — Đo lường & tiêu chí nghiệm thu
- Metrics theo trường: đúng/tổng trên test set; tỉ lệ "từ chối" (không trả lời thay vì trả sai); độ trễ p50/p95 từ frame đến kết quả; tần suất sai liên tiếp; thời gian ổn định sau khi số đổi trên hình.
- Tiêu chí gợi ý: clock ≤ 0.5s trễ, đúng ≥99.5% cuối trận, sai liên tiếp không quá 1 frame; kills/towers/gold: sai ≤0.5% và **không hiển thị số sai** (thà ẩn); timer mục tiêu ±1s; test riêng: pause, replay, menu, camera che, đổi độ phân giải/scale, overlay ngoài.

### Bảng chọn nhanh
| Phương án | Độ chính xác tiềm năng | Tốc độ | Công sức | Phụ thuộc | Khuyến nghị |
|---|---|---|---|---|---|
| Template 16×12 + mask màu | Cao (font/scale cố định) | <1–5 ms/ROI | Thấp–TB | dataset nhỏ + calibrate | **Chính** |
| CNN nhỏ ONNX (kiểu penguinwokrs) | Cao hơn template khi font biến thể | 1–10 ms/ROI (CPU) | TB | train ONNX, `ort` | **Chính/nâng cấp** |
| Tesseract + whitelist | TB–cao (accuracy phụ thuộc tiền xử lý) | 20–200 ms/ROI | TB | tessdata, nhị phân | Lựa chọn 2 / text |
| Windows.Media.Ocr | TB cho text; kém cho số nhỏ | 10–100 ms | Thấp | chỉ Windows | Text phụ |
| PP-OCRv5/RapidOCR/EasyOCR | Cao cho text | 100–2000 ms | TB–cao | PyTorch/Paddle/ONNX, model nặng | Chỉ text/không real-time |
| Cloud Vision | Cao | 200–1000 ms + mạng | Thấp | billing, privacy | Không nên |

---

## 6. Dataset, model, công cụ có thể tải thật

### Model OCR/đọc chữ
- **Tesseract traineddata** (Apache-2.0): [tesseract-ocr/tessdata_best](https://github.com/tesseract-ocr/tessdata_best) (chính xác nhất, chậm), [tessdata](https://github.com/tesseract-ocr/tessdata), [tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast) (nhanh; `eng.traineddata` ~2–15MB). Có bản `cham`/`lat`? Không cần; số chỉ cần `eng` (+ whitelist). Train lại font bằng [tesseract-ocr/tesstrain](https://github.com/tesseract-ocr/tesstrain) (Makefile, cần WSL/Linux; tạo `*.lstm`).
- **RapidOCR ONNX** (`rapidocr_onnxruntime<=1.4.4`, Apache-2.0, pip): model PP-OCR det/rec/cls ONNX nhỏ; Python 3.9–3.12 (README Nyx0ra cảnh báo Python 3.13 lỗi).
- **PaddleOCR** (Apache-2.0): `PP-OCRv5_mobile_det/rec`/server; có script export ONNX; dùng trong LoLChatTranslator (`ppocrv5_multilingual.py`, Python 3.9–3.12, `paddlex`/`paddleocr`).
- **EasyOCR** (Apache-2.0): PyTorch, nặng (~vài trăm MB torch CPU); OpenForestUI dùng; không khuyến nghị cho app nhỏ.
- **Google Cloud Vision**: dịch vụ trả phí; không tải được.
- **Apple Vision**: hệ macOS, không dùng trên Windows.
- **Windows.Media.Ocr**: có sẵn Windows 10/11, ngôn ngữ cài qua Settings → Language → OCR; Text-Grab là mẫu mã nguồn.
- **ONNX Runtime** cho Rust: crate `ort` (bindings đến ONNX Runtime, MIT); hoặc `tract` (thuần Rust, Sonos, MIT) cho LSTM/CNN nhỏ — chạy model tự train không cần native lib ngoài.

### Dataset/ảnh HUD
- Không tìm thấy dataset công khai chuyên cho **HUD Spectator LMHT** (số/kills/timer) — [xác minh qua tìm kiếm GitHub]: chỉ có dataset minimap ("LeagueMinimapDetectionOpenCV" icon tự thu) và các repo "Text-in-the-Dark" (không liên quan HUD). → **phải tự xây từ LCK video/ảnh mẫu của ta** (khớp kế hoạch phía trên).
- Dataset minimap/YOLO: `jparedesDS/object-detection-models`, `sdtran14/Minimap_Detector`, "LoL-Position-Tracker" kiểu YOLO (chưa xác minh; có thể tải Roboflow Universe nếu cần; license cần kiểm). Chỉ dùng nếu sau này cần tracking minimap.
- Ảnh HUD của Riot: [CommunityDragon](https://raw.communitydragon.org/latest/game/assets/ux/spectator/) (atlas icon spectator, announcements), Data Dragon (icon tướng/đồ) — điều kiện dùng theo chính sách Riot; dùng cho icon template cần chú ý license/Riot IP.

### Công cụ hỗ trợ
- Tesseract CLI/`leptess`; `tesseract.js` (v5, `eng.traineddata.gz` local — Farmy có sẵn file 2.95MB trong repo MIT, chỉ nên dùng file chính thức Apache-2.0); OpenCV (`matchTemplate`); scikit-image; `labelImg`/`Label Studio`/`CVAT` để gán nhãn ROI; Python `mss`/`dxcam` (chụp màn hình Windows nhanh) — nhưng trong sản phẩm Tauri nên dùng capture của Rust (`xcap`/`windows` crate) tránh thêm Python.
- Quy trình tham khảo: Farmy `tools/digit-samples.js` (Tesseract gán nhãn → sửa tay → learn template → LOOCV), LoLChatTranslator `OcrTestWindow` (so sánh 4 preprocessing, xem ảnh input/bbox/conf/ms).
- **Chi phí**: model/template/ONNX ~0; Tesseract tessdata ~10–30MB; ONNX Runtime ~15MB; PP-OCR mobile ~10–20MB; nếu dùng Python sidecar: +50–150MB; cloud Vision: phí theo ảnh + dữ liệu ra ngoài; EasyOCR/PyTorch: 0.5–2GB và ram cao. Nhân lực: dataset + gating là phần lớn công sức (1–2 tuần cho 2–3 trường đầu, hoàn thiện 3–4 tuần).

---

## 7. Khuyến nghị cuối

1. **Bỏ ý định dựa vào `penguinwokrs/lol-hud-overlay-releases` như nguồn code** — repo chỉ phát hành + data, không source; điều khoản cấm phát hành lại/chỉnh sửa/bán; **không chép** `digits.json`/`config.json`. Chỉ dùng làm **bằng chứng cho hướng kỹ thuật** (ROI cứng 1080p + CNN/template chữ số + pixel màu cho icon + scaleRect 900/1440/2160).
2. **Học code từ**: Farmy (MIT) cho digit template + clock gating + quy trình label; LeagueOCR (MIT) cho ROI + whitelist/hậu xử lý + hash màu rồng; themaxdavitt (MIT) cho threshold/invert + ROI bảng; Khada Jhin (GPL — **chỉ ý tưởng**, không chép) cho template 16×12/IoU + TTL + kiến trúc worker; OpenForestUI (MIT) cho tư duy "API không có CS exact/team gold → OCR bổ sung" và cảnh báo 1080p/scale; LoLChatTranslator (GPL — chỉ ý tưởng) cho khung test preprocessing; Wexi (MIT) cho chiến lược "đọc từng ô cố định".
3. **Lộ trình đề xuất**: tuần 1: ROI + dataset + template 16×12 + gating clock/kills; tuần 2: mở rộng gold/CS/towers + scoreboard + TTL/cross-check API + debug UI; tuần 3: CNN nhỏ ONNX (nếu template chưa đủ) + test đa độ phân giải + bộ test hồi quy; song song viết tài liệu "nguồn nào verified" và kiểm chính sách Riot/Legal Jibber Jabber cho sản phẩm phi thương mại.
4. **Điều cần tự xác minh trên dữ liệu của ta (chưa biết)**: độ phân giải/scale thực của máy kỹ thuật LCK; font HUD bản patch hiện tại có khớp font template không; ROI có dịch khi overlay/observer UI khác không; Live Client Data trên patch hiện tại còn thiếu gold/CS exact như OpenForestUI mô tả không; chi phí CPU của template/CNN trên máy broadcast yếu; chữ "k" trong gold có phải ký tự riêng hay cùng font; hành vi khi pause/replay/đổi camera.
5. **Tránh**: cloud OCR (chi phí + gửi ảnh giải ra ngoài + độ trễ), EasyOCR/PyTorch trong app, cheat/ESP/memory reading, chép code GPL vào sản phẩm đóng, chép data/config của bên thứ ba.

---

## 8. URL tiêu biểu (đã truy cập)

- https://github.com/penguinwokrs/lol-hud-overlay-releases (`data/config.json`, `data/digits.json`, `data/config.json.sig`, `README.md`, `TERMS.md`)
- https://github.com/floh22/LeagueOCR (`OCR/OCREngine.cs`, `CaptureSampleCore/BasicSampleApplication.cs`, `ScreenCapture/MainWindow.xaml.cs`, `ScreenCapture/DataManager.cs`, `OCR/Utils.cs`)
- https://github.com/themaxdavitt/league-of-legends-ocr (`addon.cc`, `index.ts`)
- https://github.com/Dan-Shields/League-OCR-HUD (`src/index.js`, `sectors.json`, `mask.png`)
- https://github.com/teovoinea/LoLOCR (`OCRSharp/Form1.cs`)
- https://github.com/QuinnDamerell/league-of-mixer-client
- https://github.com/bluestand-jp/OpenForestUI (`README.md`, `OpenForestUI/Common/Controllers/OcrGoldController.cs`, `OcrEnvController.cs`, `docs/README.md`, `build/stage-python.ps1`)
- https://github.com/RyeRaven/lol-broadcast-hud (`src/econ-ocr.js`, `tools/pixel-bars/econ_ocr.py`, `hp_bars.py`, `src/ocr-supervisor.js`, `ARCHITECTURE.md`)
- https://github.com/JamyH/farmy (`src/screen/digits.js`, `clock.js`, `ocr.js`, `src/screen/minimap.js`, `tools/digit-samples.js`, `README.md`)
- https://github.com/Loeraw/Wexi-LoL (`App/RiftCore/GameFrameRecognition.swift`, `MinimapRecognition.swift`, `README.md`)
- https://github.com/Nyx0ra/lol-aram-mayhem-hextech-helper (`main.py`, `requirements.txt`, `README.md`)
- https://github.com/newt714/LoLChatTranslator (`LoLChatTranslator/Services/OcrService.cs`, `OCR/ppocrv5_multilingual.py`, `Services/OcrTextFixer.cs`, `README.en.md`)
- https://github.com/floh22/LeagueBroadcast (README deprecated/Vanguard)
- https://github.com/RCVolus/league-prod-toolkit · https://github.com/RCVolus/lol-pick-ban-ui
- https://github.com/Maknee/LeagueMinimapDetectionOpenCV · https://github.com/jparedesDS/lol-map-tracking-object-detection
- https://github.com/TheJoeFin/Text-Grab
- https://github.com/valkia/aramgg_client
- https://github.com/valkia/aramhex
- Riot: https://developer.riotgames.com/docs/lol (Developer API Policy, Live Client Data API, Replay API) · https://www.riotgames.com/en/legal (Legal Jibber Jabber)
- CommunityDragon spectator assets: https://raw.communitydragon.org/latest/game/assets/ux/spectator/
- Tesseract data: https://github.com/tesseract-ocr/tessdata_best · https://github.com/tesseract-ocr/tessdata_fast · https://github.com/tesseract-ocr/tesstrain

### Giới hạn nghiên cứu (chưa xác minh)
- `ocr-poc/goldcap.py` của OpenForestUI không có trong tarball codeload (chỉ thấy mô tả trong README/`OcrGoldController.cs`) → ROI/preprocessing cụ thể của họ chưa xem.
- `web/read.js`, `model.js`, `train.py` của penguinwokrs không công khai → không thấy cách chuẩn hóa input CNN hay `scaleRect`.
- Điểm uy tín/sao thay đổi; `pushed_at` có thể phản ánh commit data/README chứ không phải code.
- Một số repo nhỏ chưa đọc toàn bộ (QuinnDamerell, jparedesDS, loLChatTranslator đầy đủ file), chỉ đọc phần liên quan OCR.
- Chưa chạy thử accuracy/benchmark vì không được cài/chạy app trong nhiệm vụ này; mọi con số accuracy là kỳ vọng, không phải đo.
