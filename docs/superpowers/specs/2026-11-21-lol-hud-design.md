# Đặc tả khung HUD HTML cho giải cộng đồng LMHT

**Trạng thái:** Bản 0.2, chờ người dùng duyệt tài liệu. Tự rà ngày 26/11/2026; các bổ sung sau buổi phỏng vấn là đề xuất để xem lại, không phải quyết định mới đã được người dùng xác nhận. Mốc thử chưa được kiểm chứng bằng phần mềm hoặc trận thật. Phạm vi hiện tại là nghiên cứu và thiết kế khung.

**Thay đổi trong lần tự rà:** làm rõ thời hạn dữ liệu khi tải lại hoặc mất nguồn; phân biệt số không đổi với bộ thu bị ngừng; chặn dữ liệu lẫn ván và lịch sử sai khi tua lùi; thống nhất cách đếm mẫu nghiệm thu. Giữ bố cục B, OCR kết hợp tọa độ/dò mốc và draft nhập tay.

**Cập nhật 15/12/2026:** bỏ cảnh Chờ khỏi HUD HTML vì vMix đã có màn chờ GTZIP riêng. Bộ trang còn năm cảnh: Cấm chọn, Trong trận, Tạm dừng, Giữa ván, Tổng kết.

## 1. Mục đích và phạm vi

Thiết kế bộ đồ họa HTML 1920 × 1080 cho các giải LMHT tự tổ chức và có ê-kíp 3–4 người. Ưu tiên khung đọc dữ liệu Spectator real time trước, dùng bố cục trung tính. Giữ cấu trúc dùng được giữa nhiều mùa và thay KV (logo, font, màu, nền) mà không thay logic trận, nguồn dữ liệu hoặc cấu hình OCR.

- **Trong phạm vi:** đọc Spectator, trạng thái trận, cấm/chọn nhập tay, bảng kỹ thuật và năm trang HTML riêng cho vMix.
- **Ngoài phạm vi:** thiết kế KV hoàn thiện; đổi phần mềm sản xuất; camera, cắt/phát highlight, vận chuyển video và phát đa nền tảng. Không yêu cầu CasparCG, OBS, GRID hay Riot Live Client Data API để khung vận hành.
- **Phân vai:** observer điều khiển camera và lo highlight; kỹ thuật lo OCR, đăng ký ván, draft, tỷ số và kết quả; người phụ trách vMix chọn các trang đồ họa để lên sóng, có người dự phòng khi cần. Hệ thống HUD không tự chuyển cảnh vMix.

## 2. Các cảnh và bố cục

Một URL chỉ dựng một cảnh. vMix nạp bằng Web Browser input ở 1920 × 1080. Cảnh đặt trên hình trận dùng nền trong suốt; cảnh toàn màn hình cho phép thay nền theo mùa. Dữ liệu vận hành và thông báo lỗi kỹ thuật không hiện trên trang phát.

| Trang HTML | Bố cục và thông tin |
| --- | --- |
| `/hud/draft` — Cấm chọn | Hai cột đội, năm ô pick và các ô ban mỗi bên, đánh dấu lượt hiện tại. Tách hàng tướng không khả dụng do Fearless khỏi lượt cấm của ván. Tên đội, tỷ số series và số ván nằm trên. |
| `/hud/live` — Trong trận | **Bố cục B:** thanh tỷ số trên cùng; mục tiêu ở ngay dưới; bảng 10 tuyển thủ mặc định hiện ở đáy, có thể ẩn; minimap gốc giữ ở góc phải dưới. Thanh tỷ số và bảng tuyển thủ cùng căn theo tâm khung; bảng đủ hẹp để chừa dải minimap bên phải. Thẻ sự kiện/so sánh chỉ hiện khi có tín hiệu phù hợp và đủ dữ liệu; giữ trung tâm hình cho diễn biến. |
| `/hud/pause` — Tạm dừng | Thông báo ngắn trên hình trận. Đồng hồ trên HUD chỉ phản ánh thời gian game được xác nhận; không tự đếm khi trận đang dừng. |
| `/hud/break` — Giữa ván | Tên hai đội, tỷ số series đã xác nhận và thông tin về ván tiếp theo khi có. |
| `/hud/result` — Tổng kết | Kết quả được kỹ thuật xác nhận, tỷ số và các thống kê chốt cuối ván có nguồn đáng tin. Trường chưa có bỏ khỏi tổng kết. |

