# Backend — Node.js / Express / SQL Server

**Trang nộp bài 23/11/2026:** Tách bài giảng viên giao và kết quả công việc nhóm, bản soạn lưu SQL, tệp và lịch sử/phản hồi; schema 020. [Chi tiết](../docs/43_assignment_submission_workspaces.md).

**Menu ngang và cảnh báo sớm 23/11/2026:** Lối tắt theo vai trò, hồ sơ/tệp cá nhân và đối chiếu tiến độ trước hạn; schema 019. [Chi tiết](../docs/42_header_navigation_and_early_progress.md).

**Giao diện vận hành 23/11/2026:** Câu chữ tự nhiên, bỏ nhãn xem thử khỏi luồng làm việc; giữ dữ liệu, quyền và trạng thái thực. [Chi tiết](../docs/41_operational_interface_copy.md).

**Tổng quan công việc & AI checklist:** menu ngang theo role, nhắc việc, biểu đồ, ghim và checklist cá nhân. Schema 018. [Hướng dẫn](../docs/40_work_center_and_horizontal_menu.md).

**Chat và AI bình chọn:** Hội thoại/bảng tin, form hai cột theo mẫu, bầu trưởng nhóm/chọn đề tài/giao việc/quyết định chung; AI cục bộ, không cần API key. [Hướng dẫn](../docs/39_group_chat_and_ai_polls.md). Schema hiện hành 017.

**Gmail 21/11/2026:** Cấu hình qua trang quản trị Gửi thư, HTML/verify/test/history, schema 014; kiểm thử local. [Hướng dẫn](../docs/38_gmail_from_shopping_reference.md).

**Cập nhật 21/11/2026:** Chính sách và quên/đổi/đặt lại mật khẩu; 28 tài khoản mẫu theo Word, SMTP capture, schema 013. [Hướng dẫn hiện hành](../docs/37_privacy_accounts_and_password_recovery.md).

> Cập nhật 19/11/2026: [baseline triển khai hiện hành](../docs/30_role_workflows_implementation.md). Luồng thật dùng URL theo vai trò /project-design; Word mới ưu tiên hơn gallery cũ. SMTP/TURN cấu hình theo môi trường.

Backend JavaScript ES Modules, Node.js 24, Express 5. Gồm auth cục bộ, nhóm, survey, chuyên gia, tệp private, Socket.IO, poll/task và scheduler. Frontend ReactJS ở ../frontend; MCP ở ../tools là công cụ phát triển.

Từ Git root:

~~~powershell
npm.cmd run setup:backend
npm.cmd run db:setup
npm.cmd run admin:create
npm.cmd run dev:backend
~~~

db:setup áp dụng migration vào **ProjectDesign2027_Dev** và **ProjectDesign2027_Test**, không xóa DB khác. Cần SQL Server và ODBC Driver 17 với Windows integrated authentication. Không tự seed account Dev; admin:create nhận tên/email/mật khẩu thật trong terminal và không có mật khẩu mặc định.

Cấu hình mẫu: [.env.example](.env.example). Secrets nằm trong .env được Git ignore; private files ở storage/ được Git ignore. Chỉ file Clean sau quét Defender mới tải/đính kèm được.

| Đường dẫn | Chức năng |
|---|---|
| src/auth, db | scrypt, SQL session/CSRF, kết nối parameterized, transaction |
| src/groups, surveys, experts | Membership/enrollment, biểu mẫu/aggregate, góp ý/lịch |
| src/collaboration, jobs | Chat/Socket, vote/snapshot, decision/task, deadline worker |
| src/files | Quarantine/scan, private ACL/download |
| src/platform, middleware | Ghép router, admin/notification, ProblemDetails |
| migrations | SQL 001–014 + checksum registry |
| scripts | Configure/migrate, admin CLI, syntax check |
| test | Foundation HTTP và luồng SQL/HTTP/Socket thật |

API gốc **/api/v1**, auth cookie + X-CSRF-Token. /health chỉ kiểm process. /api/v1/system/status trả stage=enhancement khi DB bật; khi DB tắt giữ contract foundation cũ.

