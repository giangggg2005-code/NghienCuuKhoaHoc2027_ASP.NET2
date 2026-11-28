# 58 — Hai cổng đăng nhập theo nhóm vai trò

Ngày 27/11/2026. Áp dụng cho frontend ReactJS, backend Node.js/Express và phiên SQL Server hiện hành; không đổi schema.

## Yêu cầu

- Cổng mặc định `/project-design/cong-khai/dang-nhap` dành cho tài khoản có ít nhất một vai trò `student`, `lecturer` hoặc `expert`. Đăng ký sinh viên chỉ xuất hiện tại cổng này.
- Cổng `/project-design/cong-khai/dang-nhap-quan-tri` dành riêng cho tài khoản có vai trò `admin`; không hiển thị đăng ký tài khoản.
- Hai cổng có tiêu đề, mô tả đối tượng và điểm nhấn giao diện riêng nhưng dùng chung chính sách mật khẩu, CSRF, rate limit, cookie phiên và khôi phục mật khẩu.
- Tài khoản đa vai trò có admin và vai trò chuyên môn được vào cổng tương ứng. Sau đăng nhập, hệ thống chỉ chọn đích thuộc nhóm vai trò của cổng vừa dùng.

## Điều hướng chưa xác thực

| URL được mở | Đích đăng nhập |
|---|---|
| `/project-design/sinh-vien/...` | Cổng người dùng |
| `/project-design/giang-vien/...` | Cổng người dùng |
| `/project-design/chuyen-gia/...` | Cổng người dùng |
| `/project-design/quan-tri-vien/...` | Cổng quản trị |
| `/project-design` | Cổng người dùng |

Đích ban đầu được giữ trong `returnTo` khi đó là đường dẫn nội bộ hợp lệ. Sau đăng nhập, frontend kiểm vai trò trong URL, vai trò thực của tài khoản và nhóm vai trò của cổng. Đích ngoài ứng dụng, cổng đăng nhập lồng nhau hoặc đích khác nhóm vai trò bị bỏ qua; người dùng được đưa về tổng quan hợp lệ.

## Hợp đồng backend

`POST /api/v1/auth/login` nhận thêm `portal: "user" | "admin"`. Backend luôn kiểm email/mật khẩu trước, sau đó kiểm role và chỉ tạo session khi đúng cổng:

- `admin`: cần role `admin`;
- `user`: cần ít nhất một role khác `admin`.

Trường `portal` tạm thời là tùy chọn để không phá client API cũ; frontend workspace luôn gửi trường này. Sai cổng trả `403 LOGIN_PORTAL_MISMATCH`, không tạo phiên. Quyền tài nguyên vẫn do middleware role/enrollment/ownership kiểm tra; cổng đăng nhập không tự cấp role.

## Ngoại lệ cần kiểm tra

- Tài khoản sinh viên/giảng viên/chuyên gia không đăng nhập được tại cổng quản trị.
- Tài khoản chỉ có admin không đăng nhập được tại cổng người dùng.
- Sai mật khẩu vẫn trả lỗi thông tin đăng nhập chung và không tiết lộ role trước khi xác thực.
- Tài khoản bị khóa giữ luồng khóa hiện hành.
- `returnTo` giả mạo hoặc khác nhóm vai trò không được dùng.
- Đăng xuất từ giao diện quản trị về cổng quản trị; các vai trò còn lại về cổng người dùng.

## Kiểm chứng

- Frontend typecheck và 34/34 unit test đạt, gồm hai cổng, bốn role, `returnTo` và đích quản trị nội bộ.
- Backend syntax và 39/39 unit test đạt; integration SQL Server đạt 154/154. Ca đăng nhập xác nhận đúng/sai cổng và không tạo phiên khi role không phù hợp.
- Browser desktop/mobile: URL sinh viên và admin chưa đăng nhập chuyển đúng cổng; nút đổi cổng hoạt động; mobile 390 px không tràn ngang. Console chỉ có phản hồi `401 /auth/me` dự kiến trước đăng nhập, không có lỗi React/runtime.
- Build production đạt. MCP smoke đạt 11 tool, 2 prompt, 123 resource; review 112 tệp có 0 lỗi, 0 cảnh báo.
