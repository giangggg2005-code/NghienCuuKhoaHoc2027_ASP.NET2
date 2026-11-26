# 49 — Một thanh ngang và phân định chức năng điều hướng

Cập nhật 26/11/2026 theo yêu cầu trực tiếp của chủ dự án: chỉ một thanh menu ngang trên cùng, không lặp chức năng với thanh dọc. Thay thế bố trí hai hàng ở docs/40 và docs/42; giữ ReactJS/Node.js, URL/quyền/API hiện hành.

## Thanh dọc: nghiệp vụ

Tổng quan, Học vụ, Việc của tôi, Nhóm dự án, Khảo sát, Chuyên gia/Yêu cầu góp ý/Hồ sơ chuyên gia theo role, các mục quản trị. Cảnh báo tiến độ và Báo cáo & điểm đưa về thanh dọc cho sinh viên/giảng viên. Không thêm các quyền ngoài role đã được cấp.

## Thanh ngang duy nhất: công cụ và cá nhân

- Nút mở/thu gọn thanh dọc, tên ứng dụng/vai trò dạng thông tin (không thêm liên kết Tổng quan).
- Tìm chức năng qua chỉ mục không lặp URL; kết quả chỉ xuất hiện khi tìm kiếm, không phải một menu nghiệp vụ thứ hai.
- Tin nhắn nhóm và số chưa đọc cho student; chuông/hộp thông báo; avatar mở hồ sơ, bảo mật, tệp cá nhân, đổi vai trò được cấp, hướng dẫn, chính sách, đăng xuất.
- Bỏ các lối vào Tin nhắn/Thông báo/Tài khoản khỏi thanh dọc; hồ sơ dưới thanh dọc chỉ hiển thị danh tính. Bỏ hàng Danh mục/Tổng quan/Học phần/Cảnh báo/Gần đây bên dưới header. Không còn thanh đổi vai trò riêng trong nội dung; vai trò đang chọn thể hiện tại header/avatar và đổi trong menu tài khoản.
- Báo cáo & điểm và lịch nhiệm vụ không xuất hiện thêm trong menu tài khoản: báo cáo ở thanh dọc, lịch ở Việc của tôi. Tìm chức năng vẫn tìm được tệp, hướng dẫn, lịch và cấu hình email trong phạm vi quyền.

Header một hàng, sticky ở trên cùng. Tìm kiếm bung trong khung nổi, không làm tách hàng hoặc đẩy biểu tượng xuống dòng. Điện thoại giữ các biểu tượng truy cập chính; menu dọc mở bằng nút. Nội dung vẫn dùng các tab/bộ lọc cục bộ theo nghiệp vụ, không coi chúng là menu ngang toàn ứng dụng.

AppShell có singleHeader cho workspace thật của bốn role, không thay hợp đồng hay bố cục gallery tham khảo. headerShortcuts chỉ là nguồn chỉ mục/lối vào được cấp; không render lại thành menu ngang. Thay đổi chỉ ở frontend và tài liệu; không sửa backend, DB, dữ liệu Dev hoặc chính sách chat/SMTP.

## Kiểm chứng

- Build/check/MCP đạt, review không có lỗi/cảnh báo. Không thay backend/schema và không cần thêm test SQL cho thay đổi trình bày này.
- Playwright kiểm tra cả bốn role ở 1440/768/390/320px: chỉ một header, không còn menu ngang thứ hai/thanh vai trò riêng; không trùng href giữa header (kể cả menu tài khoản đang mở) và menu dọc. Các nút header cùng hàng, không tràn ngang, bám trên cùng.
- Hồ sơ/tệp cá nhân, chuông, tìm chức năng và kết quả không lặp hoạt động. Đã xem ảnh desktop/mobile. Kiểm tra riêng tài khoản giảng viên/chuyên gia đổi role trên mobile, không hiện chat sinh viên ở vai trò chuyên gia; sidebar dạng drawer và tìm kiếm nổi vẫn hoạt động.
- Kiểm tra lại chat 1840/1440/1024/768/390px, sidebar mở/thu gọn, đóng/mở thông tin, tìm kiếm/Escape và gửi tin thật trên Test; composer không bị che. Không seed Dev hoặc chạy mailer/scheduler trong QA.
- Diff, UTF-8/mẫu thông tin nhạy cảm và liên kết tài liệu đạt. Artifact và cấu hình cá nhân không vào commit. Chỉnh sửa nhóm/học phần đang chờ chốt được giữ riêng, không nằm trong commit header.

Kiểm chứng là local, không tuyên bố nghiệm thu production. Các URL và kiểm tra quyền hiện hành tiếp tục áp dụng sau khi chuyển vị trí lối vào.
