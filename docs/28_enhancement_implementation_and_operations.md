# 28 — Bản triển khai và hướng dẫn vận hành nâng cấp

> **Hiện hành 19/11/2026:** Bản 19/11 mở rộng sang học vụ theo Word tại docs/30. Số 31 integration test/51 file MCP và quy tắc bản 14/11 bên dưới là mốc lịch sử. Xem [30 — Triển khai theo Word](30_role_workflows_implementation.md) và [31 — Nguồn yêu cầu](31_user_functional_requirements_source.md). Baseline có ngày cũ phía dưới giữ để truy vết lịch sử.

Cập nhật **14/11/2026**. Nguồn: [form nâng cấp](25_enhancement_request.md), [audit baseline](26_enhancement_audit_and_implementation_plan.md), [thiết kế nghiệp vụ](27_enhancement_business_and_data_design.md). Đây là trạng thái source và kiểm tra local; các quy tắc chấm điểm trong hồ sơ cũ vẫn là thiết kế riêng.

## 1. Phạm vi đã triển khai

| Phân hệ | React | Node.js / SQL Server |
|---|---|---|
| Tài khoản | Đăng ký sinh viên, đăng nhập/đăng xuất, menu theo vai trò | scrypt, phiên SQL, cookie HttpOnly, CSRF, nhiều vai trò, admin cấp quyền |
| Quản trị | Tìm tài khoản, cấp/thu hồi vai trò, khóa tài khoản, danh mục chuyên môn, tạo học phần/ghi danh | Không cho tự đăng ký quyền cao; giữ ít nhất một admin hoạt động |
| Nhóm Project Design | Tạo nhóm nháp, lời mời, thành viên, chuyển trưởng nhóm, rời nhóm, giảng viên duyệt | Enrollment và membership; một nhóm hiệu lực/học phần; tối đa 5, Active tối thiểu 3 |
| Khảo sát | Danh sách/lọc/phân trang; builder; sắp thứ tự; xem trước; nhân bản; phát hành/tạm dừng/đóng; chia sẻ | 7 loại câu hỏi, điều kiện câu trước, thời gian mở/đóng, validation và chống trùng, lưu transaction |
| Kết quả khảo sát | KPI thực, biểu đồ ngày/phân bố, lọc thời gian/trạng thái, chi tiết theo quyền, CSV | Anonymous chỉ aggregate; chặn raw API/export; bảo vệ nhóm nhỏ dưới 5 |
| Chuyên gia | Tìm/lọc lĩnh vực, hồ sơ nhiều lĩnh vực, ảnh và trạng thái tiếp nhận | Profile/category từ SQL; admin cấp vai trò; file ảnh private |
| Yêu cầu góp ý | Nháp/gửi/bổ sung/hủy; tiếp nhận/từ chối; soạn nháp và gửi kết quả | Đúng sender/assigned expert; phiên bản; phản hồi chính thức bất biến; lịch sử và thông báo |
| Phỏng vấn video | Đề xuất/xác nhận/đổi/hủy lịch, đường dẫn họp, ghi tổng kết | UTC; tránh trùng lịch chuyên gia; chỉ bên nhận đề xuất xác nhận; cần buổi họp hoàn thành trước kết quả cuối |
| Chat | Menu Tin nhắn nhóm riêng, danh sách hội thoại/bản xem trước/tin chưa đọc; hai tài khoản realtime, lịch sử/cursor, tệp, tìm từ khóa/người/ngày, mở ngữ cảnh | Socket.IO + SQL session/CSRF; membership khi join; lưu trước phát sự kiện; clientId chống gửi lặp |
| Bình chọn | Leader tạo/khóa; chọn một/nhiều; chính sách đổi phiếu; kết quả; lập nhiệm vụ từ quyết định | Một ballot/người; deadline server; snapshot đóng; transaction quyết định + tasks; không tự chọn khi hòa |
| Nhiệm vụ | Nhóm/cá nhân; nhiều người nhận; tiếp nhận/tiến độ/nộp; leader duyệt/trả sửa; comment/tệp/lịch sử | Version check; khóa group trước task; tất cả assignee nộp mới chờ duyệt; liên kết FK tới quyết định/poll |
| Tệp/thông báo | Upload có trạng thái; tải qua quyền; inbox đánh dấu đọc | PNG/JPEG/PDF ≤20 MiB, magic/MIME, quarantine → Defender scan → Clean; tên lưu ngẫu nhiên, không static |

