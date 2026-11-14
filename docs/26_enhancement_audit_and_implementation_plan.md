# 26 — Audit và kế hoạch nâng cấp theo form

Ngày kiểm tra: **14/11/2026**, Asia/Saigon. Nguồn yêu cầu: [form người dùng cung cấp](25_enhancement_request.md). **Trạng thái: hoàn thành audit baseline; chủ dự án đã xác nhận SQL Server dev/test, tài khoản cục bộ, anonymous aggregate-only và dùng nhóm Project Design. Đã triển khai và kiểm chứng các phân hệ nâng cấp local; kết quả cuối ở docs/28, chưa nghiệm thu production.**

## 1. Baseline trước triển khai đã xác minh

| Phần | Bằng chứng | Kết luận |
|---|---|---|
| Frontend | 38 file source, 14 màn React; Vite/TypeScript, token/component dùng chung | Có nền UI tái sử dụng, dữ liệu mặc định là mock có nhãn demo |
| Backend | 5 file source Node.js/Express; 1 file test | Chỉ có /health và /api/v1/system/status; chưa có nghiệp vụ |
| Authentication | Login chỉ chọn persona demo; /api/v1/me chưa triển khai | Chưa có tài khoản, password/session, RBAC server hoặc SSO |
| Database ứng dụng | Không có driver DB, cấu hình kết nối, schema/migration hoặc ORM trong source | Chưa có database được ứng dụng sử dụng; schema docs/06 là đề xuất |
| SQL Server trên máy | Kết nối Windows integrated chỉ đọc thành công; version 16.0.1000.6 | Có thể đề xuất tái sử dụng máy chủ local |
| Database tên dự án | Kiểm tra chính xác ProjectDesign, ProjectDesignDev, ProjectDesign2027, ProjectDesign2027_Dev: không có kết quả | Chưa tìm thấy database ứng dụng trong bốn tên được kiểm tra; không suy ra các DB khác thuộc dự án |
| Tìm kiếm SQL | IsFullTextInstalled=0 | Chưa có SQL Full-Text; phải thiết kế tìm kiếm server phù hợp hoặc đề xuất cài riêng |
| MCP UI | 8 file source; SDK stdio hoạt động | Tái sử dụng design system và review hiện có |
| Git | Có .vscode/ chưa được theo dõi từ trước audit | Giữ nguyên, không đưa file ngoài tác vụ vào commit |

Không có migration hoặc dữ liệu ứng dụng cũ trong repo để chuyển đổi. Không tạo bảng/database, account hoặc dữ liệu nghiệp vụ trong giai đoạn audit.

## 2. Đối chiếu chức năng hiện có với form

| Yêu cầu mới | Có thể tái sử dụng | Phần còn thiếu |
|---|---|---|
| Khảo sát, chia sẻ ngoài, thống kê | SurveyMobile; Resource, Dialog, bảng, chart; DataAdapter | Survey builder/manager, public endpoint, DB responses, validation, chống trùng, báo cáo/export thật |
| Chuyên gia theo lĩnh vực | Shell giảng viên, form/empty/loading/error, component | Hồ sơ/lĩnh vực, phân công request, phản hồi, lịch hẹn, lịch sử và thông báo |
| Chat, tìm lịch sử | AppShell, list/input/dialog và cơ chế lỗi chung | Membership server, lưu tin, realtime, pagination/search/context và attachment |
| Bình chọn | Component lựa chọn, confirm dialog, biểu đồ | Poll/vote, kiểm leader, deadline server, transaction đóng/chốt, xử lý hòa |
| Nhiệm vụ liên kết quyết định | TaskBoard và component nhiệm vụ | Persist task, nhiều assignee, personal queue, duyệt hoàn thành, FK poll/decision và audit |
| Thông báo | Các component phản hồi UI | Notification inbox trong DB; producer cùng transaction với nghiệp vụ |
| Upload | UI có trạng thái minh chứng | Private storage, validation, quarantine/scanner, kiểm quyền tải và giới hạn |

Phiếu chấm rubric hiện tại phục vụ đánh giá học phần. Yêu cầu chuyên gia mới là xin góp ý/phỏng vấn; không coi hai workflow này là cùng một loại đánh giá hoặc tự thay quyền công bố điểm.

## 3. Những phần giữ nguyên

- Stack ReactJS/Vite/TypeScript ở frontend và Node.js/Express/JavaScript ở backend.
- Nguồn UI chuẩn frontend/src, MCP là công cụ phát triển; không tạo app thứ hai hoặc đổi framework.
- Design token, shell, responsive, Resource, ApiError, Dialog và các chart hiện có.
- API foundation và proxy /api cổng 5173 → 5080.
- Demo hiện hữu tiếp tục được nhận diện rõ; các phân hệ mới phải gọi API/DB thật, không lấy số liệu từ mock.
- Những nguyên tắc scope/ownership, điểm chưa chốt, bảo mật file và không nối danh tính với câu trả lời anonymous.

## 4. Các quyết định cần xác nhận trước khi triển khai

