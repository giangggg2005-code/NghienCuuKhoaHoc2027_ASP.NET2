# 60 — Ghi danh lớp học phần theo ba phương thức

## Phạm vi

Vai trò quản trị viên có một trung tâm ghi danh trong **Quản trị học vụ → Ghi danh**. Mọi thao tác đều chọn một lớp học phần cụ thể; lớp tiếp tục thuộc đúng một học phần và một học kỳ. Ba phương thức dùng chung chính sách tài khoản, vai trò, học phần tiên quyết và một lớp của cùng học phần trong cùng kỳ.

## Ba phương thức

### 1. Admin thêm từng tài khoản

- Chọn lớp học phần và vai trò `student` hoặc `lecturer`.
- Tìm tài khoản theo tên/email; danh sách chỉ lấy tài khoản đang hoạt động có vai trò phù hợp.
- Khi xác nhận, backend kiểm tra lại tài khoản, vai trò, trạng thái lớp, ghi danh trùng, suất học phần–học kỳ và học phần tiên quyết trong transaction.
- Ghi danh lại cùng lớp không tạo hàng trùng. Sinh viên bị chặn nếu đang học lớp khác của cùng học phần trong cùng kỳ hoặc chưa đạt học phần tiên quyết.

### 2. Admin nhập danh sách từ tệp

- Hỗ trợ `.xlsx`, `.docx`, `.csv`, `.txt`; tối đa 5 MB và 1.000 dòng nhận diện. Tệp `.xls`/`.doc` cũ phải được lưu lại thành định dạng Open XML.
- Máy chủ đọc tệp trong bộ nhớ, không lưu tệp nguồn. DOCX bị chặn truy cập tệp ngoài; XLSX chỉ được đọc dữ liệu ô, không thực thi công thức hay macro.
- Bộ đối chiếu cục bộ nhận diện các tiêu đề Email, MSSV, Mã sinh viên, Mã tài khoản và một số tên tương đương. Email được chuẩn hóa chữ thường; mã tài khoản được đối chiếu chính xác, không dùng so khớp mờ để đoán danh tính.
- Bảng xem trước phân loại từng dòng: đủ điều kiện, đã ghi danh, không tìm thấy, sai vai trò, tài khoản khóa, trùng trong tệp, mơ hồ, sai định dạng hoặc bị chặn bởi quy tắc học vụ.
- Admin chỉ xác nhận các dòng **đủ điều kiện**. Ngay trước khi ghi, backend kiểm tra lại toàn bộ điều kiện để chống thay đổi đồng thời; các dòng vừa thay đổi trạng thái được trả về riêng và không ghi danh.
- “Đối chiếu thông minh” là xử lý xác định tại máy chủ, không gửi danh sách tới dịch vụ AI bên ngoài và không tự quyết định với kết quả mơ hồ.

### 3. Sinh viên/giảng viên gửi yêu cầu

- Sinh viên hoặc giảng viên gửi yêu cầu ở trang lớp học phần đang mở; backend yêu cầu tài khoản có đúng vai trò.
- Admin xem hồ sơ gồm người gửi, email, vai trò, học phần, mã/tên lớp, học kỳ và thời điểm gửi.
- Duyệt yêu cầu sẽ kiểm tra lại điều kiện học vụ trong transaction. Từ chối bắt buộc có lý do tối thiểu 3 ký tự.
- Sau quyết định, người gửi nhận thông báo trong ứng dụng; hàng yêu cầu đã xử lý không thể xử lý lần hai.

## Giao diện

- Khung chọn lớp đặt trên cùng và dùng chung cho cách thêm từng người/nhập tệp.
- Ba thẻ phương thức cung cấp mô tả ngắn; tab đồng bộ cho điều hướng bàn phím và màn hình nhỏ.
- Bộ tìm tài khoản và chi tiết xử lý được thu gọn theo nhu cầu; bảng kết quả nhập tệp dùng cuộn ngang nội bộ, không làm tràn trang.
- Kết quả tệp có bốn khối tổng hợp cân đối, bảng giải thích từng dòng và thanh xác nhận rõ số tài khoản sẽ được ghi.
- Yêu cầu chờ duyệt trình bày dạng hồ sơ, tách thông tin người gửi, ngữ cảnh lớp và biểu mẫu quyết định.