**Không dùng dữ liệu mock trong /lam-viec hoặc /khao-sat-cong-khai.** Các URL màn UI kit trước đây vẫn là demo có nhãn, mặc định adapter mock của gallery được giữ nguyên. Các phân hệ học thuật cũ như rubric/điểm/báo cáo học phần chưa được chuyển thành nghiệp vụ SQL trong lần nâng cấp này.

## 2. Cấu trúc source

- frontend/src/adapters/platform.ts: DTO, API client, CSRF trong bộ nhớ, upload/download. Không lưu password/token vào localStorage.
- frontend/src/workspace/: shell/identity thật, shared form, surveys, experts, groups, chat, polls, tasks, admin.
- frontend/src/styles/workspace.css: dùng token hiện có; responsive desktop/mobile.
- backend/src/auth, db, groups, surveys, experts, files, collaboration, jobs, platform: module Node.js ES Modules/Express.
- backend/migrations/001–004: identity; domain; ảnh/lịch; tính toàn vẹn command và báo cáo assignee.
- backend/test/integration/flows.test.js: HTTP + Socket + SQL thật trong database Test.
- tools/uef-pd-ui-mcp/: công cụ phát triển/read-only; mirror kit được sinh từ frontend, không phải backend ứng dụng.

## 3. Cài và chạy local

Yêu cầu: Node.js 24 (máy đã kiểm tra 24.13.0), SQL Server (máy hiện có MSSQLSERVER 16.0.1000.6), ODBC Driver 17, Windows integrated authentication có quyền tạo đúng hai DB dev/test. Upload cần Windows Defender hoạt động hoặc FILE_SCANNER_PATH trỏ tới MpCmdRun.exe phù hợp.

Chạy tại Git root:

~~~powershell
npm.cmd run setup
npm.cmd run db:setup

# Nhập tài khoản thật và mật khẩu 12+ ký tự trong terminal.
# Không có account/password quản trị mặc định.
npm.cmd run admin:create

# Terminal 1
npm.cmd run dev:backend

# Terminal 2
npm.cmd run dev:frontend
~~~

- Workspace thật: http://127.0.0.1:5173/lam-viec
- Tin nhắn nhóm: http://127.0.0.1:5173/lam-viec/tin-nhan (chọn nhóm hoặc mở /tin-nhan/:id).
- Form công khai: /khao-sat-cong-khai/:slug
- UI kit demo: http://127.0.0.1:5173/thu-vien-giao-dien
- Health: http://127.0.0.1:5080/health (kiểm tiến trình).
- System: /api/v1/system/status; khi DB enabled: stage=enhancement, auth/DB=true. Khi tắt DB: contract foundation cũ.

db:setup tạo/đọc backend/.env bị Git bỏ qua, sinh secret ngẫu nhiên nếu thiếu, giữ secret đang dùng, bật DB local và áp dụng migration vào đúng ProjectDesign2027_Dev / ProjectDesign2027_Test. Lệnh từ chối cấu hình production hoặc DB ngoài danh sách. Migration kiểm checksum, khóa schema, từ chối schema lạ; chạy lại không xóa dữ liệu và không sửa migration đã áp dụng. Không tự migrate khi khởi động API.

**Setup không tự seed dữ liệu hoặc tài khoản vào Dev.** Người dùng tự đăng ký sinh viên. Admin tạo học phần, cấp vai trò giảng viên/chuyên gia, ghi danh; sinh viên mới tạo/tham gia nhóm. Chuyên gia tự hoàn thiện hồ sơ và chọn lĩnh vực do admin tạo.

## 4. Cấu hình

Mẫu ở [backend/.env.example](../backend/.env.example). Mặc định bind loopback, API 5080, Vite 5173; proxy /api và /socket.io. API_PROXY_TARGET của frontend đổi đích proxy local. Với frontend origin khác, sửa CORS_ALLOWED_ORIGINS tương ứng.

