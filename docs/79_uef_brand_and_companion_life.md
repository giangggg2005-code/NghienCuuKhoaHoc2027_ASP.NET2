# 79 — Màu UEF, ảnh nền và cáo đồng hành (30/12/2026)

Thực hiện prompt hoàn thiện giao diện Đỏ–Xanh UEF và nâng cấp nhân vật đồng hành.
Giữ React/TypeScript/CSS, tài nguyên ảnh, API/payload, quyền và backend hiện có.
Không thêm dependency. Worktree có nhiều thay đổi từ trước; chỉ bổ sung vào phần
frontend liên quan, không commit/push hoặc hoàn tác các thay đổi đó.

## Giao diện và bố cục

- Token chung cho student/lecturer/expert/admin: navy `#0F2D5C`, blue `#1B499F`,
  crimson `#C8102E`. Nút chính đỏ với chữ trắng ở cả hai chế độ. Màu cảnh báo/lỗi
  tiếp tục có ý nghĩa và thông báo riêng.
- Giữ ảnh campus, ảnh đăng nhập và ảnh welcome. Ảnh nền cover/center, opacity 1,
  không filter blur, scrim navy 12–16% ở chế độ sáng. Chỉ card/panel/bảng/chat dùng
  kính cục bộ alpha 90%, blur 12px. Dark mode dùng kính navy, chữ sáng.
- Chat nhỏ cách mép phải/dưới 14px desktop, 12px mobile, cộng safe-area và bàn
  phím theo cơ chế hiện có. Giới hạn chiều cao chừa đủ cả header và đầu cáo.
- Mobile dùng hai hàng công cụ trong cùng một header; giữ tìm kiếm, chế độ sáng/
  tối, toàn màn hình, tin nhắn, chuông, tài khoản và menu ba chấm. Hai nút sáng/tối
  rút gọn thành icon có aria-label. Đồng hồ chỉ ẩn trên mobile.
- Chat mở rộng có dải trống riêng bên trong body, dưới vùng soạn và Canvas;
  cáo đi trên dải này, không đứng ngoài khung hoặc đè lên tin nhắn/ô nhập.
- Chỉ một button/actor cáo. Portal vẫn 600ms và chat dùng được ngay. Khi menu
  header mở, lớp cáo được cắt theo vùng menu, lời nhắn/điều khiển phụ nhường chỗ;
  không dời cáo xuống đè composer. Tìm kiếm header cũng được tính là vật cản.
- Speech bubble tối đa 260px, tính va chạm với viewport/header/menu/chat, giữ
  khoảng cách 12px. Wrapper và trang trí không bắt pointer; nút đóng vẫn thao tác được.
- Chống cằm dùng đầu ảnh sẵn có và SVG hai tay được chỉnh tỷ lệ/màu, có bóng tiếp
  xúc. Không cần thêm `mascot-chin-rest.png` hoặc thay nét vẽ của sprite.

## Phụ kiện, cấp độ và tương tác

- SVG kính cho trang báo cáo/chấm bài/tài liệu; Noel tháng 12, hoa tháng 1–2,
  kính râm tháng 5–7. Phụ kiện ẩn khi đang dùng góc nhìn ngang để tránh lệch mặt.
  Mũ tốt nghiệp mở khi kế hoạch nhóm đã tải có ít nhất một task không hủy và
  tất cả các task đó đạt progress 100. Đây chỉ là phụ kiện, không xác nhận điểm
  hoặc trạng thái tốt nghiệp học thuật; không gọi API bổ sung.
- LocalStorage theo tài khoản: `pd.companion.life:<userId>`, dùng chung khi đổi
  vai trò. Lưu XP, ngày nhận thưởng, dấu sự kiện/cooldown, màu năng lượng, âm thanh
  và phụ kiện đã mở; tài khoản anonymous không nhận XP. Dữ liệu hỏng được làm sạch.
- Vào web lần đầu ngày địa phương +10; gửi AI thành công +5; lưu/nộp thành công
  qua ActionForm/Command +10; headpat/chơi +2 với cooldown 5 giây còn giữ sau F5.
  Không cộng khi thao tác lỗi hoặc sự kiện trùng. Toast trang trí không cộng lần hai.
- Lv.1 dưới 50; Lv.2 từ 50 đến 149 có sao theo lửa và hào quang chân; Lv.3 từ 150
  có cổng vòng kép và danh hiệu Tinh linh UEF. Menu có tổng XP/thanh tiến độ gọn,
  lên cấp hiện lời chúc ngắn.
- Menu chọn năng lượng UEF/Gold/Cyber áp dụng cho cổng và giày; không đổi màu ảnh
  nhân vật. Chơi với cáo chỉ có trên fine pointer, đuổi chấm sáng và nhảy vồ.
- Scroll capture đưa xung quán tính vào rAF chung; input thật của cả hai kiểu chat
  kích hoạt nghiêng/nhún theo nhịp gõ. Không setState từng frame hoặc pointermove.
- Ghé thẻ warning/deadline một lần/lượt route, chỉ khi có khoảng trống đủ lớn
  bên cạnh và không lấn sidebar. Hết 6 giây quay về. Nếu thiếu chỗ thì bỏ qua.
- Badge tăng từ snapshot thật kích hoạt giày và phong bì: bay tới khu vực thông
  báo rồi quay về. Giữ ưu tiên processing/error thật, ngủ gật, lời chào và kéo thả.
