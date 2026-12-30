# 78 — Cáo đồng hành cinematic và toàn màn hình web (30/12/2026)

Thực hiện prompt Cinematic Interactive Companion và yêu cầu bổ sung bật/tắt toàn
màn hình web. Giữ React/TypeScript/CSS, token --pd-*, API/payload, các chức năng
AI hiện có và toàn bộ thay đổi khác trong worktree. Không thêm dependency hay
sửa backend-dotnet.

## Một nhân vật và một bộ điều khiển

- Chỉ một button nhân vật và một avatar cáo được mount qua portal dưới body.
  Chính button này di chuyển giữa nền trang, chat nổi, chat phóng lớn và trang
  AI nhúng. Không còn proxy cáo hoặc avatar cáo thứ hai tại điểm đến/menu/header.
- `useGameCompanion.ts` điều khiển chung bằng một rAF + deltaTime, ref và CSS
  variables: vật lý nền trang, đường đi viền chat, portal, bay, nhảy và VFX.
  React state chỉ phục vụ lựa chọn người dùng/trạng thái giao diện, không cập
  nhật từng frame. Bộ máy vật lý thuần trước đây vẫn được tái sử dụng.
- `PortalWarp.tsx` chỉ vẽ cổng và VFX, không vẽ nhân vật. Hook portal riêng cũ
  `usePortalWarp.ts` được thay thế bằng bộ điều khiển thống nhất.
- Chuỗi warp danh định 600ms; đo một lượt trở lại chat là **633ms**. Cổng xanh–vàng,
  frame chạy vào, thu nhỏ/mờ, xuất hiện kèm xoay nhẹ, tiếp đất co giãn, vòng sóng,
  ba tia sáng và bụi hai phía. Chat và ô nhập dùng được ngay, giữ hội thoại/bản nháp.
- Mở/đóng liên tiếp hủy chuỗi cũ, đặt đúng đích và hiện lại actor. Cleanup tab ẩn,
  reduced motion, resize và StrictMode không để sót cờ warp hoặc nhân vật ẩn.

## Đi viền, bay và tương tác

- Dùng getBoundingClientRect và ResizeObserver cho khung AI hiện tại. Khi có đủ
  khoảng trống desktop, đi đủ bốn cạnh; thân xoay theo cạnh và vòng qua góc bên
  ngoài để tránh nút điều khiển/ô nhập. Chat lớn dành khoảng trống quanh khung,
  nhân vật thu gọn còn 64px; chat nhỏ dùng 88px.
- Mobile 360/390px, trang AI nhúng hoặc màn hình thiếu chỗ dùng đoạn viền trên
  an toàn. Nếu đích không còn chỗ phía trên, header dành hàng trống cho nhân vật.
- Nghỉ 2–5 giây ở viền trên, có tư thế tựa chống cằm bằng ảnh đầu cáo hiện có và
  lớp SVG hai tay/ống tay áo. Không cần tạo ảnh hay frame mới.
- Nhảy chúc mừng/headpat là quỹ đạo trọng lực, không có lửa. Bấm đúp hoặc lệnh
  **Bay thử / Giày ma thuật** kích hoạt nhảy lấy đà rồi hai luồng năng lượng,
  hạt phía sau, lơ lửng và đáp xuống. Thả kéo ở cao có thể hãm bằng giày hoặc
  rơi tự do. Bóng tiếp xúc co/mờ theo độ cao.
- Kéo trái/phải đổi hướng theo deltaX mới nhất với ngưỡng 2px; nghiêng theo
  quán tính. Thả tay trở về mặt trước. Ánh nghiêng theo chuột giới hạn 3.5°,
  chỉ trên thiết bị có con trỏ chính xác. Pointermove không gọi setState.
- Một click mở/focus chat, hai click bay, ba click xoa đầu; phân biệt bằng cửa
  sổ 320ms. Kéo thả hủy click đang chờ. Bàn phím vẫn mở/focus chat ngay.
- Menu có mở AI, công tắc Tự do di chuyển, bay thử, về góc và thu nhỏ. Ghim/tắt
  chuyển động ngồi ở góc kể cả khi đang ở AI nhúng; bật lại dùng cổng về chat.
- Giữ lời chào theo giờ/tên/bốn role, một lần mỗi phiên; success/error/badge từ
  sự kiện thật, gợi ý theo route, headpat và ngủ/thức sau 180 giây. Trạng thái
  phản hồi AI thật luôn ưu tiên hơn phản ứng trang trí. Admin chỉ có tương tác
  frontend và không phát sinh quyền/gọi API AI mới.
- Wrapper/cổng/lửa/sóng/tia sáng không nhận pointer; chỉ hitbox, menu và nút đóng
  bubble nhận thao tác. Không transform ancestor của panel chat. Reduced motion,
  tab ẩn và công tắc tắt đều dừng hiệu ứng/chạy bay.