## Hợp đồng API

Tất cả endpoint dưới `/api/v1`, cần session và CSRF cho thao tác ghi:

| Endpoint | Quyền | Mô tả |
|---|---|---|
| `POST /admin/courses/:id/enrollments` | Admin | Ghi danh một tài khoản theo `userId`, `role`. |
| `POST /academic/admin/classes/:id/enroll-bulk` | Admin | Hợp đồng email hàng loạt tương thích trước đây. |
| `POST /academic/admin/classes/:id/enrollment-import/preview` | Admin | Multipart `file`, `role`; đọc và đối chiếu, không ghi dữ liệu. |
| `POST /academic/admin/classes/:id/enrollment-import/commit` | Admin | JSON `userIds`, `role`; kiểm lại và ghi các tài khoản hợp lệ. |
| `POST /academic/classes/:id/enrollment-requests` | Student/Lecturer | Gửi yêu cầu ghi danh theo vai trò đang có. |
| `GET /academic/admin/enrollment-requests` | Admin | Danh sách yêu cầu Pending kèm học phần/lớp/học kỳ. |
| `POST /academic/admin/enrollment-requests/:id` | Admin | Duyệt hoặc từ chối kèm phản hồi. |

URL dùng `classes`; middleware tương thích ánh xạ về định danh `courses` đang lưu trong SQL. API xem trước đặt `Cache-Control: private, no-store`.

## An toàn và ngoại lệ

- Chỉ Admin truy cập nhập tệp, xem trước và xác nhận; role khác nhận `403` trước khi parser đọc tệp.
- Chặn tệp rỗng, phần mở rộng sai, chữ ký Open XML sai, văn bản nhị phân, tệp quá 5 MB, quá 1.000 dòng hoặc không có dữ liệu nhận diện.
- Không tự ghi danh tài khoản không tìm thấy, bị khóa, sai vai trò, mã bị trùng/mơ hồ, chưa đạt tiên quyết hoặc trùng học phần–học kỳ.
- Mọi ghi danh cuối cùng đi qua transaction và application lock hiện hành; audit chỉ lưu số lượng, vai trò và lớp, không lưu nội dung tệp.
- Dependency đọc XLSX/DOCX được khóa phiên bản trong `backend/package-lock.json`; `npm audit` phải không có lỗ hổng trước bàn giao.

## Mã và kiểm chứng

- Backend: `backend/src/academics/admin.js`, `enrollment-import.js`, `enrollment-policy.js`.
- Frontend: `frontend/src/workspace/academic-admin.tsx`, `frontend/src/styles/enrollment-admin.css`.
- Unit: parser CSV/XLSX/DOCX và từ chối định dạng cũ.
- Integration: Admin-only, xem trước khớp chính xác, trùng dòng, đã ghi danh, sai vai trò, tài khoản khóa, không tìm thấy, email sai; xác nhận/idempotency và lưu SQL.
- Bắt buộc chạy frontend typecheck/test/build, backend check, toàn bộ SQL integration, MCP review và kiểm tra trình duyệt desktop/mobile trước push.

### Kết quả tái kiểm chứng ngày 02/12/2026

- `npm run check:frontend`: 48/48 kiểm thử đạt.
- `npm run check:backend`: 42/42 kiểm thử đạt.
- `npm run build:frontend`: build Vite production thành công.
- `npm run test:integration`: 156/156 kiểm thử SQL Server trên `ProjectDesign2027_Test` đạt; không áp migration vào database Dev.
- Playwright desktop xác nhận đủ ba phương thức và dữ liệu yêu cầu chờ duyệt; viewport 390×844 không tràn ngang (`scrollWidth = 390`).
- MCP review: 125 file, 0 lỗi, 0 cảnh báo.
- `npm audit` sau khi khóa bản vá Engine.IO/`ws`: frontend 0 và backend 0 lỗ hổng.
