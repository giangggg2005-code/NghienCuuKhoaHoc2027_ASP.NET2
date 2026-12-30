# 71 — Linh vật trợ lý AI tương tác (29/12/2026)

Nâng cấp đồng hành game tiếp theo: [72 — sprite và vật lý 2D](72_game_companion.md).

Phạm vi: hình ảnh, biểu cảm và chuyển động của trợ lý hiện có. Giữ nguyên
React/TypeScript/CSS, dependency, backend .NET, API/payload, session, quyền,
URL và năng lực AI. Các thay đổi có sẵn trong worktree được giữ nguyên.

## Thiết kế và tích hợp

- `features/ai-interview/InteractiveMascot.tsx`: robot học thuật SVG nguyên bản,
  đầu/thân/tay riêng, sổ mở, màn kính phản sáng, bóng tiếp xúc và hào quang.
  Mỗi instance có gradient/clip ID riêng bằng `useId`; màu lấy từ `--pd-*`.
- `AiCompanionAvatar.tsx` giữ các prop mood hiện có, chuyển sang nhân vật mới.
  `ready` ánh xạ về nghỉ, không suy thành vừa hoàn thành. Không có biểu tượng
  nghe/nhìn hoặc trạng thái âm thanh giả.
- `useMascotMotion.ts`: ánh nhìn có giới hạn, đầu nghiêng nhẹ, làm mượt bằng
  rAF và CSS variables; không setState theo pointermove. Vòng rAF tự kết thúc
  khi đến đích. Nháy mắt ngẫu nhiên 3–5 giây, cleanup timer/listener/observer.
- `useMascotFeedback.ts`: nghỉ → xử lý → hoàn thành 1,7 giây → nghỉ chỉ khi có
  phản hồi mới sau một lần gửi đã quan sát. Lỗi/cảnh báo thật có biểu cảm riêng;
  tải lịch sử không kích hoạt thành công. Rung cảnh báo một lần.
- `assistant/store.ts` bổ sung `useAssistantSnapshot`, đăng ký chỉ đọc, không
  restore hoặc gọi API. Linh vật vẫn cập nhật khi đóng panel trong lúc chờ trả
  lời của chế độ Hỏi đáp học phần. Luồng gọi API trong store được giữ nguyên.
- `workspace/ai-assistant.tsx`: nối biểu cảm với hội thoại tổng hợp, hội thoại
  học phần và các cảnh báo sẵn có; giữ nút button và aria-expanded/controls,
  tooltip, focus khi mở, Escape và trả focus khi đóng.
- `useAssistantDockMotion.ts`: đo panel bằng ResizeObserver, cập nhật viewport
  qua VisualViewport; nút neo cạnh tiêu đề khi mở và trở lại góc khi đóng.
  Panel giữ lại 220ms cho chuyển động đóng, có inert/aria-hidden trong lúc này.
- `workspace/ai-mascot.css` và `workspace/ai-assistant.css`: chỉ animate
  transform/opacity. Không transform dock fixed hoặc thêm transform ancestor.
  Mobile thu nhỏ linh vật; màn tin nhắn giữ khoảng tránh ô soạn.

Theo dõi chuột chỉ hoạt động khi hover/fine pointer. Tab ẩn hoặc nhân vật ngoài
viewport dừng chuyển động. Reduced motion tắt CSS và rAF/timer nháy mắt, giữ
biểu cảm tĩnh; focus có viền rõ, hỗ trợ forced-colors.

## Kiểm chứng

- `npm run check:frontend`: TypeScript và 63 kiểm thử qua.
- `npm run build:frontend`: qua; vẫn có cảnh báo bundle lớn hơn 500 kB.
- `npm run check:architecture`: 201 tệp, không vòng import.
- MCP smoke: qua. MCP review cuối: 243 tệp, 0 lỗi, 31 cảnh báo ở các tệp ngoài
  phạm vi linh vật; không có finding trong các tệp của đợt này.
- Chrome desktop 1440×900 và viewport mobile 360/390px: 26 kiểm tra qua,
  gồm gaze, trở về tâm, nháy mắt, ID riêng, focus, Escape, giữ bản nháp,
  processing/warning/error/complete, cả hai chế độ chat, đóng lúc đang xử lý,
  không tràn viewport và reduced motion.
- Thêm 5 kiểm tra qua: visibilitychange (mô phỏng tab ẩn/hiện), thiết bị cảm
  ứng mô phỏng không bật gaze, và tap mở panel. Đã xem ảnh nền sáng/tối.

Kiểm tra trình duyệt dùng component thật và phản hồi API mô phỏng trong phiên
Playwright riêng. Backend 5080 không chạy; đây không phải kiểm chứng AI/Ollama,
SQL, xác thực hay thiết bị cảm ứng vật lý. Chrome hạn chế kết nối WebSocket
cục bộ của Vite/Socket.IO; những lỗi kết nối của môi trường kiểm thử không
được tính thành bằng chứng realtime đã hoạt động.

Script QA, báo cáo MCP và ảnh minh chứng ở `output/playwright/` (Git bỏ qua),
không đưa mock vào workspace thật. Ảnh chính: `mascot-expressions.png`,
`mascot-expressions-dark.png`, `mascot-desktop-open.png`,
`mascot-mobile-360.png`, `mascot-mobile-390.png`.

## Cập nhật ngoại hình cáo chibi — 30/12/2026

Theo yêu cầu mới, thay hình robot bằng chính sprite sheet cáo chibi 2×2 đã tạo
trong cuộc hội thoại. Dùng imagegen ở chế độ chỉnh ảnh để tách nền, sau đó cắt
và căn bốn PNG RGBA 768×768 vào `frontend/src/assets/mascot/`. Giữ đủ tai, đuôi,
chân, ngôi sao và dấu chấm than; lông trắng là foreground, không bị xóa.

`InteractiveMascot.tsx` giữ hệ tọa độ SVG và hook `useMascotMotion` nguyên vẹn,
dùng các PNG theo mapping idle → idle, processing → thinking, complete → happy,
warning/error → alert. Bốn lớp ảnh được preload/decode dùng chung và giữ mounted;
chuyển lớp bằng opacity. Ảnh giữ tỷ lệ, bóng tiếp xúc vẫn là SVG riêng bên dưới.
Ánh nhìn biểu hiện bằng nghiêng/dịch nhẹ cả sprite; không dựng thêm mắt giả trên
ảnh raster. Các luồng API, state machine và cơ chế neo/mở/đóng chat không đổi.

Kiểm chứng: `check:frontend` (63/63), `build:frontend`, `check:architecture` qua;
MCP 0 lỗi, 31 cảnh báo ở các phần ngoài phạm vi như trước. Build vẫn có cảnh báo
chunk >500 kB. Thêm 16 kiểm tra trình duyệt qua về alpha, giữ lông trắng, căn giữa,
padding, mapping, preload, ánh nhìn, bóng, bản nháp, mobile 360/390 và reduced motion.
Các thử nghiệm chat vẫn dùng phản hồi API mô phỏng, không là nghiệm thu backend.
Ảnh minh chứng tại `output/playwright/fox-expressions.png`,
`fox-expressions-dark.png`, `fox-mobile-360.png`, `fox-mobile-390.png`.