Bố cục B là lựa chọn trong [bản phác](../../../wireframe-hud.html). Vị trí cụ thể cần đối chiếu với hình observer để không che minimap, thông báo hạ gục hoặc vùng giao tranh quan trọng. Trên hình do máy observer gửi, kiểm tra thanh tỷ số và bảng tuyển thủ gốc không chồng hoặc lặp với HTML; chỉ thay thiết lập ở máy hình phát, không tắt những bảng máy kỹ thuật đang đọc. Vị trí các ô OCR xác định theo hình máy kỹ thuật, riêng với các ô đầu ra. Giữa ván và tổng kết không phụ thuộc vào việc máy OCR còn đang trong game.

## 3. Khung kỹ thuật và luồng dữ liệu

1. **Thu hình trên máy kỹ thuật.** Kỹ thuật chọn cửa sổ Spectator 1920 × 1080. Hệ thống đọc khung liên tục; không cần chụp tay. Giữ các bảng cần đọc hiện ở máy này; góc camera và cài đặt UI được lưu theo hồ sơ từng máy/patch. Trang HUD không cần quyền thu hình máy master. Mỗi khung thu có mã và thời điểm nhận; bộ đọc không tái sử dụng khung đã xử lý để gia hạn độ mới. Một số liệu không đổi vẫn hợp lệ nếu vừa được đọc lại trên khung mới và mốc đúng. Nếu bộ thu không giao khung mới, tất cả trường live theo quy tắc hết hạn. Khung mới giống hệt khung cũ không đủ để kết luận game bị treo: có thể đang pause; bảng kỹ thuật phải cho thấy tình trạng nguồn để người vận hành kiểm tra.
2. **Định vị vùng đọc.** Hồ sơ ở 1920 × 1080 dùng SVG đánh dấu các ô theo cặp PNG/clip gốc. Khi vận hành, thử tọa độ từ hồ sơ trước và kiểm tra mốc giao diện. Nếu mốc không khớp, tự tìm lại theo từng cụm (thanh tỷ số, bảng tuyển thủ, cụm mục tiêu) bằng mốc ảnh. Chỉ áp vị trí mới cho cả cụm sau khi các mốc và vị trí tương đối xác nhận được; không khớp chắc thì báo mất cụm. Bảng kỹ thuật xem được vùng cắt, dấu mốc và trạng thái từng vùng.
3. **Bộ đọc tách riêng.** OCR dành cho chữ/số; nhận dạng ảnh dành cho icon. Giá trị ứng viên được kiểm tra theo kiểu (ví dụ `mm:ss`, số nguyên, ký hiệu vàng rút gọn), kiểm tra giá trị bất hợp lý theo trường và xác nhận lại nếu nghi đọc nhầm. Không tự sửa kết quả OCR thành một con số phỏng đoán. Chưa khóa thư viện trước khi so sánh trên clip mẫu.
4. **Trạng thái dùng chung.** Gắn dữ liệu với ID series, ID ván và bên xanh/đỏ của ván; định danh đội độc lập với bên thi đấu để không đảo logo hay điểm khi đổi bên. Mỗi cập nhật mang revision và với trường live có thời điểm quan sát, thời gian trong ván nếu đọc được, nguồn, độ tin cậy và tình trạng còn mới/giữ tạm/ẩn. Tách kết quả đã xác nhận và metadata nhập tay khỏi trạng thái OCR. Lưu trạng thái series, draft và kết quả đã xác nhận để khôi phục khi mở lại.
5. **Trang kỹ thuật và trang phát.** Một dịch vụ LAN phục vụ các trang phát chỉ đọc và trang kỹ thuật có quyền chỉnh sửa. Mỗi trang phát lấy trạng thái hiện tại khi mở rồi nhận cập nhật; reconnect lấy lại toàn bộ trạng thái mới nhất trước khi áp cập nhật tiếp. Bỏ dữ liệu thuộc ván cũ hoặc revision cũ. Khi vừa mở lại, trường live để ẩn cho tới khi nhận snapshot xác nhận series, ván và phiên chạy hiện tại; không dựng lại số live từ cache trình duyệt. Dịch vụ khởi động lại giữ đội/draft/kết quả đã lưu, nhưng phải đọc và xác nhận nguồn mới trước khi phát số live. Không cần Internet để tải trang và các ảnh, font đã chuẩn bị cho giải.