| Biến | Ý nghĩa |
|---|---|
| DB_ENABLED | true bật API nghiệp vụ; false chỉ foundation |
| DB_SERVER / DB_NAME / DB_AUTH | SQL instance / Dev hoặc Test / windows hoặc sql |
| DB_ODBC_DRIVER | Driver Windows integrated; máy đã kiểm tra Driver 17 |
| DB_USER / DB_PASSWORD | Chỉ cho SQL auth; giữ trong env riêng |
| DB_TRUST_CERTIFICATE | true chỉ cho local certificate; production dùng chứng chỉ tin cậy |
| SESSION_SECRET / SURVEY_HMAC_SECRET | Tối thiểu 32 ký tự; db:configure sinh ngẫu nhiên; không rotate tùy tiện làm mất phiên/dedupe |
| CORS_ALLOWED_ORIGINS | Danh sách origin chính xác, không wildcard; Socket dùng cùng danh sách |
| STORAGE_ROOT | Thư mục private, tính từ cwd backend nếu đường dẫn tương đối |
| FILE_SCANNER_PATH | Tùy chọn MpCmdRun.exe; Windows tự tìm Defender; không có scanner → không cho tải/đính kèm |
| TRUST_PROXY | Mặc định false; loopback chỉ khi có reverse proxy tin cậy ngay trên cùng máy |
| NODE_ENV | production bật Secure cookie và đóng CORS mặc định |

Phiên tối đa 8 giờ; rate limit auth theo IP trong process. Các giá trị 8 giờ, 7 ngày lời mời, 20 MiB, ngưỡng privacy 5 và nhịp scheduler 3 giây là lựa chọn kỹ thuật của bản triển khai, không phải quy định chính thức UEF.

## 5. Hợp đồng API hiện thực

Tiền tố **/api/v1**. JSON; cookie phiên, X-CSRF-Token cho mutation có đăng nhập. GET /auth/csrf trả token của phiên, register/login thay session và trả user/token mới. Lỗi ProblemDetails có detail an toàn; HTTP 401/403/404/409/410/422/429 theo tình huống. UUID, enum, độ dài và trường không biết được kiểm ở server. Version là số hiện tại từ GET cho request/task command; stale →409.

| Nhóm | Endpoint chính |
|---|---|
| Auth | GET /auth/csrf, POST /auth/register, /auth/login, /auth/logout; GET /auth/me hoặc /me |
| Admin | GET/PATCH /admin/users(/:id), POST /admin/courses, GET/POST /admin/courses/:id/enrollments |
| Category/profile | GET /expertise-categories; GET/POST/PATCH/DELETE /admin/expertise-categories(/:id); GET/PUT /expert-profile; GET /experts(/:id); PATCH /admin/experts/:id |
| Groups | GET/POST /groups, GET/PATCH /groups/:id; POST /groups/:id/invitations, /activate; DELETE /groups/:id/members/:userId; GET /group-invitations; POST /group-invitations/:id/accept hoặc decline |
| Survey owner | GET /surveys/overview, GET/POST /surveys, GET/PATCH/DELETE /surveys/:id, POST /clone hoặc /transition |
| Survey results | GET /surveys/:id/statistics, /responses, /responses/:responseId, /export?mode=aggregate hoặc responses; PATCH /responses/:responseId |
| Public | GET /public-surveys/:slug, POST /public-surveys/:slug/responses |
| Requests | GET/POST /evaluation-requests, GET/PATCH /:id, POST /:id/action, PUT /:id/response, POST /:id/response/submit |
| Appointments | POST /evaluation-requests/:id/appointments; POST /:id/appointments/:appointmentId/action |
| Chat | GET /chat-groups (page/pageSize/search, last message, unreadCount, chỉ member có enrollment); GET/POST /groups/:id/messages; GET /messages/search, /messages/:messageId/context; POST /messages/read |
| Poll | GET/POST /groups/:id/polls; GET /polls/:id; POST /vote, /close, /confirm |
| Task | GET /my-tasks; GET/POST /groups/:id/tasks; GET/PATCH /tasks/:id; PATCH /progress; POST /action, /comments |
| Files | POST /attachments (multipart field file), GET /attachments/:id và /download |
| Notification | GET /notifications, POST /notifications/:id/read |

Danh sách lớn dùng page/pageSize (tối đa 100), các danh sách hỗ trợ search/status tùy route; chat dùng before/after cursor và search có senderId/from/to. Hiện poll/group picker tải danh sách nhóm/poll của phạm vi, chưa có SQL Full-Text (tìm chat bằng LIKE parameterized, escape wildcard).

