# 44 — Hộp thông báo và trang đọc chi tiết

Hoàn thiện và kiểm chứng 26/11/2026 theo ảnh LMS chủ dự án cung cấp. Giữ ReactJS/Node.js, màu và thành phần Project Design. Áp dụng cho sinh viên, giảng viên, chuyên gia và quản trị viên.

## Giao diện

- Chuông trên menu ngang mở hộp xem nhanh tối đa sáu thông báo mới nhất, huy hiệu tổng chưa đọc, loại cập nhật, thời gian tương đối và liên kết xem đầy đủ. Mở hộp không tự đánh dấu đã đọc.
- Đầu hộp có “Đánh dấu tất cả đã đọc” và nút tìm kiếm/bộ lọc; cuối hộp có “Xem tất cả”. Nút bộ lọc mở trang đầy đủ với bộ lọc đã bung, không giả lập cài đặt kênh email.
- Trang `/project-design/{vai-tro}/thong-bao` gồm danh sách bên trái, nội dung bên phải. `?notice=:id` cho phép tải lại/chia sẻ liên kết thông báo; người khác không đọc được nội dung. `?filters=1` mở tìm kiếm/bộ lọc.
- Chọn thông báo để đọc: tải nội dung bằng API riêng rồi đánh dấu chính thông báo đó đã đọc. Khi lọc chưa đọc, mục vừa đọc có thể rời danh sách nhưng nội dung đang đọc vẫn giữ. Xử lý lỗi ghi trạng thái bằng thông báo và nút thử lại.
- Tìm nội dung, trạng thái đọc, ngày nhận từ/đến, sắp xếp mới/cũ; lọc và đếm trước phân trang. Tổng chưa đọc độc lập bộ lọc. Thông báo trống/lỗi/đang tải và trang hết dữ liệu đều có hướng xử lý.
- Điện thoại hiển thị danh sách hoặc nội dung đã chọn, có nút quay lại; hộp chuông vừa màn hình. Escape đóng và trả focus về chuông, bấm ngoài/đổi trang đóng hộp. Tôn trọng giảm chuyển động.
- Nội dung trình bày từ bản ghi hiện có: tiêu đề, loại sự kiện, ngày nhận, trạng thái và liên kết hoạt động. Không tự dựng hạn nộp, nội dung người gửi hoặc kết quả học tập chưa được lưu. Liên kết “Đến hoạt động” mở màn gốc kiểm tra quyền hiện hành.

## Hợp đồng và quyền

Không thay schema 020, không tạo thêm dữ liệu Dev. Router hộp thư tách tại `backend/src/notifications/inbox.js`; tiếp tục dùng notificationUrl để chuẩn hóa liên kết an toàn theo các role được cấp.

| API /api/v1 | Quy tắc |
|---|---|
| GET /notifications | Giữ items/total/unread/filteredUnread/paging, thêm readThrough là mốc máy chủ khi tải danh sách |
| GET /notifications/:id | Chỉ người nhận; 404 cho ID không có hoặc thuộc tài khoản khác; đọc API không tự ghi trạng thái |
| POST /notifications/:id/read | Giữ thao tác idempotent và phạm vi người nhận; không thay timestamp đã đọc |
| POST /notifications/read-all | Body `{through: ISO UTC}` bắt buộc; chỉ đánh dấu bản ghi của người gọi có created_at <= through; trả updated, gọi lại không cập nhật thêm |

Mốc readThrough ngăn thông báo đến sau lúc mở danh sách bị đánh dấu ngầm. Server từ chối mốc sai/tương lai và trường ngoài hợp đồng; không nhận userId từ client. Cả hai thao tác ghi dùng session + CSRF; truy vấn tham số hóa và phản hồi dữ liệu riêng dùng no-store. Không xóa thông báo, không gửi thư khi đánh dấu đã đọc, không thay cấu hình SMTP hoặc nội dung outbox. Luồng Gmail thật vẫn chờ cấu hình SMTP của chủ dự án như docs/42.

## Kiểm chứng

- Build React/Node/MCP và check đạt, mã thoát 0. Unit frontend 28/28, backend 37/37; MCP smoke 11 tool, 2 prompt, 115 resource, review 103 file không có lỗi/cảnh báo.
- SQL integration Test đạt 127/127 theo hai đợt tuần tự 97 + 30, mã thoát 0. Riêng thông báo 3/3: lọc/phân trang, detail owner-only/ID sai/không tồn tại/liên kết bên ngoài và đọc idempotent; read-all đúng owner/cutoff, thông báo đến sau còn chưa đọc, payload và CSRF.
- Playwright trên API Test riêng, không scheduler/mailer: cả bốn vai trò đều mở chuông, xem chi tiết, tải lại deep-link, mở bộ lọc, đánh dấu đọc tất cả và Escape trả focus. Desktop 1440px và mobile 390px không tràn ngang; đã xem ảnh giao diện. Kiểm tra thêm lọc không có kết quả, ID không tồn tại và quay lại danh sách phục hồi được.
- Diff, UTF-8, JSON, mẫu thông tin nhạy cảm và liên kết tài liệu được kiểm tra trước commit; artifact, dữ liệu Test, storage, dependency và cấu hình cá nhân không vào commit.

Đây là kiểm chứng local Dev/Test, không xác nhận triển khai production hoặc Gmail đã đến hộp thư người nhận.
