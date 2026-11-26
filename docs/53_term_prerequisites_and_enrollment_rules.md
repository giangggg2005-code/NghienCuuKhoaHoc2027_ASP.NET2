# Phân cấp học kỳ, học phần tiên quyết và ràng buộc ghi danh — 27/11/2026

## Quy tắc nghiệp vụ

- Năm học có học kỳ chính 1 và 2. Mỗi học kỳ chính có thể chia thành học kỳ nhỏ 1A/1B hoặc 2A/2B; học kỳ hè là một kỳ độc lập.
- Lớp học phần phải thuộc đúng một học phần và một kỳ tổ chức cụ thể. Kỳ nhỏ phải nằm trong thời gian, năm học và đúng mã của kỳ chính cha.
- Một sinh viên chỉ có một ghi danh còn hiệu lực cho cùng cặp **học phần + kỳ tổ chức**. Sinh viên vẫn được học các học phần khác trong kỳ đó và được học lại cùng học phần ở kỳ khác.
- Giảng viên không bị ràng buộc một lớp vì có thể phụ trách nhiều lớp của cùng học phần.
- Admin có thể chọn nhiều học phần tiên quyết và điểm tối thiểu cho từng học phần, mặc định 5/10. Hệ thống chỉ công nhận khi sinh viên có điểm cá nhân đạt ngưỡng trong một lớp của học phần tiên quyết, điểm nhóm đã được công bố và kỳ đó kết thúc không muộn hơn lúc kỳ đích bắt đầu.
- Thay đổi điều kiện tiên quyết chỉ áp dụng khi xét ghi danh mới; không tự thu hồi ghi danh đã được duyệt. Học phần không thể tiên quyết chính nó, không được trùng và không được tạo chu trình.

## Dữ liệu và migration 023

`semesters` có thêm `term_kind`, `term_code` và `parent_id`. Các bản ghi cũ mang loại `Legacy`; dữ liệu cũ không bị đổi tên hoặc suy đoán lại cấu trúc. `subject_prerequisites` lưu cạnh phụ thuộc và ngưỡng điểm. `student_enrollment_slots` là khóa kỹ thuật duy nhất theo sinh viên–học phần–học kỳ.

Migration không xóa ghi danh cũ. Nếu phát hiện dữ liệu cũ vi phạm quy tắc mới, hệ thống giữ nguyên và ghi vào `enrollment_rule_conflicts` để admin đối soát. Một suất khóa ổn định được tạo để ngăn phát sinh thêm. Dev được đối soát trước migration và không có xung đột; Test giữ các hồ sơ lịch sử phục vụ hồi quy.

Trigger SQL đồng bộ suất khi thêm, kích hoạt, vô hiệu hóa hoặc xóa ghi danh. API vẫn kiểm tra trước trong transaction `SERIALIZABLE` và application lock để trả thông báo rõ ràng thay vì phụ thuộc vào lỗi chỉ mục. Các luồng được bảo vệ gồm yêu cầu sinh viên, duyệt yêu cầu, ghi danh đơn và ghi danh hàng loạt. Ghi danh hàng loạt trả riêng `blocked[]` để các email hợp lệ vẫn được xử lý.

## Giao diện

- Form học kỳ cho chọn học kỳ chính, học kỳ nhỏ hoặc hè; học kỳ nhỏ phải chọn kỳ cha.
- Form học phần có khung điều kiện tiên quyết và điểm tối thiểu. Trang chi tiết hiển thị điều kiện đang áp dụng.
- Kết quả ghi danh hàng loạt liệt kê tài khoản bị chặn cùng lý do; yêu cầu tự ghi danh nhận cùng thông báo từ backend.
- Các nội dung này dùng ReactJS và API Node.js hiện hành, không tạo role hoặc menu trùng.

## Ngoại lệ được xử lý

- Trùng lớp cùng học phần/cùng kỳ, kể cả hai yêu cầu đồng thời.
- Ghi danh lại chính lớp đang có; ghi danh giảng viên; ghi danh cùng học phần ở kỳ khác.
- Thiếu một hoặc nhiều học phần tiên quyết; điểm chưa công bố, điểm dưới ngưỡng hoặc lớp tiên quyết ở kỳ không trước kỳ đích.
- Tự tham chiếu, phụ thuộc trùng, chu trình nhiều cấp, học phần tiên quyết đã xóa/ngừng hoạt động.
- Kỳ nhỏ sai mã cha, khác năm học, vượt khung ngày; xóa kỳ cha còn kỳ nhỏ; thu hẹp kỳ cha làm loại kỳ nhỏ.
- Hồ sơ lịch sử vi phạm quy tắc mới được ghi nhận, không bị xóa hoặc chuyển tự động.

## Kiểm chứng

- Migration 023 đã áp dụng cho `ProjectDesign2027_Test` và `ProjectDesign2027_Dev`; Dev có 0 xung đột lịch sử trước migration.
- Integration chuyên biệt có 6/6 ca đạt: kỳ chính/kỳ nhỏ/hè, cha sai, trùng cùng học phần–cùng kỳ, cùng học phần–khác kỳ, thiếu/đạt tiên quyết và chu trình.
- Chat integration đã được tách fixture thành hai học phần hợp lệ và 21/21 ca đạt sau quy tắc mới.
- Build/check/MCP đạt; MCP smoke có 11 tool, 2 prompt, 123 resource và review 111 file không có lỗi/cảnh báo.
- Toàn bộ SQL integration đạt 153/153 theo hai đợt tuần tự 97 + 56. Các fixture chat và nhóm được tách đúng học phần để không né quy tắc ghi danh mới.
- Playwright xác nhận Tổng quan và chat ở 1440/390 px không tràn ngang; form học kỳ, học phần tiên quyết và thông báo ghi danh dùng cùng contract backend đã được typecheck/build kiểm tra.
