# 36 — Đường dẫn website theo vai trò và màn hình

**Cập nhật hai cổng đăng nhập 27/11/2026:** Cổng người dùng dành cho sinh viên, giảng viên, chuyên gia; cổng quản trị chỉ nhận tài khoản có role admin. URL workspace chưa xác thực tự chọn đúng cổng theo vai trò trên đường dẫn. [Hợp đồng và kiểm chứng](58_separate_login_portals.md).

**Cập nhật bảo mật/tài khoản 21/11/2026:** Chính sách theo đề tài, 28 tài khoản mẫu theo Word, khôi phục mật khẩu tạm ngẫu nhiên và SMTP thử nghiệm; schema đến 013. [Nguồn, luồng, API và kiểm chứng](37_privacy_accounts_and_password_recovery.md).

Ngày 21/11/2026. [IMPLEMENTED] Theo yêu cầu chủ dự án: đường dẫn gồm tên website / vai trò / màn chính / màn con nếu có. Giữ ReactJS/Vite frontend, Node.js/Express backend, SQL Server và bốn vai trò hiện có. Nguồn nghiệp vụ vẫn là [30](30_role_workflows_implementation.md) và [31](31_user_functional_requirements_source.md).

## Cấu trúc

Mẫu: /project-design/{vai-tro}/{man-chinh}[/{tai-nguyen}/{id}/{man-con}]. Không dấu tiếng Việt trong URL; id giữ nguyên định danh tài nguyên. Tên website là project-design. Các vai trò: student → sinh-vien, lecturer → giang-vien, expert → chuyen-gia, admin → quan-tri-vien. Trưởng nhóm vẫn là quyền trong nhóm của sinh viên.

| Phạm vi | Đường dẫn sau /project-design |
|---|---|
| Tổng quan mỗi vai trò | /{vai-tro}/tong-quan |
| Tài khoản và thông báo mỗi vai trò | /{vai-tro}/tai-khoan-ca-nhan; /{vai-tro}/thong-bao |
| Sinh viên: danh sách việc | /sinh-vien/nhiem-vu |
| Chi tiết việc student/lecturer trong scope | /{vai-tro}/nhiem-vu/:id/noi-dung, trao-doi, lich-su |
| Student/lecturer: học vụ | /{vai-tro}/hoc-vu/hoc-phan-cua-toi, xin-ghi-danh, khieu-nai |
| Chi tiết học phần | /{vai-tro}/hoc-vu/hoc-phan/:id/tong-quan, sinh-vien, de-tai, giao-moc |
| Hồ sơ nhóm học vụ | /{vai-tro}/hoc-vu/nhom/:id/ke-hoach, de-tai, bao-cao, y-kien, dong-gop, diem |
| Sinh viên: nhóm dự án | /sinh-vien/nhom; /sinh-vien/nhom/:id; các màn con nhiem-vu, binh-chon |
| Chi tiết bình chọn | /{vai-tro}/nhom/binh-chon/:id |
| Sinh viên: tin nhắn nhóm | /sinh-vien/tin-nhan[/:groupId] |
| Sinh viên: khảo sát | /sinh-vien/khao-sat; /moi; /:id; /:id/sua |
| Giảng viên đọc khảo sát được chia sẻ | /giang-vien/khao-sat/:id |
| Student/lecturer/expert: danh bạ | /{vai-tro}/danh-ba-chuyen-gia[/:id] |
| Góp ý: danh sách, chi tiết | /{vai-tro}/yeu-cau-gop-y; /:id/noi-dung, phan-hoi, lich-phong-van, lich-su |
| Chuyên gia: hồ sơ tiếp nhận | /chuyen-gia/ho-so-chuyen-gia |
| Admin: học vụ | /quan-tri-vien/quan-tri-hoc-vu/hoc-ky, hoc-phan, ghi-danh, tieu-chi, khieu-nai, email |
| Admin: danh mục chi tiết/form | /quan-tri-vien/quan-tri-hoc-vu/hoc-ky hoặc hoc-phan, nối /moi, /:id, /:id/sua |
| Admin: tài khoản sinh viên | /quan-tri-vien/quan-tri-he-thong/tai-khoan/sinh-vien |
| Admin: giảng viên và chuyên gia | /quan-tri-vien/quan-tri-he-thong/tai-khoan/giang-vien-va-chuyen-gia |
| Admin: nhân sự / tất cả | /quan-tri-vien/quan-tri-he-thong/tai-khoan/nhan-su hoặc tat-ca |
| Admin: chi tiết tài khoản | /quan-tri-vien/quan-tri-he-thong/tai-khoan/:id |
| Admin: lĩnh vực / ghi danh | /quan-tri-vien/quan-tri-he-thong/linh-vuc hoặc ghi-danh |

