# 76 — Cáo đồng hành theo ngữ cảnh (30/12/2026)

Nâng cấp từ bộ sprite/game hiện có. Không sửa backend-dotnet, payload/API,
quyền, ảnh hoặc dependency. Giữ các thay đổi khác đang có trong worktree.

## Lời chào và bong bóng

- Đọc tên từ UserContext và vai trò hiện tại đã được Workspace kiểm tra.
  `new Date().getHours()` chia 5–11h sáng, 12–17h chiều, 18–21h tối,
  22–4h đêm muộn. Câu chữ riêng cho student/lecturer/expert/admin.
- Hiện lời chào khoảng 5 giây với nhún vui nhẹ bằng chính frame nhảy hiện có.
  Dùng khóa sessionStorage `pd.ai.greeted.<userId>` đã có; LoginPortal chỉ xóa
  khóa sau đăng nhập thành công, nên route/refresh/đổi vai trò không chào lại,
  nhưng phiên đăng nhập kế tiếp có thể chào. Storage bị chặn thì dùng bộ nhớ
  trang để tránh lặp trong lần mở hiện tại.
- Bong bóng portal dưới body: surface/ink/border/shadow từ --pd-*, mũi tên,
  close 36px, aria-live polite. Wrapper và phần chữ không nhận pointer; chỉ
  close nhận pointer. Định vị theo VisualViewport/mascot, tránh tràn bốn phía.
  Không transform ancestor của panel chat. Khi đang nhập form mobile, bubble
  tạm ẩn theo trạng thái tránh form sẵn có của bộ điều khiển.
- Tin chào/gợi ý tạm nhường chỗ cho chat/menu. Bong bóng cảnh báo cũ xuất
  hiện trở lại sau lời nhắn ngắn; không đánh dấu đã đọc/xóa dữ liệu để đổi vẻ
  ngoài nhân vật.

## Sự kiện frontend thật

`ui/companion-signals.ts` là kênh DOM event cục bộ, không gọi mạng.

- ActionForm/Command phát thành công sau callback async hoàn tất. Toast và
  các item ToastStack có tone=success cũng phát sự kiện. Không suy kết quả
  từ thao tác click, nội dung lỗi hoặc một request bất kỳ.
- HeaderNotifications và HeaderMessages dùng chính số chưa đọc đã tải cho
  badge. Snapshot đầu là mốc so sánh; chỉ tăng số mới nhắc. Không nhắc khi
  giữ nguyên/giảm số. Không thêm polling hoặc API; giữ các bộ tải hiện có.
- Chúc mừng có cooldown 7 giây và chống trùng ID; nhắc badge coalesced trong
  8 giây để tránh dồn nhiều lời nhắn cùng lúc. Thành công/lỗi nghiệp vụ không
  bị thay đổi bởi phần trình bày này.
- Tooltip/menu lấy gợi ý từ pathname nội bộ của phân hệ. Từ khóa tìm kiếm
  trong query không đổi phân hệ. Không sinh deadline, tiến độ hoặc dữ liệu giả.

## Xoa đầu, ngủ và ưu tiên

- Ba click/tap nhanh nhận headpat, icon tim/sao của kit và một nhịp nhảy thật
  bằng sprite. Một click chuột có cửa sổ 320ms để phân biệt; click bàn phím
  vẫn mở ngay. Kéo thả hủy click đang chờ để không mở nhầm chat.
- Sau 180.000ms không pointer/keydown/wheel, về góc dùng tư thế ngồi và zZz.
  Pointer hoặc phím đánh thức; timer được đặt lại cho lần ngủ tiếp theo.
- AI đang xử lý/có lỗi/cảnh báo phản hồi thật vẫn được ưu tiên như trước;
  chúc mừng một thao tác khác không che trạng thái AI đó. Cảnh báo tồn đọng
  tiếp tục không khóa đi dạo, theo [75](75_mascot_unread_warning_motion.md).
- Reduced motion, tab ẩn hoặc công tắc tự chạy nhảy tắt đều dừng hiệu ứng.
  Khi tắt công tắc, cả gaze/blink/SVG và transition nhân vật cũ cũng dừng.
  Lời nhắn vẫn có thể hiện tĩnh khi người dùng chủ động tương tác.
