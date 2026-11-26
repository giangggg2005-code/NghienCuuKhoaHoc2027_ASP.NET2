# 47 — Danh sách Việc của tôi theo học phần

> **Phân cấp mới 26/11/2026:** Học phần là danh mục độc lập; mỗi lớp học phần thuộc một học phần và một học kỳ. Ghi danh/nhóm/nhiệm vụ/điểm theo lớp; các ID courses cũ được giữ làm ID lớp. [Mô hình, quyền, schema 022 và API/UI hiện hành](51_subjects_course_classes_and_semesters.md) thay cách gộp học phần và lớp ở nội dung lịch sử phía dưới.

Cập nhật 26/11/2026 theo yêu cầu trực tiếp của chủ dự án: danh sách nhiệm vụ phía dưới lịch phải thuộc học phần được chọn; mặc định học phần mới nhất, có danh sách thả xuống đổi học phần.

## Hành vi

- Lịch trên cùng tiếp tục hiển thị nhiệm vụ theo ngày/tuần của các học phần. Bộ chọn học phần áp dụng cho danh sách nhiệm vụ bên dưới và các thẻ số liệu của danh sách.
- Danh sách học phần chỉ gồm ghi danh sinh viên còn hiệu lực, học phần chưa xóa. Sắp xếp ngày bắt đầu học kỳ giảm dần, fallback ngày bắt đầu học phần/ngày tạo; tiếp theo ngày bắt đầu học phần, ngày tạo, ID để ổn định thứ tự. Không suy thứ tự từ tên Project Design 1/2/3.
- Mở trang chọn phần tử đầu (học phần mới nhất). Kể cả học phần chưa có nhiệm vụ vẫn giữ lựa chọn và báo không có nhiệm vụ, không tự chuyển sang học phần khác hoặc trộn dữ liệu.
- Chọn học phần khác đưa phân trang về 1, giữ bộ lọc trạng thái. Tất cả/hoàn thành/chưa hoàn thành/sắp đến hạn hôm nay đều áp dụng trong học phần đó. Giữ thứ tự hạn tương lai gần nhất trước, rồi hạn đã qua gần đây trước.
- Thẻ đang thực hiện/chờ duyệt/quá hạn/hoàn thành chỉ tính học phần đang chọn, độc lập bộ lọc trạng thái. Tổng kết quả và phân trang tính sau khi lọc học phần và trạng thái.
- Làm mới danh sách tải lại danh mục học phần và danh sách nhiệm vụ, về trang 1. Lựa chọn thủ công được giữ nếu còn trong danh mục; tải lại toàn trang trở về mặc định mới nhất. Cập nhật theo phút/focus giữ học phần đang xem.
- Đang tải/lỗi danh mục không phát sinh truy vấn nhiệm vụ toàn bộ. Không có ghi danh hiện hướng dẫn vào Học phần; học phần không có việc hoặc không khớp trạng thái có thông báo riêng. Hỗ trợ mobile, tên/mã học phần và học kỳ hiển thị trong lựa chọn.

## API và quyền

GET /api/v1/my-tasks/courses trả items(id/code/name/active/startsAt/createdAt/semesterName), defaultCourseId hoặc null. Chỉ role student nhận các học phần được ghi danh; role khác nhận danh sách rỗng. private/no-store.

GET /api/v1/my-tasks bổ sung courseId UUID tùy chọn. Frontend mới luôn truyền courseId đang chọn. ID sai trả 422; học phần không tồn tại/không có quyền trả danh sách và tổng bằng 0, không trả nhiệm vụ của người khác. Điều kiện courseId được áp dụng trong SQL trước phân trang và ở truy vấn tổng/thống kê. Không truyền courseId vẫn giữ hợp đồng cũ cho các consumer hiện hữu.

Trong danh sách đã chọn học phần, nhóm lưu trữ được đọc khi user có course_end_member và ghi danh hiệu lực; không mở quyền cho thành viên đã rời nhóm. Nhóm hiện hành yêu cầu membership active. Học phần xóa bị loại. Không thay quyền sửa/nộp bài, API lịch hoặc Work Center; không đổi schema, không seed Dev.

## Kiểm chứng

- Build/check và MCP review đạt trên workspace; không có lỗi/cảnh báo MCP. Các thay đổi nhóm/học phần đang chờ chốt được giữ riêng, không đưa vào commit của chức năng lọc nhiệm vụ.
- Ba case SQL mới đạt 3/3, gồm danh mục chỉ theo ghi danh/thứ tự mặc định với học phần mới nhất chưa có việc; lọc courseId trước paging, trạng thái và summary; UUID sai/phạm vi tài khoản khác/thu hồi ghi danh. Bộ integration hiện hành trên Test cũng đạt. API lịch/Work Center không đổi scope.
- Playwright kiểm tra trên Test riêng: mặc định khớp defaultCourseId, đổi qua bốn học phần và đối chiếu từng nhiệm vụ với courseId của nhóm, lọc hoàn thành, refresh, không phát sinh truy vấn danh sách thiếu courseId. Desktop 1440px/mobile 390px không tràn ngang; đã xem ảnh mobile và dữ liệu lịch/danh sách.
- Diff, UTF-8, mẫu thông tin nhạy cảm và liên kết tài liệu được kiểm tra; artifact, tài khoản Test, storage, dependency, môi trường và .vscode cá nhân không vào commit.

Các kiểm chứng là local Test, không xác nhận triển khai production. Không thêm dữ liệu Dev.
