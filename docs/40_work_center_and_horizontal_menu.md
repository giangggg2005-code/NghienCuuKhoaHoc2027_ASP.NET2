# 40 — Tổng quan công việc, checklist AI và menu ngang

**Điều hướng đã thay đổi 26/11/2026:** Bố trí menu ngang hai hàng trong tài liệu này được thay bằng [một header và phân định chức năng](49_single_header_and_navigation_ownership.md). Giữ các luồng nghiệp vụ/cảnh báo/checklist bên dưới.

Cập nhật 21/11/2026 theo ảnh tham khảo chủ dự án. Giữ ReactJS/Node.js/SQL Server, bốn role và URL theo vai trò. Đây là tính năng sản phẩm, không phải quy định chính thức của UEF.

## Giao diện

- Tổng quan sinh viên: lời chào, nhắc việc hôm nay (quá hạn, đến hạn, 7 ngày tiếp theo, nhắc hẹn nhóm), biểu đồ vòng/thanh/cột theo trạng thái, việc cần làm, công việc ghim và trợ lý checklist. Chọn 7/30 ngày gần đây kèm các việc tương lai hoặc toàn bộ; tối đa 12 việc ưu tiên mỗi mục. Bộ lọc chạy trước giới hạn, không lọc một trang của mục khác. Ghim hiển thị độc lập khoảng lọc, tối đa 20 việc riêng.
- Tùy chỉnh cho phép ẩn/hiện khung nhắc việc trong phiên trang; không hứa lưu tùy chỉnh qua đăng nhập. Theo dõi học phần/báo cáo/khảo sát có khung mở khi cần. Giảng viên/chuyên gia/admin giữ dashboard đúng phạm vi hiện hành.
- Menu ngang trên cùng ở workspace của cả bốn role lấy từ cùng danh mục quyền với sidebar. Có thương hiệu, tìm chức năng, thông báo, hồ sơ và đăng xuất; màn nhỏ cuộn menu theo chiều ngang. Sidebar vẫn thu gọn/mở được. Không tạo nút chức năng không có luồng thật hoặc thêm role/URL mới.
- Checklist xuất hiện tại tổng quan và chi tiết nhiệm vụ. Chỉ người được giao xem checklist của chính mình; các đồng thực hiện có checklist riêng. Có gợi ý, sửa đề xuất trước thêm, thêm tay, sửa/xóa bước và đánh dấu hoàn thành. Không suy tiến độ/điểm từ số bước; cơ chế nhận/nộp/duyệt công việc giữ nguyên.

## AI và dữ liệu

`pd-checklist-nb-1` là Naive Bayes cục bộ với 30 câu huấn luyện cố định cho khảo sát, thiết kế, lập trình, kiểm thử, báo cáo và nghiên cứu. Từ dữ liệu nhiệm vụ mà người dùng có quyền, mô hình chọn bộ bước mẫu được biên soạn; nội dung lạ hoặc điểm thấp dùng các bước chung. Không phải LLM, không sinh tên người, hạn chót, điểm hoặc trích dẫn và không gửi dữ liệu ra dịch vụ ngoài. UI nêu rõ gợi ý có thể thiếu/sai và cần người dùng chỉnh, xác nhận trước lưu. Không tự lưu hay tự giao việc sau khi lấy đề xuất.

Migration 018: task_checklist_items có owner/version, task_checklist_commands có clientId/hash chống gửi trùng, task_personal_pins có khóa theo user/task. Tối đa 30 bước, 300 ký tự/bước, 20 bước/lượt thêm; thêm trùng không tạo lại. Checklist chỉ đọc khi người dùng đã nộp việc, task PendingReview/Completed/Cancelled hoặc học phần đóng; enrollment/membership bị thu hồi mất quyền. Không tự seed Dev.

## Hợp đồng API

Session, role-context và CSRF theo hệ thống hiện có; đường dẫn có tiền tố /api/v1.

| API | Hành vi |
|---|---|
| GET /work-center?days=7/30/0 | student; số đếm đầy đủ, các danh sách ưu tiên theo mục, việc ghim và nhắc hẹn hôm nay; ngày theo Asia/Ho_Chi_Minh |
| PUT /tasks/:id/personal-pin | {pinned}; chỉ assignee, không sửa trạng thái nhiệm vụ |
| GET /tasks/:id/checklist | {items,writable} của chính người được giao |
| POST /tasks/:id/checklist/suggest | {} trả model/loại/điểm/items/requiresReview, không ghi; giới hạn 30 lượt/phút |
| POST /tasks/:id/checklist | {clientId,items:string[]}; transaction và hash, replay không nhân bản |
| PATCH /tasks/:id/checklist/:itemId | {version,label,checked}; không sửa mục của người khác |
| DELETE /tasks/:id/checklist/:itemId | {version}; xóa bước cá nhân |

Ngoài scope 404; CSRF/role 403; trạng thái/version/replay khác nội dung 409; validation/quota 422; giới hạn gọi AI 429. Checklist không được dùng để chấm điểm hay tính lại bảng đóng góp.

## Kiểm chứng

Bổ sung unit cho mô hình và tích hợp SQL/HTTP cho dashboard, lọc trước giới hạn, pin idempotent, quyền người nhận, riêng tư giữa đồng thực hiện, đề xuất không ghi dữ liệu, thêm đồng thời, stale/version và chặn sau nộp/khóa học phần. Build frontend/backend/MCP đạt; unit frontend 23/23 và backend 34/34, tích hợp 113/113. Browser kiểm tra menu đúng role, đề xuất và chỉnh checklist trước lưu, đánh dấu bước, ghim việc, khoảng lọc, ẩn/hiện nhắc việc và menu mobile 390px không tràn ngang. MCP smoke 11 tool/2 prompt/105 resource, review 95 file, 0 lỗi/0 cảnh báo. Kiểm tra bản Dev bằng cả bốn vai trò admin/lecturer/expert/student: menu đúng vai trò; ô nhập chat trên mobile vẫn nằm trong viewport theo chiều cao thanh ngang thực tế. Ảnh/log kiểm thử lưu cục bộ ở output/playwright, không commit.
