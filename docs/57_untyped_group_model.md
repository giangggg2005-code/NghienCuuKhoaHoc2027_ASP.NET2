# Mô hình nhóm không phân loại — 27/11/2026

## Quyết định hiện hành

Hệ thống chỉ có một mô hình **nhóm trong lớp học phần**. Người dùng không chọn loại nhóm và API/UI không trả nhãn Project, Class, Council hay Collaboration. Tên và mô tả do người tạo nhập là cách duy nhất để thành viên nhận biết mục đích, ví dụ “Ban cán sự PD1 B01”, “Nhóm Không gian xanh” hoặc “Kênh trao đổi lớp PD2”. Tên không làm thay đổi quyền hoặc nghiệp vụ.

## Hành vi thống nhất

- Mọi nhóm có cùng bộ chức năng: trò chuyện, bình chọn, bầu trưởng nhóm, chọn đề tài, nhiệm vụ, báo cáo, khảo sát và góp ý chuyên gia.
- Mọi nhóm dùng cùng luồng mời thành viên bằng email, chấp nhận/từ chối lời mời, xin tham gia và xét yêu cầu tham gia.
- Không còn nhóm tự đồng bộ thành viên theo tên “lớp” hoặc “ban cán sự”. Người được mời phải có ghi danh sinh viên hoặc giảng viên còn hiệu lực trong lớp học phần; sinh viên còn có thể gửi yêu cầu tham gia để trưởng nhóm xét duyệt.
- Một tài khoản có thể là thành viên của nhiều nhóm trong cùng lớp học phần. Giới hạn sĩ số, nếu cần, do người tạo cấu hình bằng số tối thiểu/tối đa; không suy ra giới hạn từ tên nhóm.
- Người tạo là trưởng nhóm ban đầu. Nhóm do sinh viên tạo đi qua bước gửi giảng viên duyệt; nhóm do giảng viên phụ trách tạo vẫn được duyệt ngay theo quyền hiện hành. Sau khi nhóm hoạt động, bình chọn trưởng nhóm dùng cùng một quy trình cho mọi tên nhóm.
- Xóa thành viên, bàn giao trưởng nhóm, kiểm tra nhiệm vụ đang mở, khóa lớp và quyền realtime áp dụng giống nhau cho mọi nhóm.

## Hợp đồng giao diện và API

Biểu mẫu tạo nhóm chỉ nhận lớp học phần, tên, mô tả và sĩ số tùy chọn. Không có bộ lọc “Loại nhóm”, không có trường chọn loại và không có phần bật/tắt tính năng theo nhóm. Danh sách, chi tiết lớp, chat và bảng tin chỉ hiển thị tên nhóm, lớp học phần, trạng thái và thành viên.

API mới không yêu cầu hoặc trả `kind`. Hai trường cũ `kind` và `activities`, cùng danh sách thêm trực tiếp `memberIds`, chỉ được parser chấp nhận tạm thời để client cũ không lỗi; backend bỏ qua chúng. Thành viên luôn đi qua lời mời/yêu cầu tham gia. `activities` trả về luôn là bộ chức năng đầy đủ.

Các cột `group_kind` và `project_seat` trong schema 021 được giữ làm metadata tương thích, không còn được dùng để phân loại, giới hạn một nhóm, tự đồng bộ thành viên, lọc chat hoặc quyết định quyền học thuật. Không viết lại hàng loạt dữ liệu Dev hiện có.

## Ngoại lệ và an toàn

- Người được mời phải có tài khoản hoạt động và ghi danh sinh viên hoặc giảng viên còn hiệu lực trong đúng lớp học phần.
- Không thể thêm trùng một người vào cùng một nhóm; có thể tham gia nhóm khác.
- Sĩ số tối đa được khóa trong transaction khi chấp nhận lời mời hoặc yêu cầu tham gia.
- Chấp nhận theo một đường sẽ kết thúc lời mời/yêu cầu cạnh tranh trong cùng transaction.
- Thành viên bị xóa mất quyền HTTP và realtime ngay cả với kết nối Socket đang mở.
- Không hạ sĩ số tối đa xuống dưới số thành viên hiện tại và không thực hiện công việc chính thức trước khi nhóm được duyệt.

## Kiểm chứng

- Frontend typecheck và 33 unit test đạt.
- Backend syntax và 39 unit test đạt.
- Bộ kiểm thử nhóm đạt 13/13 với tên nhóm khác nhau nhưng cùng hành vi.
- Toàn bộ integration SQL Server Test đạt 153/153, gồm lời mời, yêu cầu tham gia cạnh tranh, nhiều membership, chat, realtime, bình chọn, nhiệm vụ, điểm và phân quyền theo role.
