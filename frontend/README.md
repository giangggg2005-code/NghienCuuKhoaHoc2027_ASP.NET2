# Frontend — ReactJS

**Trang nộp bài 23/11/2026:** Tách bài giảng viên giao và kết quả công việc nhóm, bản soạn lưu SQL, tệp và lịch sử/phản hồi; schema 020. [Chi tiết](../docs/43_assignment_submission_workspaces.md).

**Menu ngang và cảnh báo sớm 23/11/2026:** Lối tắt theo vai trò, hồ sơ/tệp cá nhân và đối chiếu tiến độ trước hạn; schema 019. [Chi tiết](../docs/42_header_navigation_and_early_progress.md).

**Giao diện vận hành 23/11/2026:** Câu chữ tự nhiên, bỏ nhãn xem thử khỏi luồng làm việc; giữ dữ liệu, quyền và trạng thái thực. [Chi tiết](../docs/41_operational_interface_copy.md).

**Tổng quan công việc & AI checklist:** menu ngang theo role, nhắc việc, biểu đồ, ghim và checklist cá nhân. Schema 018. [Hướng dẫn](../docs/40_work_center_and_horizontal_menu.md).

**Chat và AI bình chọn:** Hội thoại/bảng tin, form hai cột theo mẫu, bầu trưởng nhóm/chọn đề tài/giao việc/quyết định chung; AI cục bộ, không cần API key. [Hướng dẫn](../docs/39_group_chat_and_ai_polls.md). Schema hiện hành 017.

**Gmail 21/11/2026:** Cấu hình qua trang quản trị Gửi thư, HTML/verify/test/history, schema 014; kiểm thử local. [Hướng dẫn](../docs/38_gmail_from_shopping_reference.md).

**Cập nhật 21/11/2026:** Chính sách và quên/đổi/đặt lại mật khẩu; 28 tài khoản mẫu theo Word, SMTP capture, schema 013. [Hướng dẫn hiện hành](../docs/37_privacy_accounts_and_password_recovery.md).

> Cập nhật 19/11/2026: [baseline triển khai hiện hành](../docs/30_role_workflows_implementation.md). Luồng thật dùng URL theo vai trò /project-design; Word mới ưu tiên hơn gallery cũ. SMTP/TURN cấu hình theo môi trường.

React 19 / Vite / TypeScript. **Workspace thật** ở /project-design/{vai-tro}/tong-quan, dùng API Node.js + SQL Server. UI kit/demo nằm trong /project-design/cong-khai/thu-vien, có nhãn demo. /lam-viec là hợp đồng route nội bộ/alias cũ.

~~~powershell
# Từ Git root, sau setup SQL theo README
npm.cmd run dev:backend
# Terminal khác
npm.cmd run dev:frontend
~~~

Mở http://127.0.0.1:5173/project-design. Vite proxy /api và /socket.io tới 5080; API_PROXY_TARGET đổi backend local. Production cần reverse proxy riêng cho hai đường dẫn, không dùng Vite dev như hosting.

- src/adapters/platform.ts: API/DTO/CSRF/upload cho workspace thật.
- src/workspace/: identity, survey builder/public/results, experts/requests, groups/chat/polls/tasks, admin/notifications.
- src/adapters/mock.ts và các màn src/screens/: gallery/demo, không cung cấp dữ liệu cho workspace.
- src/ui, styles/tokens.css: design system dùng chung; tools MCP sync từ đây.

~~~powershell
npm.cmd run build:frontend
npm.cmd run check:frontend
npm.cmd run build:mcp
npm.cmd run check:mcp
~~~

Password/token không lưu localStorage. Auth dùng cookie HttpOnly; phiên bản thao tác và quyền vẫn do server kiểm tra. Giao diện cho các quyền học thuật cũ chưa nối backend vẫn thuộc demo.

[Setup, API và kết quả kiểm tra đầy đủ](../docs/28_enhancement_implementation_and_operations.md).

Việc của tôi (/project-design/sinh-vien/nhiem-vu): lịch tuần/ngày theo hạn chót, mặc định thu gọn giờ trống và có nút hiện đủ 24 giờ, ngày/tuần khác, thẻ trùng giờ tách làn; danh sách dưới lịch có bốn bộ lọc và sắp xếp hạn sắp tới trước, quá hạn sau. check:frontend gồm typecheck và 23 test (ngày/lịch, lọc/biểu đồ, quy tắc workspace và URL); xem [nghiệp vụ và API](../docs/30_role_workflows_implementation.md#bổ-sung-việc-của-tôi--20112026).

Tài khoản mẫu dùng API/SQL và có nhãn Dữ liệu mẫu theo cờ isDemo của phiên. Dùng [bộ mẫu local](../docs/30_role_workflows_implementation.md#dữ-liệu-mẫu-để-xem-đầy-đủ-chức-năng--20112026) để xem đủ trạng thái theo từng role.

Bố cục workspace chia theo các khung chức năng và role. Menu desktop có thể thu gọn (chỉ lưu tùy chọn giao diện); mobile mở menu dạng drawer. Tìm kiếm/lọc phụ mở bằng nút. Tin nhắn nhóm có danh sách hội thoại, luồng tin, bảng tìm kiếm/thông tin tùy mở. Hồ sơ cá nhân ở /project-design/{vai-tro}/tai-khoan-ca-nhan gồm ảnh đại diện, thông tin cơ bản, học tập/công tác và liên hệ; dữ liệu lưu qua API, không phải dữ liệu tĩnh trong component.

Bản 21/11/2026 có FilterPanel và ChartPanel dùng chung, các khung tổng quan theo role và ba nhóm quản lý tài khoản. [Thiết kế, ngoại lệ và kiểm chứng](../docs/32_ui_refinement_from_shopping_reference.md).

Quản trị học vụ có danh sách/chi tiết/form học kỳ và học phần riêng, bộ lọc hai mức và bảng cuộn trong khung trên mobile. [Hướng dẫn](../docs/33_academic_catalog_management.md). Frontend hiện có 23 test.

Bốn vai trò dùng chung ModuleSections và bộ lọc, với nội dung theo quyền API. [Phạm vi/bản nháp/kiểm chứng](../docs/34_all_role_interface_consistency.md).

Giữ ReactJS/Vite. Hộp yêu cầu theo vai trò thực, ẩn thao tác kế hoạch chỉ đọc và điều kiện lọc không áp dụng. [Rà mức phù hợp](../docs/35_project_fit_review.md).

URL được chuyển đổi tại src/navigation/WebRouter.tsx và ../shared/navigation.js; bộ chọn role chỉ dùng quyền thực từ auth/me. API/Socket gửi ngữ cảnh role, remount workspace khi đổi role. Vite chỉ cho đọc frontend và shared. Khi clone phải giữ shared ở Git root. [Bản đồ đường dẫn và kiểm chứng](../docs/36_role_based_web_routes.md).
