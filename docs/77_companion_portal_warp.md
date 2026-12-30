# 77 — Cổng dịch chuyển cho cáo đồng hành (30/12/2026)

Tiếp nối [76 — Đồng hành theo ngữ cảnh](76_context_aware_companion.md).
Giữ nguyên toàn bộ PNG/sprite sheet, dependency, API/payload và backend-dotnet.
Các thay đổi khác đang có của chủ dự án được giữ nguyên.

## Hành vi

- Mở/đóng chat nổi, mở rộng/thu gọn chat, đổi phân hệ hoặc chuyển sang trang AI
  hai cột đều có thể kích hoạt dịch chuyển từ vị trí thật hiện tại của cáo.
  Chuyển vai trò có lưu vị trí ngắn hạn để nối chuyển cảnh qua lần mount mới.
  Thay bộ lọc/từ khóa thông thường không tạo thêm cổng.
- Mở cổng nguồn **140ms**, chạy vào cổng và thu nhỏ/mờ **200ms**, xuất hiện ở
  cổng đích rồi tiếp đất co giãn **260ms**: tổng danh định **600ms**.
  Vòng năng lượng SVG đồng tâm và hạt sáng dùng màu token `--pd-*`.
- Frame chạy lấy từ `mascot-locomotion.png`, frame bật/tiếp đất lấy từ
  `mascot-acrobatics.png`. Các frame có background-position cố định, chỉ đổi
  opacity lớp frame ở 10fps. Không tạo hay sửa ảnh.
- Panel chat mở và ô nhập nhận focus ngay, độc lập với chuỗi hiệu ứng. Mở rộng
  vẫn dùng cùng hội thoại/bản nháp hiện có. Khi đã đến nơi, biểu cảm tiếp tục
  theo trạng thái AI thật.
- Chat nổi đặt chân cáo trên mép trên bên trái. Chat phóng to và AI hai cột
  dùng nhân vật neo qua portal dưới body; khi thiếu khoảng trống phía trên,
  header dành một khoảng an toàn, tránh tiêu đề và nút đóng. Bấm nhân vật neo
  đưa focus về đúng ô soạn chat.
- Thao tác mở/đóng tiếp theo trong lúc đang dịch chuyển hủy chuỗi cũ và đặt
  thẳng về đích mới. Resize, bàn phím mobile, tab ẩn, bật reduced motion hoặc
  tắt tự chạy nhảy cũng hủy/đặt đích an toàn, luôn hiện lại nhân vật.

## Kỹ thuật và khả năng tiếp cận

- Web Animations chỉ animate transform/opacity; rAF cập nhật frame bằng ref và
  data attribute, không setState từng frame. State React chỉ mở/kết thúc chuỗi.
  Timer, rAF, Animation, listener và observer đều cleanup.
- Lớp hiệu ứng và lớp bao không nhận pointer. Chỉ hitbox nhân vật nhận thao tác;
  nút neo là button chuẩn có aria-label và focus-visible. Bubble cũ vẫn chỉ cho
  nút đóng nhận pointer. Các khung chat không nằm dưới ancestor bị transform.
- Biên nguồn/cổng/đích theo VisualViewport, có khoảng đệm; có cập nhật khi resize,
  cuộn hoặc thay kích thước panel. Reduced motion và công tắc chuyển động tắt
  bỏ qua toàn bộ chuỗi, đặt ngay nhân vật tĩnh vào vị trí đích.
- Bộ điều khiển game tạm dừng trong lúc warp. Lời chào, bubble, menu và phản ứng
  ngữ cảnh nhường cảnh chuyển tiếp, sau đó trở lại hệ hành vi tại tài liệu 76.
  Thời gian ngủ được kiểm chứng bằng clock QA, không đổi đồng hồ máy chủ.

## Tệp tạo/sửa trong lần bổ sung portal

| Tệp | Thay đổi |
| --- | --- |
| `frontend/src/features/ai-interview/PortalWarp.tsx` | Mới: cổng SVG, lớp sprite đi/về, nhân vật neo cho chat lớn/nhúng |
| `frontend/src/features/ai-interview/portal-warp.css` | Mới: lớp hiệu ứng, vòng năng lượng, khung neo và reduced motion |
| `frontend/src/features/ai-interview/usePortalWarp.ts` | Mới: điều phối 600ms, vị trí, hủy an toàn và focus chat |
| `frontend/src/features/ai-interview/portal-warp-geometry.ts` | Mới: giới hạn viewport, tính cổng và vị trí chân cáo trên chat |
| `frontend/src/features/ai-interview/useGameCompanion.ts` | Tạm dừng vật lý khi warp, giữ các hành vi và dữ liệu game cũ |
| `frontend/src/workspace/ai-assistant.tsx` | Ghép portal với route, chế độ chat và ngữ cảnh hiện có |
| `frontend/src/features/ai/assistant/AssistantDock.tsx` | Khi phóng to, ưu tiên focus ô nhập thay vì nút đầu header |
| `frontend/test/portal-warp-geometry.test.js` | Kiểm tra thời lượng, neo chân, biên desktop/mobile/bàn phím |

Danh sách tệp của hệ ngữ cảnh, speech bubble, headpat, ngủ/thức và các sự kiện
frontend nằm tại tài liệu 76.

## Kiểm chứng

- `npm run check:frontend`: TypeScript qua, **86/86 test qua**, 0 lỗi.
- `npm run build:frontend`: thành công, 0 lỗi. Còn cảnh báo bundle lớn hơn
  500kB (Workspace khoảng 585kB sau minify).
- `npm run check:architecture`: 215 tệp, không vòng import.
- MCP review: 261 tệp, 0 lỗi, 35 cảnh báo heuristic.
- Chrome StrictMode: **33 kiểm tra portal qua**, thời gian đo khoảng **619ms**;
  gồm nhập liệu khi đang warp, cùng bản nháp, mở rộng/thu gọn, nguồn đúng vị trí,
  đích đúng mép chat, spam click, chuyển route, AI nhúng hai cột, khung AI chi tiết,
  1440px/360px/390px, resize, hidden, reduced motion và tắt chuyển động.
- Hồi quy ngữ cảnh: **41 kiểm tra qua** cho lời chào 5 giây, session/refresh/
  đổi vai trò/tài khoản, success/error, tăng/giữ/giảm badge, headpat, hai chu kỳ
  ngủ/thức, admin không gọi API AI, mobile, contrast sáng/tối và tắt chuyển động.
- Thêm **4 kiểm tra qua**: kéo thả hủy click chờ, toast thành công không lấn
  trạng thái AI đang xử lý, đi dạo trở lại sau phản hồi thật và ba tap trên
  thiết bị cảm ứng kích hoạt nhảy headpat mà không mở chat. Tổng **78 kiểm tra
  trình duyệt qua** cho portal và hệ đồng hành.

QA chạy component thật với API mô phỏng riêng trong Chrome; không seed/reset
hoặc ghi dữ liệu học thuật. Console có lỗi kết nối Socket bị chặn chủ động trong
QA, không có JavaScript page error ở hai bộ kiểm tra trên. Script/ảnh trong
`output/playwright/` được Git bỏ qua, không là source hoặc bằng chứng nghiệm thu
backend/API thật.