Form mục 12 yêu cầu: “Với những quyết định ảnh hưởng lớn đến dữ liệu, quyền truy cập hoặc kiến trúc, cần báo cáo và chờ xác nhận.”

| ID | Đề xuất cụ thể để duyệt | Lý do cần chốt |
|---|---|---|
| DEC-01 Database | SQL Server local đang chạy; database phát triển ProjectDesign2027_Dev và database test riêng. Kiểm tra target trước mọi migration, migration có version và không tự chạy ở startup production | Hiện chưa có DB ứng dụng; cần chọn engine và phạm vi được phép tạo |
| DEC-02 Tài khoản | Giai đoạn đầu đăng nhập email/mật khẩu cục bộ, password hash và session cookie HttpOnly; tài khoản nhiều vai trò, admin cấp quyền giảng viên/chuyên gia. Tạo admin bằng thao tác bootstrap có mật khẩu do chủ dự án cung cấp, không seed admin/password mặc định. SSO chỉ khi có cấu hình được cung cấp | Mọi module riêng tư phụ thuộc danh tính và RBAC thật |
| DEC-03 Khảo sát anonymous | Mặc định giữ hướng privacy của hồ sơ cũ: sinh viên tạo khảo sát xem aggregate; quyền đọc từng phản hồi/export raw cần được chốt. Tách quyền này khỏi quyền quản lý metadata | Form mới yêu cầu danh sách/chi tiết phản hồi, hồ sơ cũ hạn chế raw anonymous; chưa thể tự mở rộng quyền |

Không yêu cầu gửi mật khẩu hoặc secret qua chat. Khi triển khai sẽ hướng dẫn cấu hình cục bộ, Git bỏ qua secret.

Nhóm chat mặc định liên kết nhóm dự án; trưởng nhóm là membership. Nếu cần nhóm cộng tác độc lập hoặc quyền admin đọc nội dung riêng tư, phải ghi thành quyết định nghiệp vụ bổ sung. Việc chọn Node không tự chọn MongoDB, JWT hoặc framework mới.

## 5. Kế hoạch triển khai theo từng bước có kiểm tra

| Bước | Nội dung thực hiện sau khi chốt quyết định | Điều kiện chuyển bước |
|---|---|---|
| E0 — Audit | Kiểm source, API, DB, auth, UI, baseline tests; lưu form và báo cáo này | Baseline PASS; quyết định ảnh hưởng lớn được phản hồi |
| E1 — Nền dữ liệu và danh tính | Driver SQL, migrations, account/session, RBAC, group membership, bootstrap admin, HTTP adapter thật | Test đăng nhập/logout, session/CSRF, scope và migration trên DB test |
| E2 — Khảo sát xuyên suốt | CRUD/draft/clone/preview, câu hỏi, publish/pause/close, public/authenticated response, duplicate policy, report/export | Người ngoài gửi; response lưu DB; thống kê đúng; test hạn/đóng/lỗi/quyền/concurrent submit |
| E3 — Chuyên gia | Danh mục, profile nhiều lĩnh vực, request, accept/reject/need-info, draft/final response, lịch hẹn và inbox | Sinh viên gửi → đúng chuyên gia nhận → phản hồi → sinh viên xem, không lộ request khác |
| E4 — Cộng tác và biểu quyết | Chat membership, lưu tin, realtime reconnect/idempotency, tìm kiếm server, poll/vote, đóng theo giờ và snapshot kết quả | Không đọc nhóm khác; không vote trùng/sau hạn; chỉ leader tạo/khóa; hòa không tự chọn |
| E5 — Quyết định và nhiệm vụ | Leader xác nhận option, transaction tạo task/assignees, personal tasks, tiến độ, review/complete, notification | Không tạo task lặp; assignee đúng nhóm; chỉ leader duyệt; kiểm scope và trạng thái |
| E6 — Nghiệm thu | Regression UI, mobile, API/DB/concurrency, export/upload, tài liệu API/RBAC/ERD/deploy và hướng dẫn vai trò | Đối chiếu đủ 16 tiêu chí form; báo rõ giới hạn và phần chưa đạt |

Trong mỗi bước, làm backend, migration và UI của một luồng hoàn chỉnh rồi kiểm tra; không dựng trước 16 màn chỉ có nút giả. Thay đổi yêu cầu phải đồng bộ schema/API/UI/RBAC/test/ADR có liên quan.

## 6. Luồng nghiệp vụ dự kiến

```mermaid
flowchart LR
    Account["Tài khoản thật + phạm vi"] --> Survey["Tạo / phát hành khảo sát"]
    Survey --> Public["Chia sẻ link / nhận phản hồi"]
    Public --> Data["Database"]
    Data --> Stats["Thống kê và export theo quyền"]
    Account --> Expert["Chọn chuyên gia / gửi yêu cầu"]
    Expert --> Feedback["Tiếp nhận / phản hồi / lịch hẹn"]
    Feedback --> Notice["Thông báo trong ứng dụng"]
    Account --> Chat["Nhóm dự án / chat / tìm lịch sử"]
    Chat --> Poll["Leader tạo bình chọn"]
    Poll --> Close["Khóa server / snapshot kết quả"]
    Close --> Decision["Leader xác nhận; xử lý hòa"]
    Decision --> Task["Tạo task + assignees trong transaction"]
    Task --> Review["Thành viên cập nhật / leader duyệt"]
    Review --> Notice
```

