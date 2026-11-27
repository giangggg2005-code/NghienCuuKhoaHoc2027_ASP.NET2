# 56 — Giao diện yêu cầu góp ý chuyên gia

Ngày cập nhật: **27/11/2026**
Phạm vi: ReactJS frontend, Node.js backend, bốn vai trò hiện hành; không đổi quyền hoặc vòng đời yêu cầu.

## 1. Mục tiêu

Phân hệ yêu cầu góp ý cần giúp sinh viên và chuyên gia nhận ra ngay:

- yêu cầu thuộc dự án/lớp học phần nào;
- ai gửi, chuyên gia nào tiếp nhận và lĩnh vực chuyên môn;
- vấn đề cần góp ý, kết quả mong đợi và các câu hỏi trọng tâm;
- hình thức trao đổi, hạn phản hồi, trạng thái và lịch sử xử lý;
- đâu là nội dung chính thức của chuyên gia và đâu là thao tác tiếp theo.

Giao diện không thay thế nội dung người dùng đã nhập, không dựng thông tin từ tiêu đề và không mở rộng quyền xem yêu cầu.

## 2. Danh sách yêu cầu

Danh sách dùng thẻ hồ sơ hai cột trên desktop và một cột trên màn hình hẹp. Mỗi thẻ có cùng cấu trúc:

1. trạng thái và hình thức góp ý;
2. tiêu đề, lớp/học phần/nhóm và mục tiêu ngắn;
3. người gửi hoặc chuyên gia, lĩnh vực, hạn phản hồi và ngày gửi;
4. hành động mở hồ sơ.

Bộ lọc hiện hành vẫn được giữ, gồm từ khóa, trạng thái, hình thức, lĩnh vực, khoảng ngày và cách sắp xếp. Hạn đã qua được nhấn bằng màu trạng thái nhưng luôn có chữ; màu không phải tín hiệu duy nhất.

API danh sách trả thêm `description`, `objective`, `groupName`, `classCode`, `subjectName` và `semesterName`. Các trường này chỉ là dữ liệu trình bày đã nằm trong phạm vi yêu cầu được phép xem.

## 3. Chi tiết yêu cầu

Đầu trang có khối tóm tắt gồm người gửi, chuyên gia, lĩnh vực, hạn và mục tiêu. Nội dung được chia thành các phần:

- **Nội dung & xử lý:** bối cảnh, kết quả mong đợi, câu hỏi, tài liệu, thông tin hồ sơ và thao tác theo quyền;
- **Phản hồi chuyên gia:** câu trả lời theo từng câu, nhận xét, khuyến nghị và thông tin gửi chính thức;
- **Lịch phỏng vấn:** chỉ có với hình thức video;
- **Lịch sử:** các bước tiếp nhận, bổ sung, đổi lịch, từ chối và hoàn tất.

Trang chi tiết dùng bố cục nội dung chính và cột thông tin bên phải. Dưới 1100 px, cột phụ chuyển xuống dưới; dưới 720 px, tất cả trở thành một cột. Backend chi tiết trả tên người gửi, chuyên gia, lĩnh vực và nhóm để giao diện không suy đoán từ dữ liệu khác.

## 4. Biểu mẫu tạo và bổ sung

Biểu mẫu được nhóm thành bốn khối:

- phạm vi yêu cầu;
- bối cảnh và kết quả mong đợi;
- hình thức và thời hạn;
- câu hỏi hoặc tài liệu tham khảo.

Các gợi ý trong ô nhập mô tả đầu ra mong muốn nhưng không tự điền dữ liệu. Quy tắc cũ vẫn giữ: sinh viên lưu nháp trước, chỉ gửi sau khi kiểm tra; yêu cầu bổ sung không cho đổi chuyên gia/lĩnh vực/hình thức trái với luồng hiện hành; tệp tối đa 50 MB và chỉ tệp sạch được dùng.

## 5. Dữ liệu khởi tạo

Nguồn dữ liệu khởi tạo dùng các tình huống Project Design cụ thể: rà soát bộ câu hỏi, kiểm thử nguyên mẫu, phương pháp nghiên cứu, kế hoạch nhóm và tính khả thi triển khai. Hồ sơ chuyên gia có đơn vị, giới thiệu, kinh nghiệm và lịch tiếp nhận tự nhiên.

Thay đổi nguồn khởi tạo không tự ghi đè database Dev đang dùng. Dữ liệu người dùng đã tạo vẫn được hiển thị nguyên văn.

## 6. Quyền và ngoại lệ giữ nguyên

- Sinh viên chỉ xem yêu cầu của mình.
- Chuyên gia chỉ xem yêu cầu gửi cho mình và không thấy bản nháp chưa gửi.
- Giảng viên chỉ xem kết quả chính thức trong phạm vi nhóm/lớp được phụ trách.
- Quản trị viên kỹ thuật không mặc nhiên đọc yêu cầu riêng.
- Phản hồi chính thức không bị sửa đè; đánh giá mức hữu ích chỉ gửi một lần.
- Yêu cầu video vẫn kiểm tra lịch trùng, thời lượng và trạng thái xác nhận theo hợp đồng hiện hành.

## 7. Kiểm chứng

- Frontend typecheck và 33 unit test đạt.
- Backend syntax và 39 unit test đạt sau khi bổ sung dữ liệu trình bày.
- Bộ kiểm thử tích hợp với SQL Server Test đạt 153/153, bao gồm quyền truy cập yêu cầu góp ý và bộ lọc danh bạ chuyên gia.
- Playwright đã kiểm tra danh sách desktop, danh sách mobile 390×844, chi tiết nội dung và phản hồi chính thức.
- Không bấm lưu, gửi, hủy hoặc thay đổi yêu cầu trong khi kiểm tra trình duyệt.