### Nguồn theo nhóm trường

| Nhóm | Nguồn và quy tắc công bố |
| --- | --- |
| Tên/logo đội, roster, bên thi đấu, tỷ số series, ván, kết quả | Kỹ thuật nhập. Đổi bên chỉ thay ghép đội theo ván; điểm và logo vẫn theo đúng ID đội. |
| Đồng hồ, mạng hạ gục, trụ, vàng, mục tiêu | Chữ/số từ vùng Spectator gốc hoặc nhận dạng ảnh nếu UI dùng icon. Nếu nguồn hiển thị vàng rút gọn, giữ độ chính xác gốc. Ưu tiên nhóm này cho bài thử đầu. |
| Tướng, trang bị, phép bổ trợ, cấp, K/D/A, CS, hồi sinh, hồi chiêu | Thu tối đa các ô thực sự xuất hiện và đạt tiêu chí đọc; trang bị, tướng, phép dùng nhận dạng icon, các trường số dùng OCR. Hồi chiêu hoặc trạng thái icon mờ cần mẫu thật; không tự điền nếu nguồn chỉ cho biết trạng thái mà không có số giây. |
| Chênh lệch vàng, đồ thị vàng, power play, thông báo theo sự kiện | Giá trị dẫn xuất từ các quan sát đủ tin cậy, có cùng trục thời gian trong ván. Chỉ bật từng tính năng khi có đủ đầu vào; nếu thiếu mốc Baron hoặc thiếu chuỗi vàng thì không công bố số power play. Sát thương giao tranh và dữ liệu khác ngoài vùng đọc chỉ hiện khi có nguồn được xác thực. |
| Tài sản hình ảnh | Lấy ảnh tướng, trang bị, phép từ Data Dragon theo patch; tra cứu mục tiêu và icon Spectator từ CommunityDragon, đối chiếu với crop thật và điều kiện sử dụng trước khi phát. KV mùa tách khỏi bộ mẫu nhận diện icon. |

## 4. Luồng vận hành cấm chọn và tổ chức series

- Mở series, nhập đội/roster, thể thức và luật cấm chọn. Tạo ván với bên xanh/đỏ đã xác nhận. Bảng điều khiển đi theo thứ tự ban/pick cấu hình theo luật giải. Mỗi lần xác nhận, trang phát cập nhật và thao tác nhập chuyển sang lượt đầu tiên chưa hoàn tất. Khi sửa ô trước, các lượt khác được giữ nguyên và tool trở về lượt đầu tiên chưa hoàn tất. Nếu sửa làm phát sinh xung đột, cảnh báo để kỹ thuật xử lý trước khi xác nhận bản draft.
- **Tiêu chuẩn:** chỉ áp dụng các lượt cấm/chọn theo ván. **Fearless:** các tướng được pick ở ván trước đã xác nhận hợp lệ bị khóa cho cả hai đội trong các ván sau; một ban riêng không làm tướng bị khóa xuyên ván. Ván hủy/remake không cộng vào lịch sử trừ khi kỹ thuật xác nhận ván được tính theo thể lệ. Bắt đầu series mới xóa danh sách Fearless của series trước. Việc xác nhận ván hoặc kết quả phải chống cộng lặp khi bấm lại.
- Khi bắt đầu ván, trạng thái live được đặt lại để không trộn dữ liệu giữa các ván. Khi kết thúc, kỹ thuật xác nhận/đính chính kết quả và cập nhật điểm series. Trang tổng kết chỉ lấy ảnh chụp trạng thái tin cậy của đúng ván và metadata đã xác nhận; không tiếp tục đọc dữ liệu cho ván đã chốt.

