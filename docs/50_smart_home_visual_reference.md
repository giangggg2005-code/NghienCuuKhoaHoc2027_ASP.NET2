# 50 — Hoàn thiện bố cục theo mẫu Smart Home

Ngày cập nhật: 26/11/2026. Nguồn: file smart-home-management-application.zip do chủ dự án gửi; SHA-256 `26bf577f63b33b6ce75a92232b306e496fc8246b8c9b80ed1e3947adaf48681e`.

## Đối chiếu nguồn

Archive có 4191187.jpg, 4191188.ai, 4197134.eps và Fonts.txt, là bộ thiết kế đồ họa chứ không có mã ứng dụng. Đối chiếu trực quan bằng JPG: chia vùng chào mừng/biểu đồ/thẻ thông tin, khung bo tròn, khoảng trống rõ, icon trong ô/vòng tròn, sắc tím–hồng nhạt. Fonts.txt ghi Spartan MB; đây là metadata tham khảo, không là lệnh cài font hay truy cập dịch vụ. Dự án tiếp tục dùng Be Vietnam Pro để hiển thị tiếng Việt.

## Áp dụng cho Project Design

| Điểm tham khảo | Điều chỉnh trong dự án |
|---|---|
| Khung Welcome nhấn nội dung đầu trang | Tổng quan bốn role có khung chào mừng nền xanh–tím–hồng nhẹ, tên/role thật và hành động chính theo quyền |
| Các cụm ô chia rõ, thoáng | Khung nội dung desktop padding 24–32px, khoảng giữa các vùng 24–28px; card padding 24px/bo 20px, mobile giảm 18–20px |
| Tiêu đề/mô tả của ô rõ thứ bậc | Card nhóm tiêu đề và mô tả cùng một cột, hành động bên cạnh hoặc xuống hàng trên mobile; biểu đồ có icon riêng |
| Icon lớn trong vòng/ô mềm | Dùng bộ icon nét hiện có, thêm icon có nghĩa theo chỉ số; KPI và thẻ thống kê có ô icon tròn, không thêm icon thiết bị gia đình |
| Màu tím–hồng và nền sáng | Nền tím xám nhạt, thẻ trắng, tím cho trạng thái được chọn và sắc hồng nhẹ trong welcome; giữ xanh chính cùng màu trạng thái đỏ/cam/xanh lá, palette biểu đồ hiện hành |
| Nhận diện đồ họa đồng nhất | BrandMark SVG mới do dự án vẽ: sách mở và các nút kết nối. Sidebar 40px, header 28px, welcome có bản lớn và favicon đồng bộ; không sao chép logo mẫu hoặc nhận là logo chính thức UEF |
| Khoảng cách giữa ô và hàng dữ liệu | Thống nhất gap biểu đồ/KPI/form, padding ô thông tin, header bảng và danh sách; giảm mật độ rối trên các màn học vụ, khảo sát, hồ sơ, quản trị |

Không áp dụng thanh điều hướng dưới màn hình của mẫu, công tắc thiết bị, nhiệt độ/độ ẩm hoặc dữ liệu trang trí vào Project Design. Giữ đúng một header theo [49](49_single_header_and_navigation_ownership.md), khung chat rộng theo [48](48_wide_group_messenger_layout.md), bộ lọc mở khi cần và dữ liệu theo quyền.

## Triển khai

- tokens.css bổ sung token màu/gradient và nhịp khoảng cách; workspace-visual.css dùng token và chỉ áp theme vào workspace thật. Không nhúng mã màu rời trong component.
- AppShell dùng BrandMark cho workspace; chữ thương hiệu vẫn rõ và link home chỉ ở sidebar như trước. SVG gốc, không cài thư viện hay tải ảnh/font ngoài.
- Basics/Card có icon tùy chọn và nhóm heading/meta, không đổi nội dung/hành động hay chữ dùng cho accessible name. ChartPanel sử dụng icon chart, thẻ chỉ số giữ nút chọn/chuyển đổi hiện tại.
- Workspace/Overview thêm welcome; không tạo số liệu, không đổi API, schema, quyền, email, dữ liệu hoặc tên tài khoản. Mobile ẩn hình trang trí lớn khi thiếu chỗ; vẫn có tên/role/hành động.
- Hiệu ứng hover nhẹ và các chuyển cảnh đang có tôn trọng prefers-reduced-motion; không dùng màu làm tín hiệu trạng thái duy nhất. Theme không tự thêm card shadow hoặc hiệu ứng nặng.

Tỷ lệ tương phản đã tính từ token: chữ tím trên nền tím nhạt 7.42:1, chữ phụ trên nền workspace 5.46:1, liên kết xanh đậm trên nền phụ 7.50:1. Giữ các nhãn trạng thái và bảng số liệu biểu đồ để đọc ngoài màu sắc.

## Kiểm chứng

- Build/check/MCP đạt trên workspace; MCP smoke 11 tool, 2 prompt, 121 resource và review 109 file không lỗi/cảnh báo. Thay đổi trình bày không thêm logic DB và không cần test SQL mới.
- Playwright rà 21 trang của bốn role (7 sinh viên, 5 giảng viên, 4 chuyên gia, 5 quản trị), ở 1440px/390px; kiểm tra thêm 320px, không tràn ngang. Tổng quan có welcome, biểu trưng và giữ một header. Đã xem ảnh desktop sinh viên/mobile quản trị.
- Các kiểm tra tương tác biểu đồ/đổi chỉ số/bảng/CSV đạt cho bốn role; lọc nhiệm vụ theo học phần và trạng thái đạt. Menu/header/hồ sơ/tệp/chuông/tìm kiếm ở 1440/768/390/320px vẫn hoạt động, không lặp link giữa hai thanh.
- Kiểm tra lại chat 1840/1440/1024/768/390px, sidebar mở/thu gọn, panel thông tin, tìm kiếm/Escape và gửi tin trên Test đạt; composer không bị che. Favicon SVG tải hợp lệ và biểu trưng xuất hiện đúng ở sidebar/header/welcome.
- Diff/UTF-8/mẫu secret và 758 liên kết tài liệu không lỗi. QA dùng Test riêng, không scheduler/mailer, không seed Dev. Các ảnh và CSV/log kiểm tra nằm trong output/playwright, không commit.

Kết quả là kiểm chứng local, không tuyên bố nghiệm thu hạ tầng production.

Các chỉnh sửa về loại nhóm lớp/ban cán sự đang chờ chốt thuộc yêu cầu khác, không đưa vào commit giao diện theo mẫu này. Chỉ commit source/theme và tài liệu; archive gốc, JPG tham khảo và screenshot nằm ngoài source, không đẩy lên GitHub.
