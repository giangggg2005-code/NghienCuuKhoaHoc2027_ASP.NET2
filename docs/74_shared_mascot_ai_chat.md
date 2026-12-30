# 74 — Chatbot của nhân vật dùng chung với menu AI (30/12/2026)

Theo yêu cầu chủ dự án: bấm nhân vật hoặc nút **Mở trợ lý AI** phải mở chatbot
hoạt động được, dùng chung API với chức năng AI trên menu chính. Phạm vi sửa
chỉ frontend; không sửa backend-dotnet, hợp đồng API, quyền hoặc dependency.
Các thay đổi khác đang có trong worktree được giữ nguyên.

## Luồng dùng chung

Với sinh viên/giảng viên, khung từ nhân vật mặc định mở **Hỏi đáp học phần**,
dùng chính `AssistantChat`, `useAssistant` và `sendAssistantMessage` như
**Trợ lý AI → BT-AI-03 · Trợ lý hỏi đáp** trên menu chính:

- `POST /api/v1/ai/assistant/messages` với message, conversationId,
  contextPath và groupId/courseId hiện có.
- `GET /api/v1/ai/assistant/conversations` và
  `GET /api/v1/ai/assistant/conversations/:id` cho lịch sử.
- HTTP client chung vẫn gửi cookie phiên, CSRF và X-Project-Role hiện hành.
  Backend tự kiểm quyền/ngữ cảnh như trước; không mở quyền mới cho frontend.

Hai giao diện theo dõi cùng store phân biệt theo tài khoản + vai trò. Tin
nhắn, trạng thái đang gửi, lỗi, Canvas và mã hội thoại đồng bộ ngay. Nhân vật
cũng dùng chatbot chung khi đang đứng ở chính trang hỏi đáp, thay vì bị ép
chuyển sang API tổng hợp khác. Bong bóng cảnh báo ở trang hỏi đáp vẫn không
lặp lại.

Bản nháp ô soạn giữ trong store ở bộ nhớ, không lưu nội dung xuống browser
storage. Đóng/mở khung, chuyển màn hoặc mở Canvas giữ bản nháp; gửi lỗi khôi
phục câu hỏi kể cả khi component đã unmount trong lúc chờ. Mã hội thoại tiếp
tục lưu sessionStorage theo tài khoản/vai trò để tải lại lịch sử sau refresh.
Chủ động tạo/mở hội thoại khác thay bản nháp theo lựa chọn đó.

Trong khi đang tải/gửi, các nút gửi, tạo hội thoại và chọn lịch sử được khóa;
store cũng chặn lời gọi trùng để tránh ghi nhầm hội thoại khi hai giao diện
cùng mở. Trạng thái và focus khi mở chatbot lấy đúng ô soạn thực tế.

**Trợ lý tổng hợp** vẫn chọn được trong khung, giữ các chức năng báo cáo,
phỏng vấn, nhiệm vụ và API `/ai/messages` hiện có. Chuyên gia tiếp tục dùng
luồng tổng hợp giống trang AI chính của vai trò này; không gọi API BT-AI-03
vốn chỉ cấp cho sinh viên/giảng viên. Chế độ nhúng trong trang tổng hợp giữ
nguyên. Khung tổng hợp không tự tải ngầm khi đang dùng chế độ hỏi đáp.

## Tệp cập nhật

| Tệp | Nội dung |
| --- | --- |
| frontend/src/workspace/ai-assistant.tsx | Mặc định chatbot chung, cho phép tiếp tục ở trang AI, focus và trạng thái đúng luồng |
| frontend/src/features/ai/assistant/AssistantChat.tsx | Ô soạn dùng bản nháp chung, khóa gửi khi tải/chờ |
| frontend/src/features/ai/assistant/store.ts | Giữ bản nháp, khôi phục khi lỗi, chặn gửi/đổi hội thoại đồng thời |
| frontend/src/features/ai/assistant/AssistantDock.tsx | Cập nhật mô tả luồng và nhận diện trang để tránh lặp cảnh báo |
| frontend/src/features/ai/panels/ContextAssistantPanel.tsx | Khóa lựa chọn lịch sử khi đang tải/gửi |
| frontend/src/features/ai-interview/ai-conversation.tsx | Cho phép tạm ngừng tải hội thoại tổng hợp khi chưa dùng |
| frontend/src/features/ai-interview/companion-menu-layout.ts | Nút `…` ưu tiên đứng ngoài panel chat để không che tiêu đề |
| frontend/src/features/ai-interview/useCompanionQuickMenu.ts | Truyền hình học panel chat vào bộ định vị |
| frontend/test/companion-menu-layout.test.js | Kiểm tra nút menu tránh panel ở desktop/mobile |

Không thay ảnh hoặc CSS trong lượt này. Bộ sprite và menu ở [72](72_game_companion.md)
và [73](73_companion_quick_menu.md) vẫn dùng như trước.

## Kiểm chứng

- `npm run check:frontend`: TypeScript qua, 78/78 test qua.
- `npm run build:frontend`: thành công; vẫn có cảnh báo bundle >500kB.
- `npm run check:architecture`: 208 tệp, không vòng import.
- MCP review: 252 tệp, 0 lỗi; 31 cảnh báo ở phần khác như trước.
- API thật, tài khoản mẫu cục bộ đã có: 15 kiểm tra qua. Gửi câu hỏi từ nhân
  vật, đọc câu trả lời đã lưu bằng GET 200, chuyển sang BT-AI-03 thấy cùng
  lịch sử/bản nháp; gửi tiếp nhận POST 201 với cùng conversationId, role/CSRF
  và ngữ cảnh; câu trả lời đồng bộ về nhân vật; refresh khôi phục đúng lịch sử.
- Lượt đầu máy chủ trả `engine=rules`, `fallbackReason=AI_TIMEOUT`; lượt tiếp
  theo trả `engine=ollama`, mô hình qwen2.5:7b, không có fallback. Đây là bằng
  chứng chức năng hoạt động và cơ chế dự phòng hiện có; không bảo đảm độ trễ
  của mô hình ở mọi lượt.
- 26 kiểm tra browser riêng với API mô phỏng: Enter/Shift+Enter, trạng thái
  đang gửi đồng bộ, chặn gửi trùng, Canvas, đóng lúc đang chờ, khôi phục nháp
  khi lỗi, retry, refresh, tách role/tài khoản, 360/390px, reduced motion và
  giữ luồng chuyên gia; không có JavaScript page error trong các kịch bản này.
- Thêm 3 kiểm tra trên trang thật: nút menu không đè panel tại 1440/360/390px.

Phiên thật có lỗi GET notifications 500 ngoài phạm vi chatbot; không nhận
toàn workspace là không lỗi hoặc đã UAT. Không seed/reset DB, tạo tài khoản,
đổi mật khẩu hoặc gửi thư. Chỉ có các hội thoại kiểm tra qua chức năng được
giao; không sửa dữ liệu học thuật.

Script/ảnh/báo cáo `assistant-*` nằm trong output/playwright, được Git bỏ qua.
Tệp phiên đăng nhập dùng cho QA được xóa sau khi kiểm tra; không đưa cookie,
mật khẩu hoặc nội dung cấu hình cục bộ vào source.
