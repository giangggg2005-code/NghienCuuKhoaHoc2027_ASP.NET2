# Học phần, lớp học phần và học kỳ — 26/11/2026

## Yêu cầu đã xác nhận

Một học phần có thể được mở thành một hoặc nhiều lớp học phần. Các lớp của cùng học phần có thể mở trong cùng hoặc khác học kỳ; mỗi lớp thuộc đúng một học phần và đúng một học kỳ. Không gắn học kỳ cố định vào danh mục học phần.

Cấu trúc hiện hành: **Học phần → Lớp học phần → Nhóm → Hoạt động/nhiệm vụ**; **Học kỳ → Lớp học phần**. Ví dụ Project Design 2 (mã PD2) có lớp PD2-261-B01 trong học kỳ 1 và PD2-262-B01 trong học kỳ 2. Đây là mô hình theo yêu cầu chủ dự án, không khẳng định cách đặt mã chính thức của UEF.

```mermaid
erDiagram
    HOC_PHAN ||--o{ LOP_HOC_PHAN : "được mở thành"
    HOC_KY ||--o{ LOP_HOC_PHAN : "tổ chức trong"
    LOP_HOC_PHAN ||--o{ NHOM : "có"
    NHOM ||--o{ HOAT_DONG_NHIEM_VU : "thực hiện"
```

## Dữ liệu và chuyển đổi

Migration **022_subjects_and_course_classes.sql** thêm academic_subjects (id, code, name, description, credits tùy chọn, active, version, created_at, deleted_at). Bảng courses hiện có tiếp tục lưu **lớp học phần** để giữ nguyên các ID đã được ghi danh/nhóm/điểm/thông báo tham chiếu. Thêm subject_id bắt buộc với FK đến danh mục; semester_id được đổi thành bắt buộc, vẫn FK đến semesters. Chỉ mục theo subject_id/semester_id hỗ trợ tra cứu lớp.

Các lớp cũ giữ nguyên ID, nhóm, người dùng, nhiệm vụ, bài nộp, điểm, mật khẩu và tệp. Migration nhận diện Project Design 1/2/3 qua tên/mã đã có và gom thành danh mục tương ứng. Các tên khác thành học phần riêng để tránh gộp nhầm. Lớp thiếu học kỳ được gắn học kỳ hiện có bao phủ ngày học/ngày tạo; trường hợp không có khung tương ứng được đưa vào học kỳ bổ sung bao phủ hồ sơ đang có. Không suy điểm hay ngày nộp mới, không reset/seed Dev. Ngày học còn thiếu vẫn hiện “Chưa cấu hình” và cần admin hoàn thiện trước khi mở khóa.

Code/name của lớp là thông tin lớp, subjectCode/subjectName là thông tin học phần. Code học phần và code lớp độc lập; code lớp tiếp tục duy nhất toàn hệ thống, kể cả lớp đã xóa, để giữ liên kết/lịch sử rõ ràng. Sĩ số nhóm và một suất nhóm Project hiệu lực áp dụng **theo lớp**. Từ migration 023, sinh viên chỉ được ghi danh một lớp của cùng học phần trong cùng kỳ; cùng học phần ở kỳ khác vẫn được phép. Xem [quy tắc học kỳ, tiên quyết và ghi danh](53_term_prerequisites_and_enrollment_rules.md).

## Quyền và nghiệp vụ

- Admin quản lý ba danh mục riêng: học phần, học kỳ, lớp học phần; mở lớp phải chọn cả học phần và học kỳ, cấu hình thời gian/tỷ trọng/mốc trong học kỳ. Ghi danh và phân giảng viên theo lớp, không theo danh mục học phần.
- Sinh viên xem các học phần có lớp đã ghi danh, chọn học phần rồi lọc lớp theo học kỳ/năm học; có thể tìm lớp đang mở và gửi yêu cầu ghi danh lớp. Nhóm lớp, ban cán sự, nhóm đề tài/cộng tác đều thuộc lớp đã chọn.
- Giảng viên xem và vận hành các lớp được phân công; duyệt nhóm/đề tài, giao mốc, nhận bài và chấm điểm trong đúng lớp. Hai lớp cùng học phần không tự chia sẻ quyền.
- Chuyên gia chỉ nhận ngữ cảnh học phần/lớp/học kỳ của yêu cầu góp ý đã có quyền xem; không vì được mời mà có quyền truy cập danh sách lớp, bài nộp, điểm hoặc chat. Admin kỹ thuật không tự có quyền giảng viên.
- “Việc của tôi”, lịch, bảng nhóm, tổng quan/báo cáo, ghi danh tài khoản và lựa chọn nhóm dùng ID lớp. Các danh sách phân biệt mã lớp, tên học phần và học kỳ; số học phần và số lớp trong thống kê quản trị là hai đại lượng riêng.
- Không đổi học phần/học kỳ của lớp đã bắt đầu hoặc đã có ghi danh/nhóm, kể cả lịch sử. Lớp mới chưa có hồ sơ được chỉnh đúng version và khung thời gian. Không xóa học phần đã từng mở lớp; dùng ngừng mở lớp mới. Ngừng mở mới không tự khóa các lớp đang vận hành.
- Các ràng buộc cũ về phiên/CSRF, quyền theo enrollment, dữ liệu khảo sát ẩn danh tổng hợp, tệp Clean/50 MB, snapshot bài nộp/điểm và bảo vệ SMTP tiếp tục áp dụng theo lớp.

