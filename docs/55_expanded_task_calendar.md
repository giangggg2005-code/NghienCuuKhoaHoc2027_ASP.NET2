# Phóng to lịch nhiệm vụ — 27/11/2026

## Hành vi

Trang **Việc của tôi** có nút **Phóng to lịch** cạnh nút làm mới. Chế độ này mở thẻ lịch phủ toàn bộ cửa sổ web, tạm che menu, header và danh sách nhiệm vụ bên dưới mà không đổi trang hoặc tải lại dữ liệu.

- Desktop chia đều toàn bộ bảy ngày của tuần trong chiều rộng cửa sổ, thay vì giữ chiều rộng tối thiểu làm lịch phải cuộn ngang.
- Khoảng giờ không có nhiệm vụ tự thu gọn khi bắt đầu phóng to. Người dùng vẫn có thể chọn hiển thị đủ 24 giờ.
- Thẻ nhiệm vụ trong chế độ phóng to giảm từ 124 px xuống 84 px; thuật toán làn dùng đúng chiều cao mới nên các nhiệm vụ gần nhau không che nhau và có thể dùng lại làn sớm hơn.
- Thẻ gọn vẫn hiện hạn chót, trạng thái quá hạn, tên nhiệm vụ và nhóm. Trạng thái còn được thể hiện bằng màu/viền và giữ trong cây truy cập; tooltip và `aria-label` giữ thông tin đầy đủ.
- Mobile phóng to cùng cửa sổ nhưng giữ bảng tối thiểu 900 px và cuộn ngang bên trong lịch, tránh ép bảy cột thành các ô không đọc được.

Nút đổi thành **Thu nhỏ** khi đang mở. Nhấn nút hoặc Escape sẽ đóng chế độ phóng to, phục hồi lựa chọn thu gọn/24 giờ trước đó và trả focus về nút. Nếu hộp thoại khác đang mở thì Escape không đóng lịch.

## Phạm vi kỹ thuật

Thay đổi chỉ nằm ở React/CSS và phép tính bố cục lịch. API `/my-tasks/calendar`, quyền, dữ liệu nhiệm vụ, múi giờ, bộ lọc, trang chi tiết và danh sách nhiệm vụ không đổi. Không dùng Fullscreen API của trình duyệt và không tạo dữ liệu Dev.

## Kiểm chứng

- Build/typecheck frontend đạt.
- Unit test xác nhận chiều cao thẻ mật độ cao không làm mất nhiệm vụ, không gây chồng thẻ và giảm số làn khi khoảng cách cho phép.
- Playwright kiểm tra trực tiếp desktop 1440×900: bảy cột ngày nằm trọn trong viewport, lịch phủ toàn cửa sổ và thẻ 84 px. Escape phục hồi giao diện thường và focus nút.
- Mobile 390×844: toolbar, nút thu nhỏ và lịch nằm trong viewport; bảng cuộn riêng theo chiều ngang, trang không bị kéo ngang. Ảnh kiểm tra nằm trong `output/playwright` và không được đưa vào Git.
