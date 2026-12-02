# 62 — Quản lý nhóm chat theo mẫu Zalo (ghim, ghi chú, bình chọn, đổi tên, ảnh đại diện)

Ngày: 30/11/2026 · Phạm vi: frontend React/Vite/TypeScript + backend Node.js · Schema 024 · Không đổi stack.

## 1. Yêu cầu được chủ dự án nêu

Từ bảy ảnh tham khảo (Zalo) và phần mô tả đi kèm, nhóm chat phải có:

| Yêu cầu | Nơi hiện thực |
| --- | --- |
| Bỏ ghim một mục thì mất ghi chú của mục đó; mục đang ghim kế tiếp được đẩy lên hiển thị | `PUT /polls/:id/pin` + `chat_notes.poll_id`; `zalo-poll-card.tsx` |
| Bấm nút ghi chú / ghim / bình chọn thì mở khung "Bảng tin nhóm" đúng như ảnh | `group-board-modal.tsx` (tabs Tất cả / Tin ghim / Ghi chú / Bình chọn) |
| "Quản lý nhóm" nằm trong cụm nút chức năng trên cùng; chỉ trưởng nhóm được tick | `GroupManageDialog` trong `group-dialogs.tsx`; `PATCH /groups/:id/chat-settings` |
| Ghim hội thoại đưa nhóm lên đầu danh sách, có biểu tượng ghim ở khung tóm tắt | `PATCH /groups/:id/chat-preferences`; `.live-conversation--pinned` |
| Dưới Ảnh / Tệp / Liên kết có Thiết lập bảo mật, Xoá lịch sử trò chuyện, Rời nhóm | `group-info-panel.tsx` |
| Tên nhóm có biểu tượng cây bút → khung đổi tên | `PATCH /groups/:id/chat-name`; `GroupRenameDialog` |
| Bấm ảnh đại diện nhóm → khung thông tin nhóm giữa màn hình (đổi ảnh, đổi tên, rời nhóm, quản lý, ảnh/video) | `PUT /groups/:id/chat-avatar`; `GroupProfileModal` |

## 2. Schema 024 — `backend/migrations/024_zalo_group_chat_management.sql`

Nối tiếp 023; không sửa migration đã áp dụng.

| Thay đổi | Mục đích |
| --- | --- |
| `project_groups.avatar_id` (+ index duy nhất có điều kiện) | Ảnh đại diện nhóm, trỏ tới `attachments` đã quét Clean |
| `chat_settings.members_can_manage_polls` | Quyền tạo bình chọn cho thành viên |
| `chat_settings.members_can_edit_info` | Quyền đổi tên/ảnh nhóm cho thành viên |
| `polls.pin_note` | Ghi chú đi kèm khi ghim bình chọn, lưu trên máy chủ để mọi thành viên thấy cùng |
| `chat_messages.cleared_at` (+ index) | Xoá lịch sử trò chuyện: ẩn tin cũ, **không** xoá dữ liệu học thuật |
| `chat_notes.poll_id` (+ index có điều kiện) | Truy vết ghi chú theo bình chọn; bỏ ghim sẽ gỡ hẳn ghi chú |

Lưu ý kỹ thuật: trong SQL Server, `CREATE INDEX` trên cột vừa `ALTER TABLE ADD` phải chạy ở batch riêng (bọc `EXEC(N'...')`) vì trình biên dịch kiểm tra toàn bộ batch trước khi `ALTER TABLE` có hiệu lực. Migration chạy trong một transaction nên phải dùng `EXEC` thay vì `GO`.

## 3. Hợp đồng API

| Endpoint | Quyền | Ghi chú |
| --- | --- | --- |
| `PATCH /groups/:id/chat-name` | trưởng nhóm, nhóm ≠ Archived | `{ name, version? }`; `version` tuỳ chọn để chặn ghi đè |
| `PUT /groups/:id/chat-avatar` | trưởng nhóm, nhóm ≠ Archived | `{ avatarId }` — PNG/JPEG, Clean, ≤ 5 MB, thuộc người gọi |
| `POST /groups/:id/chat-history/clear` | trưởng nhóm, nhóm ≠ Archived | `{ beforeMessageId? }`; trả `{ ok, cleared }` |
| `PUT /polls/:id/pin` | trưởng nhóm (đã có sẵn) | `{ pinned, note? }` — `note` tối đa 500 ký tự |
| `PATCH /groups/:id/chat-settings` | trưởng nhóm | `membersCanSend`, `membersCanPin`, `membersCanNote`, `membersCanManagePolls?`, `membersCanEditInfo?`, `version` |
| `PATCH /groups/:id/chat-preferences` | thành viên | `{ muted, pinned }` — ảnh hưởng riêng tài khoản |

Hai quyền mới (`membersCanManagePolls`, `membersCanEditInfo`) là **tuỳ chọn** trong lược đồ. Client cũ chỉ gửi ba quyền gốc vẫn được chấp nhận; quyền không gửi kèm giữ nguyên giá trị đang lưu. Nhờ vậy, một thành viên gửi yêu cầu không đủ quyền nhận **403** (không phải 422 do kiểm tra lược đồ chạy trước kiểm tra quyền).