- Web Audio tổng hợp bốn hiệu ứng gốc warp/jump/heart/levelup bằng oscillator,
  gain thấp; mặc định tắt. Chỉ mở AudioContext sau khi đã bật và có pointer/keyboard
  gesture thật. Tắt âm, reduced motion hoặc tab ẩn sẽ ngắt node/suspend context.
  Không tải audio hoặc phát nhạc từ ngoài.
- Giữ một bộ điều khiển rAF/ref/CSS variables cho di chuyển và hiệu ứng; dừng/cleanup
  listener, observer, timer, audio và rAF khi cần. Các lớp mới không tạo transform
  trên ancestor của panel fixed.

## File chính của lượt này

| Nhóm | File |
| --- | --- |
| Màu và bố cục | `frontend/src/styles/tokens.css`, `frontend/src/styles/ui.css`, `frontend/src/styles/uef-brand.css` |
| Ghép nhân vật | `frontend/src/workspace/ai-assistant.tsx` |
| Phụ kiện, menu, cổng | `frontend/src/features/ai-interview/CompanionAccessories.tsx`, `CompanionQuickMenu.tsx`, `PortalWarp.tsx`, `GameCompanion.tsx` |
| Hiệu ứng | `frontend/src/features/ai-interview/companion-extras.css`, `portal-warp.css` |
| Hành vi và vị trí | `frontend/src/features/ai-interview/useGameCompanion.ts`, `cinematic-geometry.ts`, `companion-obstacles.ts`, `companion-menu-layout.ts`, `useCompanionQuickMenu.ts`, `CompanionSpeechBubble.tsx` |
| XP/âm thanh/ngữ cảnh | `frontend/src/features/ai-interview/companion-life.ts`, `useCompanionLife.ts`, `useCompanionAudio.ts`, `useContextCompanion.ts` |
| Tín hiệu frontend thật | `frontend/src/ui/companion-signals.ts`, `frontend/src/workspace/shared.tsx`, `academic-group.tsx`, `frontend/src/features/ai/assistant/store.ts`, `frontend/src/features/ai-interview/ai-conversation.tsx` |
| Kiểm thử | `frontend/test/companion-life.test.js`, `cinematic-geometry.test.js`, `companion-menu-layout.test.js` |

Ảnh/sprite **giữ nguyên** tại `frontend/src/assets/mascot/`: `mascot-idle.png`,
`mascot-thinking.png`, `mascot-happy.png`, `mascot-alert.png`,
`mascot-locomotion.png`, `mascot-acrobatics.png`. Các ảnh `assets/studio/` được giữ.

## Kiểm chứng

- `npm run check:frontend`: TypeScript không lỗi, **96/96 test đạt**; có kiểm
  tra XP/cooldown/ngày/cấp, dải đi bên trong chat và né menu header.
- `npm run build:frontend`: thành công. Vite còn cảnh báo chunk Workspace vượt
  500kB; không phải lỗi build và chưa làm lại chiến lược chia bundle trong lượt này.
- `npm run check:architecture`: 221 file, không vòng import.
- MCP review: 270 file, 0 lỗi, 34 cảnh báo heuristic trên toàn frontend. Kết quả
  nằm ở `output/playwright/uef-mcp-review.json`; không coi số này là nghiệm thu nghiệp vụ.
- Chrome/Playwright: 78 kiểm tra qua các kịch bản UEF cơ bản, nâng cao, ngữ cảnh
  và bố cục cuối. Đã kiểm 1440/1366/360/390px, cả bốn vai trò, sáng/tối, một actor,
  chat nhỏ/lớn, header ba chấm khi chat vẫn mở, composer không bị đè, menu mobile,
  XP/persistence/headpat/levelup, phụ kiện, play, courier, typing, scroll, urgent
  anchor, reduced motion, AudioContext và toàn màn hình web.
- Kiểm handler visibility bằng mô phỏng `document.hidden`/visibilitychange trong
  trình duyệt QA; xác nhận rAF không còn ghi tọa độ và audio bị suspend. Đây không
  phải kiểm thử sleep/resume của hệ điều hành trên thiết bị thật.
- Mở riêng trang đăng nhập thật, không mock API/không đăng nhập: palette UEF và
  nút đỏ áp dụng đúng, không JavaScript page error. Link hỗ trợ và nhãn trên ảnh
  có nền kính cục bộ để tránh chữ chìm vào ảnh campus.
- Đo màu chữ nền thực tế: nút chính và menu CTA tối thiểu **5,88:1**; các mẫu chữ
  menu/chat/điều hướng đã đo đều ≥4,5:1 ở hai chế độ. Không tuyên bố audit mọi
  nội dung/trạng thái chưa có dữ liệu của toàn bộ ứng dụng.
- Các luồng UI dùng component thật với API được mô phỏng riêng trong hồ sơ Chrome
  QA; không seed/sửa SQL hoặc gửi dữ liệu học thuật. Kết quả này không đánh giá
  chất lượng mô hình AI, độ đúng của dữ liệu thật hoặc mọi quyền phía máy chủ.
- Ảnh và kịch bản kiểm tra nằm trong `output/playwright/uef-*` (artifact được ignore).
  Frontend `http://127.0.0.1:5173/project-design` và backend `/health` cổng 5080
  đều trả HTTP 200 khi kiểm tra. Giữ dịch vụ dev đang chạy.