Survey payload có title, description, audience, groupId, anonymous, accessMode, duplicatePolicy, opensAt/closesAt, audienceSize và questions. Question có id/prompt/description/type/required/options/min/max/condition. type: short, long, single, multiple, rating, yesno, date. condition tham chiếu câu đứng trước; giá trị option ID được đổi đúng khi clone. Public POST có submissionId UUID, answers theo question ID, consent=true; receipt không chứa responseId.

Task tạo có commandId UUID ổn định, title/description/priority/startsAt/dueAt/assigneeIds/attachmentIds/asDraft. Chốt poll nhận optionId thắng duy nhất, note, tasks[]. Cùng commandId với cùng nội dung trả kết quả cũ; nội dung khác →409. Quyết định và toàn bộ tasks commit chung hoặc rollback chung. Poll hòa/không có phiếu →409, không tạo task.

Realtime: handshake auth.csrfToken + session cookie; group:join {groupId} có ack, group:leave. Server phát chat:message sau khi lưu, poll:changed sau vote/close. Client bắt reconnect và đọc lại SQL để bù tin. Thu hồi thành viên rời room; role thay đổi hoặc logout ngắt socket. GET polling cùng nguồn sau Vite được kiểm Host và Sec-Fetch-Site khi không có Origin; handshake có Origin phải khớp cấu hình.

## 6. Quyền và tính riêng tư

- Global role không thay enrollment/ownership/membership. Admin không tự có quyền chat, raw survey anonymous, private expert request hoặc duyệt học thuật.
- Khảo sát anonymous không lưu respondent_id, không nối response với dedupe key. Hash/HMAC chống trùng tách bảng, không có FK response. Người tạo chỉ xem/xuất tổng hợp; mọi raw endpoint và raw CSV đều bị chặn.
- Ngưỡng bucket nhỏ được che, cả số lượt trả lời riêng câu đó; trend có ngày nhỏ cũng được che. Tổng số phản hồi vẫn là số thực. Không tự suy số người hoặc tỷ lệ khi dữ liệu không đủ.
- Khảo sát Public + không anonymous có thể nhận khách chưa đăng nhập, khi đó respondent chưa xác định. Account duplicate policy chỉ hợp lệ với Authenticated. Browser policy là best effort, không thể bảo đảm một người dùng nhiều thiết bị.
- Nháp yêu cầu chỉ người tạo đọc; nháp phản hồi/file chuyên gia chỉ chuyên gia đọc đến khi gửi. Request chỉ student owner và assigned expert được xem, Completed bất biến.
- Tệp nằm ngoài static, chỉ Clean tải được qua ACL; không trả đường dẫn lưu. MIME/magic và extension được chuẩn hóa; URL họp chỉ HTTPS Meet/Teams/Zoom.
- Leader quản lý poll và duyệt task; assignee chỉ cập nhật phần mình. Nháp task không lộ cho thành viên thường. Inactive enrollment bị chặn cả chi tiết và personal queue.
- Serial transaction, unique constraint, version và command hash kiểm tra ở server. Không chỉ ẩn nút phía React.

## 7. Kiểm chứng đã thực hiện

| Kiểm tra | Kết quả local |
|---|---|
| Migration Dev/Test và chạy lại | 001–004 được áp dụng; db:setup chạy lại thành công, giữ dữ liệu |
| React typecheck và build | Đạt; lazy chunk workspace, giữ demo |
| Backend syntax + HTTP foundation | 8/8 đạt |
| SQL/HTTP/Socket + validation hồi quy | 31/31 đạt, chỉ DB Test; có scanner Defender thực |
| MCP stdio smoke | 11 tool, 2 prompt, 57 resource |
| MCP review | 51 file, 0 error, 0 warning sau sửa token/label và false positive bộ lọc |
| Browser khảo sát | Tạo nháp → phát hành có confirm → trả lời public → aggregate privacy → CSV |
| Browser cộng tác | Hai user chat realtime → search/context; leader vote/close/confirm → task → nhận/tiến độ/nộp/duyệt |
| Browser chuyên gia | Directory filter → nháp/gửi → expert nhận → nháp riêng → gửi cuối → student xem |
| Browser admin | Cấp quyền có confirm, thêm category và đọc enrollment thật |
| Responsive | Desktop và mobile 390×844 cho khảo sát/task/kết quả expert; không tràn ngang |
| Dữ liệu | Không tự seed Dev khi setup; nhóm xem thử riêng được chủ dự án yêu cầu tạo; fixture/ảnh/env/storage bị Git ignore |