## API

Tất cả endpoint dưới /api/v1:

- GET/POST /academic/admin/subjects; GET/PATCH/DELETE /academic/admin/subjects/:id, version bắt buộc khi sửa/xóa; GET /academic/admin/subject-options cho bộ chọn danh mục.
- GET /academic/subjects?mode=mine|open, tìm kiếm/phân trang; GET /academic/subjects/:id trả các lớp trong phạm vi mine hoặc metadata lớp đang mở. Không trả thành viên/nhóm/điểm của lớp chưa ghi danh.
- GET /classes trả lớp đã ghi danh theo role đang chọn; admin được danh mục kỹ thuật.
- GET/POST /academic/admin/classes và GET/PATCH/DELETE /academic/admin/classes/:id; bộ lọc /academic/admin/catalog/classes có subjectId, semesterId, năm học, thời gian, trạng thái, ghi danh và lịch sử xóa. Tạo lớp mới bắt buộc subjectId và semesterId.
- GET /academic/classes/:id và các endpoint lớp /topics, /milestones, /enrollment-requests; /academic/admin/classes/:id/enroll-bulk và /enrollments dùng cùng ID lớp.

Các endpoint courses cũ còn là alias tương thích cho **lớp**, không phải danh mục học phần. Payload courseId trong group/task/dashboard cũ vẫn là ID lớp; subjectId mới chỉ dùng để nhận diện/lọc danh mục, không cấp quyền thay enrollment. Các lệnh tạo classes mới yêu cầu rõ parent; chỉ endpoint courses cũ hỗ trợ tạo/tìm danh mục theo tên để không phá client cũ. Không dùng alias cũ trong giao diện mới.

## Giao diện và đường dẫn

ReactJS/Node.js/SQL Server tiếp tục là stack bắt buộc. Quản trị có Học phần, Học kỳ, Lớp học phần và Ghi danh riêng; dùng FilterPanel, form/chi tiết và kiểm version. Trang học phần có danh sách lớp theo học kỳ/năm học và lối mở lớp mới. Trang lớp hiển thị liên kết về học phần và giữ các phần nhóm, đề tài, nhiệm vụ, bài nộp, đóng góp, điểm.

Canonical dùng /project-design/{vai-tro}/hoc-vu/hoc-phan/:subjectId cho học phần, /hoc-vu/lop-hoc-phan/:classId/{muc} cho lớp. Quản trị dùng /quan-tri-hoc-vu/hoc-phan và /quan-tri-hoc-vu/lop-hoc-phan tương ứng. Link lớp cũ có hậu tố màn được chuẩn hóa về lớp; khi ID lớp cũ đi vào đường dẫn chi tiết học phần, ứng dụng kiểm quyền lớp trước khi chuyển hướng. Nhóm/chat vẫn có ID riêng và được ràng buộc vào lớp.

## Kiểm chứng bắt buộc

SQL Test riêng kiểm nhiều lớp cùng/khác học kỳ, FK bắt buộc, lọc danh mục, quyền lớp A/B cùng học phần, enrollment theo role, một người tham gia nhóm ở nhiều lớp, từ chối chuyển lớp có hồ sơ, retired/used subject, trùng code và version. Hồi quy toàn bộ API, React typecheck/unit/build, MCP và kiểm trình duyệt luồng admin tạo học phần → mở lớp → sinh viên/giảng viên chọn đúng lớp. Kết quả thực thi ghi sau khi chạy, không suy từ tài liệu.

## Kết quả kiểm chứng 26/11/2026

- Toàn bộ 146 integration SQL Test đạt; sau hoàn thiện ngữ cảnh lớp/thống kê, 21 kiểm tra liên quan nhóm, quyền, báo cáo và học phần/lớp đạt. Build React/Node/MCP, typecheck và unit đạt; MCP smoke 11 tool/2 prompt/123 resource, review 111 file không có lỗi/cảnh báo.
- Playwright qua giao diện admin tạo học phần và mở lớp với parent/học kỳ; chuẩn bị thêm lớp cùng học phần ở học kỳ khác và ghi danh bằng API thật trong Test. Sinh viên và giảng viên đều thấy đúng hai lớp; lọc một học kỳ còn một lớp, mở lớp có liên kết về học phần. Mobile 390×844 không tràn ngang.
- Schema 022 đã áp dụng Test và Dev. Dev hiện có 3 học phần và 5 lớp, không có lớp thiếu subject/semester. So sánh số bản ghi và dấu kiểm ID/liên kết của users/courses/groups/members/tasks/submissions/reports/grades trước và sau migration không thay đổi. Không seed/reset Dev.
- Đã chạy lại `npm run dev`; frontend 5173 gọi API 5080 qua proxy, system/status xác nhận auth và database được cấu hình. SMTP capture và SSO chưa kết nối vẫn giữ trạng thái trước; không coi kiểm tra này là xác minh Gmail/SSO thật.
