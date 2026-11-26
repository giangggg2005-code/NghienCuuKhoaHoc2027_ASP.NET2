# 48 — Khung tin nhắn nhóm rộng theo ảnh tham khảo

Cập nhật 26/11/2026 theo ảnh Zalo chủ dự án cung cấp. Phạm vi là bố cục trang tin nhắn React hiện có; không thay chức năng chat, API, quyền nhóm, loại nhóm, schema hoặc dữ liệu Dev.

## Bố cục

- Trang tin nhắn dùng toàn bộ phần nội dung bên phải menu ứng dụng, không còn lề/khung bo bên ngoài. Menu điều hướng và thanh vai trò vẫn truy cập được; thanh vai trò được thu gọn để tăng chiều cao hội thoại.
- Cột hội thoại bên trái co giãn trong khoảng 260–360px theo chiều rộng thực tế. Phần còn lại dành cho vùng chat. Khi đóng thông tin/tìm kiếm, toàn bộ khoảng trống trả về vùng chat.
- Từ 1100px chiều rộng khung tin nhắn, thông tin/tìm kiếm nằm cạnh vùng chat, rộng 300–380px. Quyết định theo container, nên mở/thu gọn sidebar ứng dụng cũng điều chỉnh bố cục đúng mà không cần tải lại.
- Khi khung hẹp hơn 1100px, bảng thông tin/tìm kiếm nổi bên phải, có nút đóng và Escape theo hành vi hiện có; không ép vùng chat thành cột quá nhỏ. Mobile giữ chuyển giữa danh sách hội thoại và cuộc trò chuyện; bảng tin mở phủ phần nội dung chat.
- Lịch sử hội thoại, danh sách nhóm và bảng thông tin cuộn riêng. Chiều cao lấy từ viewport trừ chiều cao menu ngang thực tế; ô soạn tin nằm trong màn hình ở các kích thước đã kiểm tra.
- Tin nhắn có giới hạn chiều rộng để dễ đọc trên màn hình lớn, tự xuống dòng; mobile tận dụng phần lớn chiều rộng. Các bảng và công cụ khác của nhóm tiếp tục dùng quyền hiện hành.

CSS nằm trong messenger.css và workspace-layout.css, chỉ áp vào workspace-messaging. Không thay bố cục Tổng quan/Việc của tôi hay giao diện chat nhúng ở trang nhóm khác. Container query dùng khả năng CSS có sẵn, không thêm dependency.

## Kiểm chứng

- Build/check/MCP đạt trên workspace; giao diện thay đổi không thêm logic nghiệp vụ hoặc test SQL mới. Những chỉnh sửa nhóm/học phần đang chờ chốt được giữ riêng, không đưa vào commit bố cục chat.
- Playwright ở 1840/1440/1024/768/390px: khung chat bằng chiều rộng nội dung, không tràn trang; ô soạn luôn nằm trong viewport. Sidebar mở/thu gọn tự điều chỉnh cột, bảng thông tin đóng/mở và tìm kiếm/Escape hoạt động.
- Đo màn hình 1840px với sidebar mở: messenger 1600px, danh sách 360px, chat 860px và thông tin 380px; đóng thông tin trả 1240px cho chat. Màn hình 1440px: chat 612px khi mở thông tin, tăng khoảng 695px khi thu gọn sidebar. Mobile 390px: hội thoại 390px, thông tin mở phủ cùng độ rộng.
- Gửi tin thật thành công trên Test riêng từ ô soạn ở mobile; không chạy scheduler/mailer hoặc seed Dev. Đã xem ảnh desktop/mobile. Diff/UTF-8/mẫu credential và liên kết tài liệu được kiểm tra; ảnh, tài khoản và log Test không vào commit.

Đây là kiểm chứng local, không tuyên bố triển khai production. Loại nhóm lớp/ban cán sự và các luồng mới của chúng vẫn thuộc yêu cầu riêng đang chờ làm rõ.