~~~powershell
npm.cmd run check:backend
npm.cmd run test:integration
~~~

29 test nền tảng/query/dữ liệu mẫu/quyền tài khoản/bảo mật/Gmail; 92 test hồi quy/tích hợp. Integration assert DB_NAME=ProjectDesign2027_Test, fixture không ghi vào Dev. npm start chạy server không watch; npm run dev dùng watch. Build kiểm cú pháp JavaScript.

[Hướng dẫn đầy đủ, API/RBAC và bằng chứng](../docs/28_enhancement_implementation_and_operations.md). Production/SSO chưa triển khai.

API lịch cá nhân /api/v1/my-tasks/calendar nhận start/end ISO (UTC hoặc có offset), tối đa 8 ngày và trả đủ việc trong khoảng [start,end). /api/v1/my-tasks hỗ trợ filter=all/completed/incomplete/due-today, timeZone IANA, sort trước paging; giữ status cũ. Cùng ACL assignee/membership/enrollment. Suite integration chạy tuần tự vì dùng chung database Test; không seed Dev. [Chi tiết](../docs/30_role_workflows_implementation.md#bổ-sung-việc-của-tôi--20112026).

Bộ dữ liệu xem thử: npm.cmd run demo:seed -- --database ProjectDesign2027_Dev --allow-dev --with-files --credentials-file storage/demo-accounts.json (từ Git root). CLI riêng theo yêu cầu, không tự seed ở server. Namespace/id cố định, transaction, từ chối production/DB khác, chạy lại giữ nguyên dữ liệu và mật khẩu. [Danh sách chức năng và tài khoản](../docs/30_role_workflows_implementation.md#dữ-liệu-mẫu-để-xem-đầy-đủ-chức-năng--20112026).

Migration 012 bổ sung user_profiles. GET/PATCH /api/v1/auth/profile chỉ đọc/sửa hồ sơ của phiên hiện tại; PATCH hỗ trợ version để phát hiện xung đột, vẫn nhận name-only cho client cũ. Ảnh PNG/JPEG tối đa 5 MB phải thuộc người dùng và đã Clean; ảnh hiện tại chỉ chia sẻ cho thành viên nhóm có enrollment đang hiệu lực, không công khai thông tin liên hệ. Chi tiết ở [baseline hiện hành](../docs/30_role_workflows_implementation.md#sắp-xếp-giao-diện-và-hồ-sơ-cá-nhân--20112026).

Quản lý tài khoản tách ở src/platform/accounts.js; GET chi tiết và version cho PATCH, lọc/sắp xếp parameterized trước paging. Danh sách khảo sát/yêu cầu/chuyên gia và dashboard bổ sung điều kiện có kiểm tra, giữ ACL. Không thêm migration sau 012. [Hợp đồng và kiểm chứng](../docs/32_ui_refinement_from_shopping_reference.md).

Danh mục học vụ tách catalog.js/catalog-service.js: API lọc/phân trang, khóa transaction, version và ràng buộc vòng đời. [Hợp đồng/ngoại lệ](../docs/33_academic_catalog_management.md). Schema giữ đến 012.

Thông báo hỗ trợ lọc/sắp xếp trước paging trong phạm vi user; unread tổng giữ tương thích thanh trên. [Hợp đồng](../docs/34_all_role_interface_consistency.md).

Metadata planningOpen/canEdit/canDelete theo gate ghi hiện hành; danh sách học phần loại enrollment đã mất role. [Rà soát và kiểm chứng](../docs/35_project_fit_review.md).

X-Project-Role tùy chọn thu hẹp roles của request vào một role thực trong phiên; role không được cấp trả 403. auth/me vẫn trả danh tính đầy đủ, client cũ không header giữ tương thích. Socket handshake nhận role cùng quy tắc. Bảng URL ở ../shared/navigation.js; thông báo/outbox chuẩn hóa URL theo người nhận, cả bản ghi cũ. Không đổi /api/v1 hoặc schema. [Hợp đồng đường dẫn và kiểm chứng](../docs/36_role_based_web_routes.md).
