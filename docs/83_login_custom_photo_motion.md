# 83 — Ảnh nền đăng nhập do chủ dự án cung cấp

Ngày: 30/12/2026. Phạm vi: giao diện đăng nhập/đăng ký và cổng quản trị.

## Ảnh và chuyển động

Dùng đúng ảnh `Screenshot 2026-12-30 124602.png` được chủ dự án chỉ định.
Tài nguyên được chép vào `frontend/src/assets/studio/uef-login-campus.png`;
PNG 716×467, 552.276 byte, SHA-256 bản nguồn và bản trong dự án trùng nhau.
Không sửa bitmap, tạo lại ảnh, tải ảnh ngoài hoặc thay nền workspace.

- Camera nền tự dịch/phóng nhẹ theo chu kỳ CSS 26 giây; lớp ánh sáng dịu chuyển
  động trong 18 giây, dùng gradient từ token `--pd-login-sky-glow`.
- Chuột trên thiết bị có hover/fine pointer làm ảnh dịch theo hai trục, tối đa
  8px ngang và 5px dọc; biên ngang thu nhỏ theo viewport. Rời cửa sổ/blur đưa
  ánh nhìn về giữa. Điện thoại cảm ứng không bật theo dõi con trỏ.
- Giữ ảnh trượt lên theo cuộn từ bản trước, có easing bằng rAF/CSS variables.
  Ảnh bù kích thước cho phần dịch, không lộ dải trống tại đầu/cuối trang.
- Chỉ animate transform/opacity của lớp nền. Form đứng yên, lớp trang trí
  `pointer-events: none`, không đặt transform lên tổ tiên của form hoặc trợ lý.
- rAF chỉ chạy trong lúc scroll/pointer đang tiến tới vị trí đích, không
  setState theo frame. CSS tạo chuyển động nền tự động khi rAF đã nghỉ.
- Tab ẩn tạm dừng CSS và rAF; reduced motion bỏ camera/ánh sáng/parallax và
  giữ nền tĩnh. Cleanup media query, observer, listener và rAF khi rời trang.
- Ảnh tải lỗi được ẩn, giữ nền navy và form dùng được; không hiển thị icon ảnh lỗi.

## File

- `frontend/src/assets/studio/uef-login-campus.png`: ảnh gốc được sao chép.
- `frontend/src/features/auth/LoginBackdrop.tsx`: ảnh mới, pointer easing,
  quản lý visibility/reduced motion và cleanup.
- `frontend/src/features/auth/login-portal.css`: camera/ánh sáng, crop responsive,
  trạng thái pause và reduced motion.
- `frontend/src/styles/tokens.css`: token ánh sáng nền đăng nhập.

Không đổi `LoginPortal.tsx`, API/payload xác thực, backend, dependency hoặc
dữ liệu người dùng. Giữ mọi thay đổi khác đang có trong worktree.

## Kiểm chứng

- `npm run check:frontend`: TypeScript đạt, **96/96 test**.
- `npm run build:frontend`: thành công; còn cảnh báo bundle Workspace >500kB.
- `npm run check:architecture`: **222 file**, không vòng import.
- MCP: smoke **11 tool / 2 prompt / 250 resource**; review **273 file,
  0 lỗi / 34 cảnh báo heuristic** hiện có.
- **35 kiểm tra Chrome** trên React/router thật, với API mô phỏng trong trình
  duyệt QA để không tạo tài khoản hay ghi cơ sở dữ liệu:
  - 1440×900, 1366×768, 390×844, 360×780: không tràn ngang, ảnh phủ đủ viewport
    ở cả đầu/cuối trang, `filter: none`, form vẫn nhận nhập liệu.
  - Camera tự chuyển động khi không cuộn; parallax có giới hạn và trở về giữa;
    rAF nghỉ khi ổn định, tab ẩn/reduced motion không phát sinh easing frame.
  - Cổng quản trị dùng ảnh mới; đăng ký/đồng ý chính sách vừa mobile; rời trang
    tháo nền hoàn toàn. Không có JavaScript page error trong kịch bản chính.
  - Các mẫu chữ ở form/khối giới thiệu đạt ≥4,5:1 trong sáng/tối khi tính cả
    vùng ảnh sáng hoặc tối; nút đỏ đạt **5,88:1**. Đây là các mẫu đã đo,
    không phải audit toàn bộ mọi màn hình/trạng thái ứng dụng.
  - Ảnh lỗi không chặn form; điện thoại `hasTouch/isMobile` có fine pointer=false,
    không nhận parallax từ pointer giả, vẫn chạm/nhập được, không tràn ngang.

Artifact QA được Git bỏ qua ở `output/playwright/login-motion-*`, gồm kịch bản,
ảnh desktop/mobile/touch/sáng/tối và log check/build/MCP. Các ô nhập trong ảnh QA
dùng giá trị kiểm thử, không phải tài khoản hoặc mật khẩu vận hành.