## 5. Lỗi và hành vi trên sóng

| Tình huống | Xử lý |
| --- | --- |
| Một ô OCR bị che hoặc không chắc | Giữ giá trị đáng tin cuối tối đa 2 giây từ quan sát hợp lệ cuối; nếu vẫn lỗi, ẩn đúng ô và báo kỹ thuật. Giá trị 0 đọc hợp lệ vẫn hiện; ô chưa đọc không phải 0. |
| Mất cửa sổ, mất cụm bảng hoặc sai cấu hình | Đánh dấu các vùng bị ảnh hưởng; thử tìm lại dấu mốc. Không cập nhật vùng trước khi xác thực. Tên/logo và tỷ số nhập tay vẫn hiện nếu cùng đúng ván/series. |
| Đứt kết nối HTML | Cập nhật trạng thái mang thời gian hiệu lực còn lại của từng ô. Trang phát tiếp tục trừ từ thời điểm nhận; tải lại hoặc nhận lại cùng một giá trị cũ không cấp thêm 2 giây. Khi nối lại, dùng trạng thái hiện tại; không phát lại popup cũ. |
| Sang ván/series mới hoặc remake | Trang đang kết nối xóa ngay dữ liệu live khi nhận trạng thái ván mới, kể cả khi còn trong khoảng giữ tạm. Trang mất kết nối không thể biết ván vừa đổi: phải tự hết hạn live trong tối đa 2 giây từ quan sát hợp lệ cuối; khi nối lại nhận ván hiện tại trước khi hiển thị. Chỉ cộng Fearless sau xác nhận ván hợp lệ. |
| Đồng hồ game bị tua lùi hoặc nhảy thời gian | Xác nhận bằng nhiều khung và mốc thay vì một kết quả OCR đơn lẻ. Khi xác nhận dòng thời gian đã đổi, ẩn thẻ sự kiện, bỏ các điểm dẫn xuất không còn hợp lệ và yêu cầu kỹ thuật xác nhận tiếp tục cùng ván hay tạo ván mới. Không tự thêm mạng, mục tiêu hoặc lịch sử Fearless từ việc xem lại đoạn cũ. |
| Dừng trận | Kỹ thuật chọn trang pause trong vMix. Không dùng đồng hồ tường để chạy tiếp đồng hồ game. Khi tiếp tục, chỉ công bố dữ liệu live mới được xác nhận. |
| Hai phiên Spectator lệch nhau | So đồng hồ và một sự kiện thấy được trên cả hai nguồn khi chạy thử, rồi kiểm tra lại sau khi kết nối lại. Nếu HUD đi trước hình phát đến mức lộ diễn biến, ẩn các trường live bị ảnh hưởng và thẻ sự kiện cho đến khi ê-kíp xác nhận đã khớp; tên đội và tỷ số series vẫn hiện. Số đo xử lý OCR không thay thế phép đo độ lệch này. |

## 6. Nghiệm thu trước khi đưa lên sóng

**Hồ sơ kiểm thử:** dùng SVG/PNG gốc để căn ô, clip Spectator gắn nhãn theo timestamp và một ván custom Spectator trực tiếp. [Hướng dẫn chuẩn bị mẫu và checklist](../../../research/lol-hud-12-mau-va-checklist-ocr.md) mô tả cách ghi. Nếu chưa có mẫu thật cho một biểu tượng hoặc một trường, khung vẫn có thể thử bằng dữ liệu mẫu, nhưng trường đó mặc định tắt khi lên sóng. Chỉ công bố khả năng đọc sau khi thử trên đúng cấu hình.