Các mục trong bảng chỉ mở nội dung/thao tác khi API cho phép. Ví dụ giao-moc cần giảng viên phụ trách và planningOpen; danh sách góp ý cá nhân có student/expert, lecturer đọc góp ý đã chia sẻ từ hồ sơ nhóm. URL không tự cấp quyền hoặc mở mọi mục cho mọi vai trò.

Phần công khai dùng nhánh cong-khai, đây là phạm vi truy cập, không phải role SQL:

- /project-design/cong-khai/dang-nhap và /dang-ky: sinh viên, giảng viên, chuyên gia.
- /project-design/cong-khai/dang-nhap-quan-tri: cổng riêng của quản trị viên.
- /project-design/cong-khai/khao-sat/:slug: URL chia sẻ, nội dung và clipboard dùng cùng đường dẫn.
- /project-design/cong-khai/thu-vien/...: gallery có nhãn demo, không tạo phiên hoặc quyền thật.
- /project-design là điểm vào, chuyển tới đăng nhập hoặc tổng quan vai trò đã được cấp.

Ví dụ local: http://127.0.0.1:5173/project-design/sinh-vien/nhiem-vu. Chưa có hosting production. Khi triển khai cần SPA fallback cho URL màn hình tới index.html, proxy /api và /socket.io tới Node; không đưa thư mục backend/storage/.env lên static host.

## Điều hướng và tương thích

[shared/navigation.js](../shared/navigation.js) là bảng chuyển đổi thuần dùng chung; .d.ts mô tả kiểu cho frontend. [WebRouter](../frontend/src/navigation/WebRouter.tsx) dùng Router/Navigator của React Router để ánh xạ URL trình duyệt sang hợp đồng route nội bộ hiện có. Menu, Link, navigate, query, tải lại, mở liên kết mới và history dùng cùng bộ chuyển đổi. Không thêm một BrowserRouter lồng bên trong.

/lam-viec/... là hợp đồng nội bộ và alias cũ, không còn URL chính để giới thiệu cho người dùng. Các alias gallery, khảo sát công khai cũ vẫn được nhận và thay bằng URL mới. Không thay endpoint /api/v1 hoặc dữ liệu định danh.

ModuleSections dùng studySection/courseSection/groupSection/taskSection/requestSection; quản trị dùng tab/adminSection/group. Bộ chuyển đổi đưa mục đang xem vào path, còn query giữ điều kiện lọc, sắp xếp, phân trang và returnTo. Mục trong canonical path có ưu tiên hơn query selector mâu thuẫn. Đóng/mở bộ lọc không tạo thêm route.

Một tài khoản nhiều role có bộ chọn vai trò thực đã được cấp. Chuyển vai trò có xác nhận lưu bản nháp; remount phần workspace theo role để bỏ dữ liệu và kết nối của vai trò cũ. Quay lại trình duyệt khôi phục role từ URL. Người chưa đăng nhập mở màn sinh viên/giảng viên/chuyên gia được đưa tới cổng người dùng; mở màn quản trị được đưa tới cổng quản trị, cùng `returnTo` an toàn. Đăng xuất chủ động về cổng tương ứng, tránh giữ màn của tài khoản trước.

## Phạm vi quyền, thông báo và thư