Lệnh tái kiểm tra:

~~~powershell
npm.cmd run build
npm.cmd run check
npm.cmd run test:integration
~~~

test:integration luôn chọn ProjectDesign2027_Test và assert DB_NAME trước khi tạo fixture. Nó tạo dữ liệu kiểm thử riêng với định danh ngẫu nhiên; không truncate/reset database khác. Screenshot/kịch bản browser local ở output/playwright/ bị bỏ qua Git.

31 ca bao gồm identity/CSRF/logout/role; mọi loại survey/anonymous/raw/chống trùng/clone điều kiện; expert nhiều lĩnh vực/private draft/file/written/video/đổi lịch/trùng lịch; group capacity/role/enrollment; chat realtime/search/isolation; freeze poll/tie/deadline không cần browser; decision/task idempotency; nhiều assignee; stale writes/concurrency; thu hồi member/enrollment; validation option ID/ngày.

## 8. Giới hạn và việc vận hành tiếp theo

- Chưa nối SSO UEF, email/SMS, lịch ngoài, dịch vụ tạo video room hoặc công bố điểm học phần. Meeting URL do hai bên cung cấp.
- Xuất **CSV** đã triển khai. Excel/PDF/QR không được dựng nút giả; câu hỏi survey upload chưa hỗ trợ, tệp có trong chat/request/task/profile.
- Chưa triển khai hosting production, kiểm tải/quy mô lớn, backup/restore drill, antivirus Linux, retention tự động hoặc gửi thông báo ngoài ứng dụng. API/backend hiện chạy local.
- SQL LIKE search phù hợp bản local hiện tại; Full-Text chưa cài. Danh sách group/poll và activity dài cần đo trước khi mở quy mô lớn.
- Giới hạn auth theo IP trong một process; nếu chạy nhiều instance cần rate-limit tập trung và Socket.IO adapter chung. Chưa kiểm thử cấu hình multi-instance.
- Trước production: HTTPS/reverse proxy tin cậy, cấu hình origin, Secure cookie, SQL account ít quyền + chứng chỉ thật, private storage có backup/scanner, chiến lược retention và restore. Không dùng cấu hình trust certificate local như cấu hình production.
- Lưu bản nháp trước khi gửi chính thức. Nếu gặp 409, nội dung thao tác đang thất bại được giữ để người dùng kiểm tra; tải lại trạng thái trước khi tiếp tục. Không tự ghi đè dữ liệu mới.

Các xác nhận kỹ thuật đã nhận không thay thế phê duyệt quy định đào tạo, công thức điểm hoặc chính sách dữ liệu cấp trường.

## 9. Chat dễ truy cập — cập nhật theo yêu cầu xem giao diện

Menu **Tin nhắn nhóm** mở trực tiếp danh sách cuộc trò chuyện và khung chat. Dashboard sinh viên có nút **Nhắn tin với nhóm**. Cuộc trò chuyện vẫn dùng chính nhóm Project Design; không mở quyền xem nhóm khác. API /chat-groups lọc role + enrollment + membership, có phân trang/search và dữ liệu lastMessage/unreadCount từ SQL. Từ chat có liên kết Thành viên, Bình chọn, Nhiệm vụ.

Tin của mình nằm bên phải, người khác bên trái; Enter gửi, Shift+Enter xuống dòng, có tệp và tìm lịch sử theo từ khóa/người/ngày. Khi tải tin cũ giữ vị trí cuộn. Route chat cũ /nhom/:id/chat vẫn hoạt động. Browser đã kiểm tra hai tài khoản Dev nhắn hai chiều, giữ nhiều dòng, tìm/ngữ cảnh, tải lại vẫn có tin, mobile 390px không tràn ngang và chỉ leader có nút tạo poll. Hai ca API bổ sung kiểm inbox đúng scope/phân trang và read cursor.

Chủ dự án đã xác nhận tạo một nhóm xem thử riêng và tài khoản sinh viên thứ hai trong **Dev** để thử chat. Đó là thao tác bootstrap riêng được yêu cầu, không được thêm vào seed/startup hoặc tự tạo lại khi clone. Nhóm hai thành viên giữ trạng thái **Draft**; quy tắc Active 3–5 không bị nới. Thông tin đăng nhập không ghi vào source/tài liệu GitHub.