- **OCR cơ bản:** với từng trường đủ mẫu của nhóm đồng hồ, mạng, trụ, vàng và mục tiêu, ít nhất **99%** giá trị đã công bố phải đúng so với nhãn, và ít nhất **95%** mẫu hợp lệ phải đọc ra đúng khi bảng hiện rõ. Bộ nhãn và mốc lấy mẫu phải được chốt trước khi chạy như mô tả trong checklist. Tính riêng từng trường, không gộp đồng hồ thay đổi liên tục với mục tiêu hiếm đổi để che sai số. Báo số đúng, số sai, số bị từ chối và tổng mẫu; ô giữ tạm không tính là lần đọc mới. Mọi thay đổi bỏ lỡ hoặc giá trị phát sai giữa hai mốc lấy mẫu phải được ghi riêng; không chỉ chọn những thời điểm tool đã đọc thành công.
- **Độ trễ cập nhật:** đo từ lúc thay đổi nhìn được trên màn hình máy OCR đến lúc xuất hiện trên trang HTML, đo trên các thay đổi nhận diện được; **P95 ≤ 1 giây**. Thay đổi bị bỏ lỡ được tính vào độ phủ, không loại khỏi đánh giá tổng thể. Độ lệch với hình observer là kiểm tra riêng.
- **Khôi phục:** thử một cụm bảng xê dịch, bị che rồi trở lại; bộ thu ngừng giao khung; tắt/mở cửa sổ; đổi ván; reload trang, khởi động lại dịch vụ và ngắt kết nối. Kiểm tra thêm số không đổi trên các khung mới, trạng thái pause và trường hợp tua lùi nguồn quan sát. Chỉ vùng đã xác nhận mới được đọc, tối đa **2 giây** giữ giá trị đáng tin cuối. Trang đang kết nối xóa dữ liệu ván cũ khi áp dụng đổi ván; trang mất kết nối hết hạn live rồi chỉ hiện lại sau khi xác nhận ván hiện tại. Icon chưa đủ mẫu hoặc chưa đạt mốc thử thì không bật trên sóng.
- **Draft và series:** nhập trọn một ván tiêu chuẩn và một series Fearless; thử sửa ô cũ, đổi bên, ván remake, bấm xác nhận lần hai, mở lại và bắt đầu series mới. Không đổi nhầm đội hoặc cộng nhầm tướng/điểm. Kiểm tra tương ứng trên trang phát và bảng kỹ thuật.
- **Năm cảnh vMix:** mở đủ URL ở 1920 × 1080 bằng Browser Input. Trong bố cục B, bảng 10 tuyển thủ mặc định hiện và kỹ thuật có thể ẩn; minimap không bị che. Kiểm tra nền trong suốt của cảnh đè hình, tên tiếng Việt dài, logo thay được và cấu hình KV thứ hai không thay vị trí đọc OCR. Chuyển cảnh không làm mất draft hoặc tỷ số đã xác nhận.

Các mốc trên là mục tiêu thử đã chọn để có số liệu trao đổi, có thể điều chỉnh cùng ê-kíp sau khi xem mẫu thực tế. Việc chốt đặc tả không xác nhận đã đạt mốc.

## 7. Tài liệu tham chiếu

- [Ghi nhận phỏng vấn](../../../brief-phong-van.md) · [Mục lục nghiên cứu HUD](../../../research/lol-hud-00-muc-luc.md).
- [vMix Web Browser](https://www.vmix.com/help29/WebBrowser.html) · [LHM: cấu hình OCR Spectator](https://guide.lhm.gg/docs/lhm-basics/games-configurations/league-of-legends/) · [Microsoft: thu hình cửa sổ](https://learn.microsoft.com/en-us/windows/apps/develop/media-authoring-processing/screen-capture).
- [Data Dragon](https://developer.riotgames.com/docs/lol#data-dragon) · [CommunityDragon: cấu trúc tài sản](https://raw.githubusercontent.com/CommunityDragon/Docs/refs/heads/master/assets.md) · [Riot: quy tắc Fearless Draft trong mùa 2025](https://www.leagueoflegends.com/ar-ae/news/esports/fearless-draft-takes-over-2025/).