- HTTP workspace gửi X-Project-Role từ role trên URL. Middleware chỉ chấp nhận vai trò thực trong phiên, rồi thu hẹp roles của request; không cấp role. Auth/me vẫn trả đầy đủ quyền được cấp để bộ chọn hoạt động.
- Socket.IO gửi role trong handshake và kiểm lại role/membership khi tham gia nhóm hoặc thao tác video. Không dùng tên URL thay session, CSRF, ownership, enrollment, assignment, trạng thái hoặc version.
- Client API cũ không có header giữ hành vi hiện có; scope tài nguyên vẫn do server kiểm. Đây không phải cơ chế thu hồi quyền đã được cấp.
- Thông báo mới và email dùng URL canonical theo người nhận. Bản ghi cũ được chuẩn hóa khi đọc/gửi, gồm đúng phần góp ý/báo cáo/điểm. Không sửa hàng loạt dữ liệu lịch sử hoặc thêm migration.
- Vai trò không được cấp, role không tồn tại và đích returnTo ngoài ứng dụng không được dùng để vào workspace. Nếu quyền thay đổi, tải lại danh tính và chọn role còn hiệu lực.
- Vite chỉ cho đọc frontend/ và shared/, không mở toàn Git root để import bảng đường dẫn. MCP build sao chép shared/ vào kit sinh cục bộ và điều chỉnh import trong bản sinh.

## Kiểm chứng

- Frontend: 23 test, trong đó 5 test đường dẫn kiểm role/màn con, roundtrip, filter/hash, alias/public/gallery/returnTo và URL giả mạo; typecheck/build.
- Backend: 21 test nền tảng; 76 test SQL/HTTP/Socket/SMTP (4 test mới về thu hẹp role, roster đa vai trò, URL thông báo và quyền realtime nhóm/video). Integration chỉ ProjectDesign2027_Test, không seed Dev.
- Browser local desktop/mobile: menu bốn role, màn con học vụ/nhiệm vụ/góp ý/quản trị, tải lại, back, alias cũ, tài khoản nhiều role và đường dẫn sai quyền. Bổ sung đăng ký/đăng nhập trả lại màn con, logout, chia sẻ khảo sát, gallery và ngăn Vite đọc tệp backend.
- MCP smoke đạt 11 tool, 2 prompt, 94 resource; review 86 file: 0 lỗi, 0 cảnh báo. Kiểm 616 liên kết nội bộ, 13 JSON cấu hình/lockfile, diff và dữ liệu nhạy cảm không phát hiện vấn đề. Ảnh/log/fixture trong output/playwright, kit/dist/node_modules và dữ liệu storage không vào commit.

Đã chạy lại frontend 5173 và backend 5080 với cấu hình Dev hiện có; kiểm tra đăng nhập SQL, học vụ giảng viên và chuyển sang chuyên gia đạt, không seed dữ liệu mới. Bộ 76 test SQL đạt; sau khi bổ sung kiểm ngữ cảnh video, chạy lại riêng 4 test định tuyến/quyền đều đạt.

Gmail thật, SSO, TURN/Internet và production không thuộc kiểm chứng URL local này. Không đổi schema 001–012 hoặc quyền nghiệp vụ học thuật.

## Trợ lý AI — 25/12/2026

`/lam-viec/tro-ly-ai` ↔ `/project-design/{sinh-vien|giang-vien|chuyen-gia}/tro-ly-ai` (student, lecturer, expert; admin không vào). Một route, hai chế độ (ghép 27/12/2026, `frontend/src/workspace/ai-assistant-hub.tsx`):

- **Chức năng theo nhóm** (BT-AI-01..11, `features/ai`) — cửa chính của student/lecturer. Tham số: `chuc-nang` (khóa BT-AI), `nhom` (id nhóm) và tham số đối tượng của từng chức năng (`report`, `survey`, `topic`, `appointment`, `run`…).
- **Trợ lý tổng hợp** (báo cáo/phỏng vấn/nhiệm vụ/khối lượng, khung hai cột, chat nhúng cột phải) — mở khi URL có `workspace`, `tab=phong-van`, `session`/`requestId`, `reportId`, `taskId` hoặc `groupId` (và không có `chuc-nang`); expert luôn ở chế độ này.
- Công tắc trên đầu trang đổi chế độ và mang theo nhóm (`nhom` ↔ `groupId`). Không thêm sub-route; mapping ở `shared/navigation.js` (test `frontend/test/web-routes.test.js`). `Shared/WebNavigation.cs` của backend cần cùng phạm vi student/lecturer/expert. Xem [65](65_ai_assistants_ollama.md), [68](68_ai_assistant_consolidated.md).
- Góc dưới phải chỉ có một nút trợ lý (nhân vật, mọi role trừ admin); student/lecturer có thêm chế độ "Hỏi đáp học phần" (BT-AI-03 + cảnh báo AI) trong cùng khung.
