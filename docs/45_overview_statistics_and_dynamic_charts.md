# 45 — Báo cáo thống kê và biểu đồ động trên Tổng quan

Ngày hoàn thiện: 26/11/2026. Nguồn: yêu cầu trực tiếp của chủ dự án về báo cáo thống kê và biểu đồ động. Giữ ReactJS/Node.js/SQL Server, quyền bốn role; schema 020, không seed Dev.

## Giao diện và thao tác

Khối “Báo cáo thống kê – Hoạt động theo thời gian” hiển thị với mọi role. Thống kê học phần sinh viên được đưa ra trang Tổng quan thay vì nằm trong khung thu gọn. Giữ trung tâm việc cá nhân, cảnh báo, thống kê trạng thái nhiệm vụ, báo cáo đúng hạn/trễ, khảo sát nhóm, tài khoản và chuyên gia hiện có.

- Khoảng 7/30/90 ngày gồm hôm nay theo giờ Việt Nam; kỳ trước liền kề cùng độ dài. Hôm nay đang diễn ra, không coi là ngày hoàn chỉnh.
- Thẻ chỉ số là nút chọn chuỗi dữ liệu, hiển thị tổng kỳ này/kỳ trước và thay đổi. Kỳ trước bằng 0 hiện “Phát sinh mới” hoặc “Chưa phát sinh”, không chia 0.
- Đổi dạng đường/miền/cột/thanh ngang qua nút, di chuột xem giá trị, mở bảng số liệu khi cần. Chọn ngày để đối chiếu các chỉ số. Liên kết mở chức năng gốc, không tuyên bố đã áp bộ lọc ngày ở trang đích.
- Cập nhật thủ công hoặc mỗi phút/khi cửa sổ lấy lại focus, có thể tắt tự cập nhật. Tab ẩn không gọi nền; lỗi cập nhật nền giữ kết quả và thời điểm cũ, báo chưa cập nhật được.
- CSV UTF-8/BOM gồm ma trận ngày và chuỗi đang trả về trong kỳ chọn; quote/escape giá trị, không xuất danh tính/câu trả lời khảo sát hoặc điểm chưa công bố. File được tạo tại trình duyệt.
- Trống/lỗi/đang tải có trạng thái rõ và Thử lại. Mobile xếp các khung dọc; hiệu ứng tôn trọng prefers-reduced-motion. Không bịa số hoặc đưa nhãn dữ liệu mẫu vào workspace.

## API và quyền

GET /api/v1/overview/reports?days=7|30|90, mặc định 30, trả asOf/days/timezone/from/to/series. Mỗi series gồm key/label/unit/path/total/previous/points(day,value). Session + role context, tổng hợp trong một transaction, private/no-store; từ chối tham số scope tùy ý hoặc days sai/lặp.

| Role đang chọn | Chuỗi và phạm vi |
|---|---|
| student | Task đang giao cho mình không Draft, còn quyền nhóm/ghi danh; khảo sát mình sở hữu chưa xóa; yêu cầu mình tạo đã gửi, không Draft |
| lecturer | Task không Draft và bản báo cáo đã nộp thuộc nhóm trong học phần mình được phân công/ghi danh |
| expert | Yêu cầu gửi tới mình không Draft, phản hồi đã gửi của các yêu cầu đó |
| admin | Tài khoản tạo mới, học phần tạo chưa xóa toàn hệ thống; không mở nội dung học thuật |

Task/khảo sát/yêu cầu/tài khoản/học phần theo created_at, phản hồi và báo cáo dùng submitted_at. Yêu cầu được tính theo ngày tạo và trạng thái hiện hành đã gửi, không phải ngày chuyển trạng thái gửi. Báo cáo đếm mỗi bản nộp lại; không suy ngày hoàn thành từ updated_at. Đây là số phát sinh trong kỳ, không phải tổng tồn, tỷ lệ hoàn thành hay điểm. Thống kê trạng thái hiện hành vẫn ở khung riêng.

Quyền nhóm lịch sử giữ Archived/course_end_member và enrollment active như dashboard hiện hành. Thu hồi ghi danh làm mất số liệu ở lần gọi kế tiếp. Không trả câu trả lời khảo sát/định danh hoặc thay ngưỡng bảo vệ anonymous, không đổi SMTP hoặc scheduler.

## Kiểm chứng

- Build React/Node/MCP và check đạt, mã thoát 0. Unit frontend 28/28, backend 37/37; MCP smoke 11 tool, 2 prompt, 117 resource, review 105 file không có lỗi/cảnh báo.
- SQL integration Test đạt 130/130 theo hai đợt tuần tự 97 + 33, mã thoát 0. Ba ca mới kiểm tra chuỗi đúng cho bốn role/tổng daily/ngày Việt Nam, đối chiếu kỳ trước và owner-only, mất quyền sau thu hồi ghi danh, query sai và role không được cấp.
- Playwright kiểm tra cả bốn role: đổi khoảng 7/30 ngày, chọn chỉ số/ngày, đổi biểu đồ cột, mở bảng, tải CSV, cập nhật và desktop 1440px/mobile 390px không tràn ngang. Đã xem ảnh desktop/mobile; bốn CSV có đúng 30 dòng ngày và số cột nhất quán.
- Kiểm tra riêng cập nhật khi focus, giữ lựa chọn dạng biểu đồ, mất mạng giữ dữ liệu/thời điểm cũ và phục hồi hết lỗi khi có mạng. QA dùng Test riêng, không scheduler/mailer; không thêm dữ liệu Dev.
- Diff/UTF-8/mẫu thông tin nhạy cảm và 732 liên kết tài liệu không có lỗi; artifact/CSV/tài khoản Test, storage, dependency và cấu hình cá nhân không vào commit.

Phạm vi kiểm chứng là local Dev/Test, không phải nghiệm thu hạ tầng production hoặc xác nhận dịch vụ Gmail đã giao thư.

## Cân đối khung báo cáo — bổ sung 26/11/2026

Trang Tổng quan dùng workspace-overview để giới hạn thay đổi bố cục trong dashboard bốn vai trò. Biểu đồ và chi tiết ngày chia hai cột bằng nhau; các thẻ cùng hàng giãn bằng chiều cao, có vùng tiêu đề và padding thống nhất. Khoảng cách giữa thẻ 16px, giữa chỉ số 12px; bên trong phần thống kê 14px. Chỉ số gọn hơn, nội dung và hàng so sánh căn nhất quán. Chi tiết ngày trình bày nhãn/số cạnh nhau và liên kết bên dưới, giảm các hàng trống.

Dưới 901px, báo cáo xếp một cột; mobile giảm padding và khoảng cách còn 12px giữa thẻ. Chiều cao thẻ theo nội dung và hàng, không ép mọi báo cáo vào một kích thước cố định gây cắt chữ. Danh sách biểu đồ thanh dài và bảng mở rộng cuộn trong vùng riêng để không kéo thẻ quá cao; số liệu vẫn xem được đầy đủ. Không đổi API, truy vấn, quyền, kỳ/ngày thống kê, CSV hoặc dữ liệu Dev.

Kiểm tra bố cục cuối ngày 27/11/2026: tại 1440 px, hai thẻ báo cáo chính cùng rộng 556 px và cao 451 px; ba thẻ chỉ số cùng rộng 367 px và cao 197 px; hai thẻ phân tích học vụ cùng rộng 556 px và cao 322 px. Tại 390 px, báo cáo về một cột 358 px. Cả hai kích thước đều không tràn ngang.