## 4. Quy tắc nghiệp vụ giữ nguyên

- **Quyền**: trưởng nhóm luôn có mọi quyền. Thành viên chỉ ghim/bình chọn/đổi thông tin khi quyền tương ứng được bật trong `chat_settings` và học phần còn mở.
- **Bỏ ghim bình chọn**: xoá `polls.pin_note`, huỷ (`cancelled_at`) ghi chú đi kèm và xoá hẳn bản ghi `chat_notes` có `poll_id` tương ứng. Ghi chú của bình chọn đang ghim khác **không** bị ảnh hưởng và được đẩy lên đầu hàng đợi — đúng yêu cầu "bỏ ghim thì mất note của mục đó và đẩy note khác hiện lên nếu có".
- **Xoá lịch sử trò chuyện**: đánh dấu `cleared_at` cho tin cũ; xoá ghim tin nhắn; huỷ ghi chú độc lập (`poll_id IS NULL`). Ghi chú gắn với bình chọn được giữ vì gắn với đối tượng học thuật. Bài nộp, chấm điểm và nhật ký kiểm toán **không** bị ảnh hưởng.
- **Ảnh đại diện nhóm**: tệp do thành viên tải lên, phải ở trạng thái Clean, đúng MIME `image/png`/`image/jpeg`, ≤ 5 MB và thuộc tài khoản gọi; liên kết bằng `bindAttachment(..., "group-avatar", groupId)`.
- **Ghim hội thoại**: thuộc phạm vi tài khoản (`chat_preferences`), chỉ ảnh hưởng danh sách của người ghim.

## 5. Giao diện

| Thành phần | Đường dẫn | Vai trò |
| --- | --- | --- |
| `GroupBoardModal` | `frontend/src/workspace/group-board-modal.tsx` | Khung "Bảng tin nhóm": 4 tab, danh sách ghim/ghi chú/bình chọn, soạn ghi chú |
| `GroupManageDialog` | `frontend/src/workspace/group-dialogs.tsx` | Khung "Quản lý nhóm": 5 quyền thành viên + ghim cuộc trò chuyện |
| `GroupRenameDialog` | `frontend/src/workspace/group-dialogs.tsx` | Khung "Đổi tên nhóm" |
| `GroupSecurityDialog` | `frontend/src/workspace/group-dialogs.tsx` | Khung "Thiết lập bảo mật": từ xóa, chặn chia sẻ, ẩn trò chuyện, báo xấu, xoá lịch sử |
| `GroupProfileModal` | `frontend/src/workspace/group-dialogs.tsx` | Khung "Thông tin nhóm" giữa màn hình: ảnh đại diện, tên, thành viên, ảnh/video, lối tắt |
| `GroupInfoPanel` | `frontend/src/workspace/group-info-panel.tsx` | Bảng thông tin nhóm: cụm nút nhanh, thành viên, ảnh/tệp/liên kết, vùng nguy hiểm |
| `ZaloPollCard` | `frontend/src/workspace/zalo-poll-card.tsx` | Thẻ bình chọn kiểu Zalo, ghi chú ghim đọc từ `poll.pinNote` |
| `zalo-chat.css` | `frontend/src/styles/zalo-chat.css` | Toàn bộ khung, badge, nút, hiệu ứng |

Mọi màu dùng token `--pd-*`; mọi chuyển động tắt hoàn toàn khi `prefers-reduced-motion: reduce`.

## 6. Kiểm chứng

- `npm run check:backend` — 42/42 đạt.
- `npm run check:frontend` — 48/48 đạt.
- `npm run test:integration` — 156/156 đạt (cần migration trên `ProjectDesign2027_Test`).
- Kiểm thử trình duyệt (tài khoản trưởng nhóm `sanlb24@uef.edu.vn`, nhóm "Giải pháp hỗ trợ học tập"):
  - Bỏ ghim bình chọn → `polls.pin_note` rỗng, ghi chú tương ứng bị xoá khỏi `chat_notes`, ghi chú của bình chọn còn ghim vẫn hiện và được đẩy lên.
  - Ghim hội thoại → nhóm lên đầu danh sách, hàng có `live-conversation--pinned` và badge `live-conversation__pin`.
  - Toggling `membersCanEditInfo` → `GET /groups/:id/chat-settings` trả `membersCanEditInfo: true`.
  - Đổi tên nhóm, đổi ảnh đại diện, xoá lịch sử (52 tin bị ẩn) đều trả 200 và cập nhật giao diện.
  - Bình chọn không ghim không hiện dòng ghi chú trong thẻ bình chọn.

### Tái kiểm chứng ngày 02/12/2026

- Bộ kiểm thử tích hợp đầy đủ đạt 156/156, gồm ACL thành viên/ngoài nhóm/Admin, bình chọn, ghim, ghi chú, tìm kiếm, xoá lịch sử, realtime và vòng đời học phần.
- MCP review đạt 125 file, 0 lỗi, 0 cảnh báo; kết quả bình chọn chỉ hiển thị tổng số người đã bỏ phiếu, không ghép tên tài khoản vào thống kê ẩn danh.
- Frontend typecheck và 48/48 kiểm thử đạt; build Vite production thành công.
