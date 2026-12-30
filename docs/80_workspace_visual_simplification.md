# 80 — Tinh giản giao diện Tổng quan và chat (30/12/2026)

Điều chỉnh theo phản hồi giao diện rối và ảnh chụp workspace sinh viên của chủ
dự án. Cách trình bày này thay phần nền ảnh/kính nhiều lớp ở tài liệu 79.

- Nền làm việc trung tính, card đặc và bóng nhẹ; bỏ ảnh campus phía sau số liệu.
  Giữ màu đỏ–xanh UEF, trạng thái nghiệp vụ và chế độ tối. Ảnh/tài nguyên gốc
  không bị xóa hay sửa; trang đăng nhập vẫn dùng ảnh hiện có.
- Khối chào chỉ còn một h1, một đoạn mô tả và hai hành động. Giữ một ảnh tĩnh
  nhỏ trên desktop, bỏ nhãn nổi/parallax trong khối này; ẩn ảnh phụ trên mobile.
  Không còn PageHeader lồng card hoặc các badge lặp lại tên chức năng.
- Thống kê giảm câu chữ và trang trí trùng; giữ số liệu/kỳ trước, chọn chỉ số,
  khoảng ngày, tự cập nhật, xuất CSV, biểu đồ và chi tiết. Thẻ số liệu trên điện
  thoại chuyển thành bố cục ngắn hơn. Không thay query, cách đếm hay dữ liệu.
- Header giảm nền hộp/bóng của icon, đồng hồ bỏ dòng ngày phụ. Giữ tìm kiếm,
  thông báo, tài khoản, chế độ sáng/tối, toàn màn hình và mọi thao tác hiện có.
- Chat nổi 360×440px, header 64px, trạng thái thật vẫn hiện. Dòng mô tả kỹ thuật
  được đưa thành chữ hỗ trợ trình đọc màn hình. Ở viewport từ 1280px, nội dung
  dành khoảng trống bên phải khi chat mở để không bị che; đóng/mở rộng chat trả
  lại khoảng trống này. Mobile vẫn chặn tràn và chừa khoảng dưới header.
- Cáo desktop thu từ 88 xuống 72px; sprite, chuyển động, portal, XP và API giữ
  nguyên. Khi mở modal chat lớn, chat nền được aria-hidden/inert để tránh hai
  vùng nhập cùng tham gia điều hướng bàn phím; bản nháp vẫn dùng chung store.

File sửa: `frontend/src/styles/uef-brand.css`, `tokens.css`,
`frontend/src/features/overview/OverviewPage.tsx`, `frontend/src/ui/StudioPhoto.tsx`,
`frontend/src/workspace/overview-reports.tsx`, `ai-assistant.tsx`,
`frontend/src/features/ai-interview/useGameCompanion.ts`.

Không sửa backend, payload/API hoặc dependency. Giữ các thay đổi khác đang có
trong worktree; không commit/push hay seed/sửa cơ sở dữ liệu.

Kiểm chứng:

- `npm run check:frontend`: TypeScript không lỗi, 96/96 test đạt.
- `npm run build:frontend`: thành công; còn cảnh báo bundle Workspace >500kB.
- `npm run check:architecture`: 221 file, không vòng import.
- MCP: 270 file, 0 lỗi, 34 cảnh báo heuristic trên toàn frontend.
- 42 kiểm tra Chrome qua CLI trên **Workspace/OverviewPage thật**, phản hồi API
  mô phỏng riêng trong trình duyệt QA; không thay HTML bằng màn dựng sơ lược.
  Kiểm tra 1536×694, 1440×900, 1366×768, 360×780, 390×844, sáng/tối và CTA của cả
  bốn vai trò. Có kiểm tra chọn chỉ số, bộ lọc, checkbox tự cập nhật, tải CSV,
  gửi chat, bản nháp qua mở rộng/thu gọn, một cáo, reduced motion, sidebar mở
  rộng, menu thông báo và khoảng trống khi mở/đóng chat. Không có JS page error.
- Các mẫu chữ đã đo của khối chào/thống kê/chat đạt ≥4,5:1 ở hai chế độ; nút
  chính đỏ đạt 5,88:1. Không coi đây là audit tất cả dữ liệu/trạng thái của app.
- Artifact QA: `output/playwright/calm-overview-final.png`, `calm-chat-1366.png`,
  `calm-mobile-390.png`, `calm-dark.png`, kịch bản `calm-*.js` và
  `calm-mcp-review.json`. Số liệu trong ảnh là fixture kiểm tra bố cục.
- Frontend cổng 5173 và backend health cổng 5080 đều trả HTTP 200; giữ dev chạy.
