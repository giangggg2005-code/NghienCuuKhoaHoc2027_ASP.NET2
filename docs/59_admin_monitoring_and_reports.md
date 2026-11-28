# 59 — Giám sát hoạt động và báo cáo thống kê cho quản trị viên

## Phạm vi đã triển khai

Quản trị viên có trung tâm riêng tại `/project-design/quan-tri-vien/giam-sat-va-bao-cao`. Chức năng dùng số liệu thật từ SQL Server, không tạo dữ liệu minh họa và không thay đổi dữ liệu nghiệp vụ khi xem báo cáo.

Ba khu vực chính:

1. **Tổng quan:** trạng thái API/SQL, thời gian chạy API, bộ nhớ tiến trình, phiên còn hạn, các hàng đợi và ngoại lệ cần chú ý; biểu đồ hoạt động, tài khoản, nhiệm vụ và nhóm.
2. **Vận hành:** tài khoản, học phần/lớp học phần/ghi danh, nhóm, nhiệm vụ, bài nộp, cảnh báo tiến độ sớm, khảo sát, yêu cầu chuyên gia, email, thông báo và tệp tải lên.
3. **Nhật ký hoạt động:** lọc theo 7/30/90 ngày, phân hệ, từ khóa; phân trang; chỉ hiện người thực hiện, hành động, loại đối tượng, mã rút gọn và thời gian.

Trang hỗ trợ làm mới theo yêu cầu, đổi dạng biểu đồ, xem bảng số liệu và xuất CSV. Bộ lọc và bộ lọc nâng cao được thu gọn mặc định để giao diện không bị rối.

## Các chỉ số được tổng hợp

- Tài khoản: tổng, đang hoạt động, tạm khóa, tạo mới trong kỳ, số vai trò và phiên đăng nhập còn hạn.
- Học vụ: học phần, học kỳ, lớp học phần, lớp đang mở, ghi danh hiệu lực, yêu cầu ghi danh chờ xử lý.
- Nhóm và công việc: nhóm theo trạng thái duyệt, nhiệm vụ theo trạng thái, nhiệm vụ quá hạn, lượt gửi cảnh báo tiến độ sớm, báo cáo đã nộp/nộp trễ, bài nộp chờ duyệt.
- Khảo sát và chuyên gia: khảo sát theo trạng thái, số phản hồi hợp lệ trong kỳ, yêu cầu góp ý theo trạng thái và số yêu cầu hoàn tất.
- Vận hành thông báo: thông báo tạo mới/chưa đọc, email đang chờ/đã gửi/gửi lỗi, trạng thái cấu hình SMTP hoặc hộp thư thử nghiệm.
- An toàn tệp: tệp đang cách ly chờ kiểm tra và tệp bị từ chối trong kỳ.
- Audit: chuỗi thời gian theo ngày và các hành động xuất hiện nhiều nhất.

## Quyền riêng tư và phân quyền

- API `GET /api/v1/admin/monitoring` chỉ cho vai trò `admin`; role khác nhận `403`.
- Admin chỉ nhận số đếm tổng hợp. API không trả nội dung tin nhắn, nội dung tệp, câu trả lời khảo sát, nội dung góp ý/phỏng vấn, điểm chưa công bố, chi tiết JSON audit, mật khẩu hay dữ liệu phiên.
- Khảo sát ẩn danh chỉ được đếm phản hồi hợp lệ; không có dữ liệu giúp nối phản hồi với người trả lời.
- CSV tuân theo đúng dữ liệu đang hiển thị và có phòng vệ CSV formula injection.
- Tham số được allowlist bằng Zod; `days` chỉ nhận `7`, `30`, `90`; `pageSize` tối đa 50; tìm kiếm dùng mẫu LIKE đã escape.

## Hợp đồng API

`GET /api/v1/admin/monitoring?days=30&category=all&search=&page=1&pageSize=15`

Nhóm dữ liệu trả về:

- `system`, `summary`, `roleCounts`;
- `taskStates`, `groupStates`, `surveyStates`, `expertStates`, `mailStates`;
- `activityTrend`, `topActions`;
- cấu hình mail công khai đã loại bí mật;
- `activity` và `activityPage`.

Phản hồi đặt `Cache-Control: private, no-store` để tránh lưu báo cáo quản trị trong cache chia sẻ.

## Mã nguồn và kiểm chứng

- Backend: `backend/src/platform/monitoring.js`.
- Frontend: `frontend/src/workspace/admin-monitoring.tsx`.
- Giao diện: `frontend/src/styles/admin-monitoring.css`.
- URL/phân quyền: `shared/navigation.js` và `frontend/src/workspace/Workspace.tsx`.
- Kiểm thử route, quyền riêng tư, tham số và aggregate: `backend/test/integration/insights.test.js`.
- Kiểm thử canonical URL/role: `frontend/test/web-routes.test.js`.

Giới hạn vận hành: số liệu sức khỏe API và bộ nhớ phản ánh tiến trình Node.js đang phục vụ yêu cầu, không thay thế hệ thống quan sát hạ tầng nhiều máy như APM, metrics host hoặc cảnh báo trực ca.
