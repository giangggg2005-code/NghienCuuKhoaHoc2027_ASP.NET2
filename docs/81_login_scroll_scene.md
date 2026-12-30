# 81 — Trang đăng nhập và ảnh theo cuộn (30/12/2026)

Điều chỉnh theo ảnh đăng nhập và yêu cầu cuộn xuống để đưa phần ảnh đang khuất
lên dần. Trang Tổng quan tinh giản ở tài liệu 80 giữ nguyên.

- Thay phần giới thiệu nhiều lớp bằng một khối navy, logo và một tiêu đề. Form
  dùng bề mặt sáng rõ, điểm nhấn đỏ UEF; có màu tương ứng khi chọn chế độ tối.
- Quên mật khẩu nằm sau trường mật khẩu. Đăng ký, chuyển cổng quản trị/người
  dùng và chính sách được gom trong khung form, không còn các nhãn trắng rời
  trên ảnh. Bỏ hình sơ đồ và thẻ chú thích nổi của ảnh minh họa ở trang này.
- Giữ ảnh campus/ảnh sinh viên hiện có, không sửa hay tải thêm asset. Ảnh sinh
  viên nằm ở phần kế tiếp; cuộn xuống hoặc bấm “Cuộn để xem thêm” để xem trọn ảnh.
- `LoginBackdrop.tsx` dùng ảnh campus cố định ở lớp riêng, dịch ảnh lên theo
  tiến độ cuộn trang. Độ dịch có giới hạn và làm mượt theo delta time; chỉ ghi
  CSS variable cho transform qua rAF, không setState theo frame/scroll. Ở
  viewport 1440×900 đã đo ảnh dịch từ 0 tới −180px khi cuộn hết trang.
- Kích thước ảnh luôn bù đủ vùng dịch để không lộ dải trống. Dừng rAF khi đã
  đến đích, tab ẩn hoặc giảm chuyển động; reduced motion giữ nền tĩnh và nút
  xem thêm cuộn trực tiếp. Resize/image load/đổi chiều cao form tính lại giới
  hạn; observer/listener/rAF được cleanup khi rời trang. Chỉ phần ảnh được
  transform, không đặt transform lên ancestor của form.
- Mobile một cột, nút đăng nhập chính nằm trong màn hình đầu ở 360/390px đã
  kiểm. Nội dung đồng ý chính sách tự xuống dòng; ảnh minh họa vẫn xem qua cuộn.
- Nếu ảnh nền tải lỗi: ẩn ảnh lỗi, giữ nền navy và form thao tác được.

File tạo/sửa: `frontend/src/features/auth/LoginPortal.tsx`, `LoginBackdrop.tsx`,
`login-portal.css`, `frontend/src/ui/StudioPhoto.tsx`,
`frontend/src/styles/tokens.css`. Không thêm dependency, sửa backend, URL hay
payload xác thực. Các thay đổi khác của chủ dự án được giữ nguyên; không commit/push.

Kiểm chứng:

- `npm run check:frontend`: TypeScript không lỗi, 96/96 test đạt.
- `npm run build:frontend`: đạt; cảnh báo chunk Workspace >500kB còn tồn tại.
- `npm run check:architecture`: 222 file, không vòng import.
- MCP: 272 file, 0 lỗi, 34 cảnh báo heuristic trên toàn frontend.
- 40 kiểm tra Chrome: cuộn xuống/lên, ảnh bị khuất, không hở nền, nút cuộn,
  rAF nghỉ, visibility handler, reduced motion, giữ input, đăng nhập user/admin,
  đăng ký/consent, quên mật khẩu, unmount/remount, focus, lỗi tải ảnh và hai chế
  độ màu. Viewport 1440×900, 1880×846, 1536×694, 1366×768, 360×780, 390×844.
- Mẫu chữ đã đo đạt AA ≥4,5:1 trên cả nền ảnh sáng/tối; CTA đỏ 5,88:1. Đây là
  kiểm tra các thành phần của trang, không phải audit WCAG toàn ứng dụng.
- Trang dùng ứng dụng thật; các POST xác thực/đăng ký trong QA được chặn bằng
  phản hồi mô phỏng. Xác nhận giữ bộ trường và portal=user/admin, không gửi đăng
  nhập hay tạo tài khoản thật. Không ghi database hoặc đổi mật khẩu. Visibility
  được kiểm qua mô phỏng document.hidden/visibilitychange, không là kiểm OS sleep.
- Ảnh/kịch bản: `output/playwright/login-top.png`, `login-bottom.png`,
  `login-light-final.png`, `login-dark-final.png`, `login-scroll-*.png`,
  `login-register-*.png`, `login-check.js`, `login-final.js`, `login-mcp-review.json`.
