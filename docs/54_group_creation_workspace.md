# Màn hình tạo nhóm trong lớp học phần — 27/11/2026

> **Thay đổi 27/11/2026:** Form không còn chọn loại hoặc bật/tắt hoạt động. Người tạo đặt tên theo mục đích, mọi nhóm dùng cùng bộ chức năng và thành viên tham gia bằng lời mời/yêu cầu. [Hợp đồng hiện hành](57_untyped_group_model.md) thay các bước theo loại ở phần lịch sử bên dưới.

## Phạm vi

Sinh viên và giảng viên có màn hình tạo nhóm riêng tại đường dẫn theo vai trò:

- `/project-design/sinh-vien/nhom/tao-moi`
- `/project-design/giang-vien/nhom/tao-moi`

Tham số `courseId` được giữ trên URL khi mở từ một lớp học phần. Màn hình kiểm tra lớp đó có nằm trong phạm vi ghi danh/phụ trách của tài khoản hay không; giá trị URL không hợp lệ không được tự chọn vào biểu mẫu.

## Luồng sinh viên

1. Chọn lớp học phần, loại nhóm, tên, mô tả, sĩ số và các hoạt động cần bật.
2. Người tạo trở thành thành viên đầu tiên và trưởng nhóm tạm thời.
3. Trưởng nhóm gửi lời mời hoặc tiếp nhận yêu cầu tham gia; sinh viên khác không bị tự ý thêm vào nhóm.
4. Khi đủ sĩ số tối thiểu, trưởng nhóm gửi giảng viên xét duyệt.
5. Sau khi duyệt, nhóm hoạt động chính thức; nếu bật bầu trưởng nhóm thì kết quả hợp lệ cập nhật trưởng nhóm chính thức, nếu không thì trưởng nhóm tạm thời tiếp tục điều hành.

Một sinh viên không thể giữ hai suất thành viên nhóm đề tài trong cùng lớp học phần. Nhóm đề tài mặc định 3–5 sinh viên. API vẫn kiểm tra ghi danh, lớp đang hoạt động, giới hạn sĩ số, quyền tạo loại nhóm và cấu hình hoạt động; giao diện không thay thế kiểm tra backend.

## Luồng giảng viên

Giảng viên có thể tạo nhóm đề tài và chọn sinh viên trong danh sách lớp; nhóm được duyệt ngay theo quyền phụ trách. Nhóm lớp và ban cán sự chỉ do giảng viên tạo, thành viên được đồng bộ theo quy tắc lớp học phần. Các nhóm vẫn dùng chung cấu trúc dữ liệu, quyền chat, bình chọn, nhiệm vụ và báo cáo hiện có.

## Giao diện

Nút **Tạo nhóm** trên danh sách nhóm mở màn hình con riêng thay vì chèn biểu mẫu ở cuối trang. Trong mục nhóm của lớp học phần, sinh viên có hai thao tác tách biệt: **Tạo nhóm mới** và **Tìm nhóm để tham gia**. Màn hình tạo nhóm trình bày ba bước khởi tạo, gom thành viên và gửi xét duyệt; sau khi tạo thành công chuyển thẳng tới không gian của nhóm.

Không tạo dữ liệu Dev trong quá trình triển khai. Kiểm thử giao diện dùng tài khoản và lớp học phần hiện có, không gửi biểu mẫu tạo nhóm nếu chỉ kiểm tra bố cục.

## Kiểm chứng

- Build/typecheck và 32/32 frontend unit test đạt; 39/39 backend unit test đạt.
- 13/13 integration về tạo nhóm, cấu hình hoạt động, lời mời/yêu cầu tham gia, giới hạn sĩ số, bàn giao trưởng nhóm, xét duyệt và bầu trưởng nhóm đạt trên database Test.
- MCP smoke đạt 11 tool, 2 prompt, 123 resource; review 111 file không có lỗi/cảnh báo.
- Playwright mở nút **Tạo nhóm** từ trang sinh viên, xác nhận URL theo vai trò và đầy đủ trường biểu mẫu. Mobile 390×844 hiển thị rõ, không chồng nội dung; ảnh nằm trong `output/playwright` và không đưa vào Git.
- Source check đọc 823 liên kết tài liệu, không phát hiện lỗi. Không gửi biểu mẫu và không thêm dữ liệu Dev trong kiểm tra trình duyệt.
