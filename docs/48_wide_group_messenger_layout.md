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

## Mật độ hội thoại — bổ sung 27/11/2026

Khung chat không chỉ phóng to chiều ngang mà còn tối ưu chiều dọc: header và toolbar gọn, tin liên tiếp trong 5 phút được gom theo người gửi, metadata trung gian giữ cho trình đọc màn hình nhưng không chiếm dòng, nút thao tác nổi khi hover/focus (luôn có trên thiết bị cảm ứng), và menu thao tác nổi không đẩy các tin khác. Ô soạn là một hàng 38 px, tự tăng đến 120 px khi xuống dòng; nhắc tên, biểu cảm, tệp và Gửi vẫn dùng bàn phím và aria-label đầy đủ.

Mục tiêu kiểm tra ở viewport desktop là vùng lịch sử tăng rõ rệt và hiển thị nhiều tin hơn so với bản trước, nhưng không giảm cỡ chữ nội dung dưới 13 px, không mất trạng thái đã gửi/đã xem cuối cụm và không che tin ở mobile.

Kiểm tra cuối ngày 27/11/2026 tại 1440×900: header 62 px, toolbar 35 px, ô soạn 58 px và vùng lịch sử 676 px; 7 tin nhắn có độ dài khác nhau hiển thị trọn trong vùng nhìn hiện tại. Tại 390×844, ô soạn vẫn cao 58 px, nằm trọn trong viewport, ba nút tệp/@/biểu cảm không đè lên chữ gợi ý, và trang không tràn ngang. Ảnh kiểm tra nằm trong `output/playwright` và không được theo dõi bởi Git.

## Kiểm chứng

- Build/check/MCP đạt trên workspace; giao diện thay đổi không thêm logic nghiệp vụ hoặc test SQL mới. Những chỉnh sửa nhóm/học phần đang chờ chốt được giữ riêng, không đưa vào commit bố cục chat.
- Playwright ở 1840/1440/1024/768/390px: khung chat bằng chiều rộng nội dung, không tràn trang; ô soạn luôn nằm trong viewport. Sidebar mở/thu gọn tự điều chỉnh cột, bảng thông tin đóng/mở và tìm kiếm/Escape hoạt động.
- Đo màn hình 1840px với sidebar mở: messenger 1600px, danh sách 360px, chat 860px và thông tin 380px; đóng thông tin trả 1240px cho chat. Màn hình 1440px: chat 612px khi mở thông tin, tăng khoảng 695px khi thu gọn sidebar. Mobile 390px: hội thoại 390px, thông tin mở phủ cùng độ rộng.
- Gửi tin thật thành công trên Test riêng từ ô soạn ở mobile; không chạy scheduler/mailer hoặc seed Dev. Đã xem ảnh desktop/mobile. Diff/UTF-8/mẫu credential và liên kết tài liệu được kiểm tra; ảnh, tài khoản và log Test không vào commit.

Đây là kiểm chứng local, không tuyên bố triển khai production. Loại nhóm lớp/ban cán sự và các luồng mới của chúng vẫn thuộc yêu cầu riêng đang chờ làm rõ.

## Phóng to cuộc trò chuyện — bổ sung 26/11/2026

Thanh đầu cuộc trò chuyện có nút icon **Phóng to khung chat**, đổi thành **Thu nhỏ khung chat** khi bật. Chế độ này dành toàn bộ cửa sổ web cho cuộc trò chuyện hiện tại, tạm ẩn menu ứng dụng, header và danh sách nhóm. Tìm tin nhắn, thông tin nhóm và ô soạn vẫn dùng được. Không mở tab/cửa sổ mới hoặc yêu cầu trình duyệt chuyển sang chế độ fullscreen.

Nút thu nhỏ hoặc Escape trả lại bố cục và trạng thái thu gọn menu trước đó. Nếu bảng tìm kiếm/thông tin đang mở, Escape đóng bảng trước; Escape của hộp thoại con không đồng thời thoát phóng to. Chuyển nhóm/trang tự về bố cục thường. Chat giữ cùng component/DOM, nên nội dung đang soạn, kết nối và lịch sử không được dựng lại chỉ vì đổi kích thước. Icon có nhãn truy cập, tooltip và aria-pressed; tương tác giữ focus ở nút.

Triển khai ở messenger.tsx/messenger.css và hai icon nét mới trong ui/Icon.tsx; không thay API, quyền, dữ liệu hoặc schema.

Kiểm chứng bổ sung: build React/Node/MCP, typecheck, 31 frontend unit và 39 backend unit đạt; MCP review 111 file không có lỗi/cảnh báo. Playwright trên Test riêng kiểm 390/768/1024/1440px, nút/Enter/Escape, ưu tiên đóng bảng tìm kiếm/thông tin, chuyển nhóm/trang và phục hồi cuộn/focus. Desktop 1440px: vùng chat 912px → 1440px → 912px; tùy chọn sidebar thu gọn được giữ. DOM ô nhập và nội dung đang soạn giữ nguyên qua phóng to/thu nhỏ; ô nhập ở trong viewport, không tràn ngang tại các kích thước đã thử. Ảnh desktop/mobile được xem trực tiếp; không thêm dữ liệu hoặc gửi tin trong Dev. Artifact kiểm thử trong output/playwright không đưa lên Git.