## Toàn màn hình web

- Thêm nút **Toàn màn hình web** trên header AppShell cho các giao diện dùng shell.
  Bấm lại **Thoát toàn màn hình web** hoặc dùng thao tác thoát của trình duyệt.
- Dùng Fullscreen API trên document.documentElement để bao gồm cả chat, menu
  và nhân vật portal dưới body. Đồng bộ fullscreenchange, giữ trạng thái nút
  chính xác khi thoát từ ngoài component; không thay thế nút mở rộng chat.
- Hỗ trợ nhánh WebKit khi có API. Trình duyệt không hỗ trợ thì nút bị vô hiệu
  với chú thích; khi từ chối yêu cầu, hiện thông báo và vẫn cho thử lại. Không
  gọi mạng hoặc đổi dữ liệu để vào toàn màn hình. Chỉ Chrome được kiểm thực tế.

## Tệp

| Tệp | Thay đổi |
| --- | --- |
| frontend/src/features/ai-interview/PortalWarp.tsx | Chỉ giữ cổng và VFX, bỏ mọi bản sao cáo |
| frontend/src/features/ai-interview/GameCompanion.tsx | Giày, hạt, hai tay chống cằm và bóng độc lập |
| frontend/src/features/ai-interview/portal-warp.css | Stage một actor, viền ngoài, portal/landing/jet/pose |
| frontend/src/features/ai-interview/CompanionQuickMenu.tsx | Lệnh bay, nhãn chuyển động, bỏ avatar cáo thứ hai |
| frontend/src/features/ai-interview/companion-quick-menu.css | Lớp menu đúng trên chat lớn |
| frontend/src/features/ai-interview/companion-speech.css | Bubble trên stage và chat lớn |
| frontend/src/workspace/ai-assistant.tsx | Giữ actor ngoài mọi nhánh portal của panel, nối bộ điều khiển/interaction |
| frontend/src/features/ai-interview/AiChatPanel.tsx | Dùng icon trong header, giữ một cáo |
| frontend/src/features/ai-interview/FloatingAiDock.tsx | Dùng icon cho launcher tương thích cũ |
| frontend/src/features/ai-interview/ProactiveAlertBubble.tsx | Icon trạng thái, không nhân đôi cáo |
| frontend/src/ui/FullscreenToggle.tsx | Mới: Fullscreen API và trạng thái/khôi phục lỗi |
| frontend/src/styles/fullscreen.css | Mới: nút và thông báo, token/accessibility |
| frontend/src/ui/AppShell.tsx | Đưa nút toàn màn hình lên header |

Helper .ts: `useGameCompanion.ts`, `cinematic-geometry.ts` (mới),
`useContextCompanion.ts` (bấm đúp), `useCompanionQuickMenu.ts` (vị trí chat thật).
Test mới: frontend/test/cinematic-geometry.test.js. Bộ geometry portal trước
giữ các kiểm tra giới hạn/timing đang có; không còn controller portal riêng.

Không thay đổi sáu file tại frontend/src/assets/mascot/:
mascot-idle.png, mascot-thinking.png, mascot-happy.png, mascot-alert.png,
mascot-locomotion.png và mascot-acrobatics.png. SVG hiệu ứng nằm trong component.

## Kiểm chứng

- `npm run check:frontend`: TypeScript sạch, **91/91 test qua**.
- `npm run build:frontend`: thành công, 0 lỗi; vẫn có cảnh báo bundle Workspace
  hơn 500kB (khoảng 584kB sau minify).
- `npm run check:architecture`: 216 tệp source, không vòng import.
- MCP review: 263 tệp, 0 lỗi, 34 cảnh báo heuristic.
- **99 kiểm tra Chrome qua**: 15 cinematic/fullscreen ban đầu; 9 tuần tra/nhúng;
  18 an toàn/drag/mobile; 41 ngữ cảnh + 4 hồi quy API/headpat cảm ứng; 7 header
  fullscreen thật; 5 ghim góc/bật lại/không phân thân. Khung lớn có 2.398 mẫu
  tuần tra, đủ bốn cạnh, không mẫu tràn viewport hay chồng vùng nhập/nút điều khiển.
- Header thật kiểm ở 1440px, 360px, 390px; vào/thoát native fullscreen, thoát
  ngoài component, từ chối và thử lại. Speech contrast sáng/tối >= 4.5:1.
- QA dùng component và callback thật, API mô phỏng riêng trong Chrome, clock
  riêng để đo ngủ/tuần tra. Không seed/reset hoặc ghi dữ liệu học thuật. Lỗi
  kết nối Socket bị chặn chủ động trong QA không phải JavaScript page error.
  Không nhận các kiểm tra này là nghiệm thu API/backend/thiết bị thật.

Script, ảnh và kết quả review cinematic-*/fullscreen-* nằm trong
output/playwright/ được Git bỏ qua; không thêm vào source hoặc commit.