- Các loop vẫn dùng rAF + deltaTime/ref/CSS variables. Pointer activity chỉ
  cập nhật timestamp ref, không setState từng pointermove. Cleanup timer,
  listener, observer và rAF. Trở lại tab được tính là quay lại làm việc.

Quản trị có nhân vật và gợi ý trình bày cục bộ. Single-click/menu chỉ mở gợi
ý cho trang hiện tại; không gọi API AI hoặc cấp quyền học thuật mới. Các vai
trò khác giữ chatbot dùng chung theo [74](74_shared_mascot_ai_chat.md).
Chế độ AI nhúng hai cột giữ bố cục hiện có; lời chào chờ lúc nhân vật nổi xuất hiện.

## Tệp .tsx / .css

| Tệp | Nội dung |
| --- | --- |
| frontend/src/features/ai-interview/CompanionSpeechBubble.tsx | Mới: bubble theo vị trí thật, arrow, close và accessibility |
| frontend/src/features/ai-interview/companion-speech.css | Mới: bubble, tim/sao, zZz, reduced motion và màu token |
| frontend/src/features/ai-interview/GameCompanion.tsx | Lớp phản ứng và ngủ bằng icon kit, giữ sprite |
| frontend/src/features/ai-interview/InteractiveMascot.tsx | Tắt chuyển động của avatar theo tùy chọn |
| frontend/src/features/ai-interview/AiCompanionAvatar.tsx | Truyền tùy chọn motion, giữ API props cũ |
| frontend/src/features/ai-interview/CompanionQuickMenu.tsx | Gợi ý theo trang, CTA phù hợp admin và avatar tĩnh khi tắt |
| frontend/src/workspace/ai-assistant.tsx | Ghép context, lời chào, click/headpat, ngủ và ưu tiên trạng thái thật |
| frontend/src/workspace/Workspace.tsx | Cho admin dùng nhân vật frontend, truyền vai trò hiện tại |
| frontend/src/ui/Feedback.tsx | Sự kiện từ toast thành công |
| frontend/src/workspace/shared.tsx | Sự kiện từ form/lệnh async hoàn tất |
| frontend/src/workspace/header-menu.tsx | Theo dõi badge tin nhắn từ state đã có |
| frontend/src/workspace/notifications.tsx | Theo dõi badge thông báo từ state đã có |

Các helper .ts: `companion-context.ts`, `useContextCompanion.ts`,
`ui/companion-signals.ts`, cùng cập nhật `useGameCompanion.ts` và
`useMascotMotion.ts`. Test mới: frontend/test/companion-context.test.js.

## Kiểm chứng

- `npm run check:frontend`: TypeScript qua, 82/82 test qua, gồm các mốc giờ,
  bốn vai trò, session/refresh và gợi ý theo route.
- `npm run build:frontend`: thành công, 0 lỗi; cảnh báo bundle >500kB vẫn có.
- `npm run check:architecture`: 212 tệp, không vòng import.
- MCP review: 257 tệp, 0 lỗi, 34 cảnh báo (có heuristic kéo-thả vật lý, không
  đổi trạng thái nghiệp vụ).
- Chrome StrictMode: 41 kiểm tra qua, gồm lời chào 5 giây, session/refresh/
  route/tài khoản, headpat không mở chat hoặc gọi API, success/error, badge
  tăng/giữ/giảm, hai chu kỳ ngủ/thức với clock, reduced/hidden/off, admin,
  1440px/360px/390px và contrast chữ >=4.5:1 ở sáng/tối.
- Thêm 4 kiểm tra: kéo thả hủy click chờ, thành công không lấn AI đang xử lý,
  AI trả lời xong vẫn tiếp tục đi dạo và ba tap thật trong context cảm ứng
  kích hoạt headpat/nhảy mà không mở chat.

QA dùng component thật, callback và các hook badge thật với API mô phỏng
riêng trong browser. Clock chỉ giả lập thời gian ở phiên QA; không đợi thật
3 phút, không đổi đồng hồ máy chủ. Không seed/reset DB hoặc gửi thử tác vụ
học thuật. Script/ảnh `context-*` ở output/playwright được Git bỏ qua.