## 7. Nguyên tắc thiết kế cho các bước sau

- Chỉ tạo bảng sau khi kiểm tra schema target. Các bảng Users/Groups/Tasks/Surveys trong tài liệu cũ là đề xuất, không được coi là bảng đã tồn tại.
- Reuse domain nhóm và nhiệm vụ; room chat tham chiếu nhóm, tránh hai nguồn membership có thể lệch quyền.
- Anonymous: không lưu FK tới account/invitation trong response; không log raw token/answer hoặc định danh nối được. Public không đồng nghĩa bảo đảm mỗi người thật chỉ gửi một lần; token một lượt hoặc account cho chế độ chống trùng mạnh.
- Survey schema bất biến khi đang nhận phản hồi; pause/close phải kiểm tra trên server ở transaction submit. Response rate chỉ tính khi có mẫu số đáng tin; public không giới hạn audience phải hiện chưa xác định thay vì bịa phần trăm.
- Search tin nhắn ở backend, luôn scope membership và phân trang; khi chưa có SQL Full-Text, có thể dùng phương án truy vấn phù hợp cho giai đoạn đầu và đo trước khi mở rộng.
- Deadline poll phải được kiểm tại transaction vote; worker đóng/snapshot dựa DB, xử lý lại được sau restart, không dựa timer browser.
- Một user một ballot; đa lựa chọn lưu item riêng, tách số người khỏi số lựa chọn. Tie không tự thắng. Xác nhận quyết định và tạo nhiệm vụ phải có uniqueness/idempotency.
- Overdue nên là cờ tính từ hạn và trạng thái, giữ được trạng thái In Progress/Pending Review; mapping workflow cũ/mới được chốt ở E1/E5.
- File đi qua pipeline private/quarantine/scan, không trả public storage URL. Khảo sát file, PDF/Excel và QR là phần có điều kiện trong form; CSV là luồng export cần triển khai.
- Video giai đoạn đầu là lịch hẹn + link phòng họp HTTPS do người có quyền cung cấp, không tự dựng WebRTC hoặc tạo phòng qua dịch vụ bên ngoài chưa cấu hình.
- Thông báo trong ứng dụng lưu DB và có trạng thái đọc; không giả lập email/push hoặc yêu cầu tài khoản dịch vụ ngoài khi chưa có hạ tầng.

Các mục này là đề xuất kỹ thuật/giả định để review; chưa là policy UEF hoặc kết quả triển khai.

## 8. Baseline đã kiểm tra ngày 14/11/2026

| Kiểm tra | Kết quả |
|---|---|
| npm run build | PASS bundle frontend, cú pháp backend, build MCP |
| npm run check | PASS typecheck, 8/8 test API/config hiện hữu, MCP smoke/review |
| MCP smoke | PASS 11 tool, 2 prompt, 44 resource |
| MCP review UI | PASS 38 file, 0 error, 0 warning |
| MCP guidelines/business rules | Đã gọi qua SDK stdio cho all guidelines, survey và permissions |
| SQL local | Chỉ đọc kết nối Windows thành công; không có mutation SQL |
| Tính năng enhancement mới | Chưa triển khai/chưa nghiệm thu; không dùng baseline 8 test để đánh PASS 16 tiêu chí mới |

## 9. Báo cáo thay đổi giai đoạn audit

- Thêm bản form nguyên văn trong docs/25_enhancement_request.md.
- Thêm báo cáo audit và kế hoạch trong docs/26_enhancement_audit_and_implementation_plan.md.
- Cập nhật điểm đọc trong README, tài liệu tổng quan và bản nhớ dự án.
- API/database đã thay đổi: **không có**.
- Source frontend/backend đã thay đổi: **không có**.
- Phần còn thiếu: toàn bộ nghiệp vụ mới E1–E6; trước E1 cần trả lời DEC-01/02/03.
- Dự án hiện tại vẫn phải chạy được; thư mục .vscode/ chưa được theo dõi là thay đổi có sẵn, được giữ nguyên.

Thiết kế và quyết định đã chốt được cập nhật trong [27](27_enhancement_business_and_data_design.md). Nền auth đã có migration 001 trên dev/test và 4 HTTP integration tests SQL PASS; đây chưa phải nghiệm thu các module E2–E6.

## Kết quả sau triển khai

Các thiếu hụt trong bảng audit trên đã được triển khai theo [28 — Kết quả và vận hành](28_enhancement_implementation_and_operations.md). Giữ bảng baseline để truy vết trước/sau. SQL Dev/Test đã migrate 001–004; không seed Dev. Auth/RBAC, survey, expert, private files, nhóm/chat/poll/task và notifications dùng API/SQL thật. 8 foundation + 31 hồi quy/tích hợp đạt; MCP review 51 file không finding và browser desktop/mobile đã chạy. SSO, hosting production và học thuật rubric vẫn ngoài phần đã triển khai.
