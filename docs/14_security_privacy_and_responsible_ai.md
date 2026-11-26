# 14. Bảo mật, quyền riêng tư và ranh giới dữ liệu

> **Phân cấp mới 26/11/2026:** Học phần là danh mục độc lập; mỗi lớp học phần thuộc một học phần và một học kỳ. Ghi danh/nhóm/nhiệm vụ/điểm theo lớp; các ID courses cũ được giữ làm ID lớp. [Mô hình, quyền, schema 022 và API/UI hiện hành](51_subjects_course_classes_and_semesters.md) thay cách gộp học phần và lớp ở nội dung lịch sử phía dưới.

> **Cập nhật 26/11/2026:** Nhóm thống nhất trong học phần, nhiều tư cách thành viên; giảng viên duyệt thành lập trước, bầu trưởng nhóm tùy chọn sau. Cấu hình sĩ số/hoạt động theo loại nhóm, riêng Project giữ 3–5 suất sinh viên và một suất hiệu lực mỗi học phần. [Yêu cầu, trạng thái, quyền, schema 021 và API hiện hành](46_course_group_hierarchy.md) thay các quy tắc bầu trước duyệt/một nhóm cho mọi loại ở baseline cũ phía dưới.

**Tổng quan và checklist AI 21/11/2026:** Menu ngang theo vai trò, trung tâm công việc và checklist riêng cho người được giao; schema 018. [Luồng và hợp đồng](40_work_center_and_horizontal_menu.md).

**Chat và AI bình chọn 21/11/2026:** Giao diện theo ảnh mẫu, hội thoại/bảng tin, bốn loại bình chọn và trợ lý phân loại cục bộ; schema đến 017. [Luồng, quyền, API và kiểm chứng](39_group_chat_and_ai_polls.md).

**Gmail theo dự án mẫu 21/11/2026:** Đã có form cấu hình, verify/gửi thử, HTML, lịch sử và chính sách email mẫu được phép; schema đến 014. Hiện kiểm chứng bằng SMTP cục bộ. [Hướng dẫn hiện hành](38_gmail_from_shopping_reference.md).

**Cập nhật bảo mật/tài khoản 21/11/2026:** Chính sách theo đề tài, 28 tài khoản mẫu theo Word, khôi phục mật khẩu tạm ngẫu nhiên và SMTP thử nghiệm; schema đến 013. [Nguồn, luồng, API và kiểm chứng](37_privacy_accounts_and_password_recovery.md).

**Đường dẫn hiện hành 21/11/2026:** Website dùng /project-design/{vai-tro}/{man-chinh}/{man-con}; bốn vai trò có không gian riêng. /lam-viec là hợp đồng nội bộ/alias cũ. [Bản đồ URL, tương thích và kiểm chứng](36_role_based_web_routes.md).

> **Cập nhật 21/11/2026 — danh mục học vụ:** Danh sách/form/chi tiết học kỳ và học phần, bộ lọc cơ bản/nâng cao, phân trang, ràng buộc thời gian/version/xóa và kiểm chứng tại [33 — Quản lý học kỳ/học phần](33_academic_catalog_management.md). Giữ bốn role, schema đến 012 và quyền học thuật hiện hành.

> **Hiện hành 19/11/2026:** Admin không tự đọc chat/anonymous raw/góp ý riêng. Instructor đúng enrollment xem phản hồi final gắn nhóm; anonymous chỉ aggregate. Điểm nháp không trả sinh viên, peerGrades mặc định tắt. Private/Clean/50 MB. Video consent/ACL/15 phút; SMTP secrets chỉ .env. Xem [30 — Triển khai theo Word](30_role_workflows_implementation.md) và [31 — Nguồn yêu cầu](31_user_functional_requirements_source.md). Baseline có ngày cũ phía dưới giữ để truy vết lịch sử.

> **Cập nhật 14/11/2026:** Đã thực thi server RBAC + ownership/enrollment, anonymous aggregate-only, file private Clean, version/idempotency và audit ở module nâng cấp. Không suy từ đây rằng đã audit bảo mật/production toàn hệ thống. [Bản triển khai, API và kiểm chứng](28_enhancement_implementation_and_operations.md).

**Stack hiện hành 06/11/2026: ReactJS + Node.js/Express theo yêu cầu người dùng và ADR-014.** Các ví dụ/công nghệ/lệnh .NET, EF, Identity, Razor hoặc IIS trong baseline bên dưới là lịch sử, không dùng làm hướng dẫn chạy hiện tại. Xem [09 — Source](09_codebase_structure.md), [24 — Setup](24_frontend_backend_setup.md). Quy tắc nghiệp vụ/bảo mật độc lập framework vẫn phải giữ.

[PROPOSED] Thiết kế áp dụng cho hệ thống web quản lý Project Design; chưa kiểm chứng bằng phần mềm chạy thật. [SOURCE] Sinh viên, giảng viên và người được mời khảo sát tham gia quy trình; nguồn không quy định chi tiết mô hình quyền, mức ẩn danh hoặc chính sách lưu trữ. Tất cả các quyết định dưới đây cần xác nhận trước pilot.

[IMPLEMENTED 21/11/2026] Responsible AI: trợ lý phân loại bình chọn chạy cục bộ, có từ chối và người duyệt, không tự động phán xét hay gửi dữ liệu học tập tới dịch vụ AI; không dùng AI cho điểm hoặc tỷ lệ đóng góp. Ranh giới công thức xác định và phê duyệt điểm ở [05](05_ai_model_design.md).

## 1. Tài sản, vùng tin cậy và nguyên tắc

Tài sản cần bảo vệ gồm định danh sinh viên, enrollment/membership, bài nộp và file, feedback, điểm chưa công bố, peer review, danh sách người được mời, câu trả lời khảo sát, session, secrets và backup. Không coi GUID, URL khó đoán hoặc nút ẩn trên UI là quyền truy cập.

[PROPOSED] Mỗi request được kiểm tra cả **role + relationship + resource state** ở server; mặc định từ chối. Scope được áp dụng trước phân trang, đếm, aggregate và tải file. Hướng này dựa trên nguyên tắc quyền tối thiểu và kiểm tra từng request của [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), đã đọc ngày 2026-11-02.

Vùng tin cậy: browser là đầu vào không tin cậy; Web/Application chịu trách nhiệm policy; SQL/private storage chỉ service account truy cập; scanner không quyết định quyền đọc; Operator/DBA là quyền hạ tầng cần tách và kiểm soát. API background/export được áp cùng policy, không mặc định là tin cậy vì không có UI.

## 2. Vai trò và quan hệ phạm vi — RULE-14

| Vai trò | Nguồn/vị trí | Scope đề xuất và giới hạn |
|---|---|---|
| Instructor | [SOURCE] Giảng viên phụ trách | Chỉ CourseOfferings được phân công; quản lý nhóm, duyệt report, rubric/evaluation/contribution và mở khảo sát trong scope |
| Student | [SOURCE] Sinh viên | Học phần ghi danh và nhóm đang hiệu lực của mình; trưởng nhóm là GroupMembers.IsLeader, không phải global role |
| Reviewer | [SOURCE] Có giảng viên chuyên môn được lấy ý kiến; [PROPOSED] quyền đăng nhập riêng | Chỉ nhóm được ReviewerAssignments gán; đọc nội dung đã cho phép và feedback; không mặc định xem cả lớp, peer review hoặc điểm |
| ExternalRespondent | [SOURCE] Đối tượng khảo sát; [PROPOSED] invitation capability | Chỉ form khảo sát được mời, trong hạn và chưa consume; không có quyền xem nhóm, respondent list hoặc kết quả |
| Admin | [PROPOSED] Vận hành danh tính/học phần | Quản trị tài khoản, phân vai, ghi danh và thông tin kỹ thuật; **không mặc định đọc/chấm điểm, bài nộp hoặc câu trả lời** |

Một tài khoản có thể được gán nhiều vai trò nhưng mỗi hành động phải chứng minh quan hệ tương ứng. Admin được gán Instructor của C1 thì quyền học thuật đến từ assignment Instructor C1, không đến từ Admin. Operator backup là phân quyền hạ tầng, không cần tạo thêm role học thuật; truy cập hạ tầng ngoài ứng dụng vẫn có thể đọc dữ liệu nên phải được giới hạn và audit vận hành.

## 3. Ma trận thao tác và ownership

Ký hiệu: C tạo; R đọc; U sửa; A phê duyệt/chuyển trạng thái; “—” từ chối mặc định. Archive là U có policy; không có xóa dây chuyền bài nộp/điểm.

| Tài nguyên / UI / API | Admin | Instructor trong scope | Student cùng nhóm | Reviewer được gán nhóm | ExternalRespondent |
|---|---|---|---|---|---|
| Tài khoản / UI-001 / API-001 | C/R/U thông tin quản trị | R/U bản thân | R/U bản thân | R/U bản thân | Chỉ invitation/session khảo sát |
| Học phần, enrollment / UI-002 / API-002 | C/R/U quản trị | R lớp phụ trách | R enrollment của mình; không đọc toàn roster mặc định | R thông tin tối thiểu phục vụ assignment | — |
| Topics / UI-003 / API-003 | — học thuật | C/R/U/A giao đề tài | R danh mục lớp và topic nhóm; đề xuất theo policy | R topic nhóm được gán | — |
| Groups / UI-004 / API-004 | — học thuật | R/A; archive có lý do | C Draft; leader U/gửi yêu cầu Active; member R | R nhóm được gán, trường tối thiểu | — |
| Invitation / UI-005 / API-005 | — | R/điều phối theo policy | Leader C; đúng invitee A accept/decline | — | — |
| Plan/milestone / UI-006 / API-006 | — | R; can thiệp có audit nếu được phép | Leader C/U; member R | R nội dung được cấp | — |
| Task / UI-007 / API-007 | — | R; can thiệp có audit theo policy | Leader C/U assignment; assignee U tiến độ; member R | R nội dung được cấp | — |
| ReportVersion / UI-008 / API-008 | — | R | Leader C/U Draft và nộp; member R snapshot | R bản được cấp quyền | — |
| Feedback / UI-009 / API-009 | — | C/R/A Reviewed/RevisionRequested/Approved | R feedback của nhóm, không thay tác giả | C/R nhận xét assignment, không A chính thức | — |
| Evidence / UI-010 / API-010 | — | R/download trong scope | C/R cùng nhóm; U metadata cho phép; chỉ Clean tải được | Download chỉ khi assignment cho phép resource tương ứng | — |
| Rubric / UI-011 / API-011 | — | C/R/U Draft; A version | R tiêu chí được công khai | — mặc định | — |
| Evaluation / UI-012 / API-012 | — | C/R/U Draft; A Finalized/Published | R G của nhóm và I của mình **Published** | — chấm/xem điểm mặc định | — |
| Contribution / UI-013 / API-013 | — | R peer; C/A Instructor C | C peer đúng vòng; R bản tự viết và C bản thân đã công bố; không xem peer nhận từ người khác | — | — |
| Survey / UI-014 / API-014 | — học thuật | C/R/U Draft; A Open/Close/Archive | Leader C/U Draft nhóm; member không tự Open | Chỉ form được mời | Chỉ form được mời |
| Survey response / UI-015 / API-015 | — | Tổng hợp theo privacy policy; raw chỉ nếu được duyệt | Submit bằng lời mời hợp lệ; chỉ tổng hợp được cấp | Submit bằng lời mời | Submit bằng lời mời |
| Dashboard / UI-016 / API-016 | Chỉ vận hành kỹ thuật không nội dung học thuật | R tổng hợp lớp phụ trách | R nhóm mình; không lộ peer/điểm người khác | Không có dashboard lớp mặc định | — |
| Audit / UI-017 / API-017 | R sự kiện kỹ thuật đã che theo quyền audit | R sự kiện học thuật trong scope theo policy | — | — | — |
| Backup / UI-018 / API-018 | Không endpoint công khai; Operator có quyền hạ tầng riêng | — | — | — | — |

[PROPOSED] UI-019/API-019 export và UI-020/API-020 notification là giai đoạn sau; không có quyền hoạt động mặc định trong MVP. Tất cả bảng quyền này là baseline thiết kế [NEEDS CONFIRMATION], nhất là ai được sửa Draft nhóm và Reviewer được đọc những minh chứng nào.

## 4. Kiểm soát đầu vào, phiên và HTTP

[PROPOSED] Dùng Identity cho mật khẩu/session; không viết cơ chế hash mật khẩu riêng. HTTPS; cookie Secure/HttpOnly, SameSite phù hợp luồng xác thực; kiểm tra session/security stamp khi vai trò hoặc tài khoản bị thu hồi. MFA cho tài khoản đặc quyền là lựa chọn cần xác nhận. Chính sách lockout, lifetime, reset và giới hạn đăng nhập là cấu hình; không ghi một con số thành quy định UEF.

Đối với cookie-auth, lệnh thay đổi dữ liệu phải có antiforgery token; GET không gây mutation, CORS không mở tùy ý. SameSite hỗ trợ chứ không thay token. Thiết kế này tham chiếu [OWASP CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html), đã đọc ngày 2026-11-02. API-015 dùng Authorization: SurveyToken theo tài liệu 13; capability không tự đính kèm như cookie, không chuyển sang session cookie và không fallback sang Identity để bỏ qua lời mời. Landing page nhận token qua fragment, giữ trong bộ nhớ và xóa fragment; không lưu localStorage hay đưa vào query/path/log. Nếu đổi sang cookie cho respondent về sau phải bổ sung CSRF trước triển khai.

Encode theo context qua Razor; không render Html.Raw từ feedback/survey answer/tên file. Trường có rich text chỉ mở nếu có sanitizer được xác minh và test; mặc định plain text. Truy vấn EF tham số hóa; raw SQL không nối chuỗi đầu vào. DTO allowlist không nhận UserId làm người thao tác, IsLeader/roles, raw/display score, IsApproved/PublishedAt hoặc storage key do client tự đặt.

API unauthenticated = 401; có role sai = 403; tài nguyên ngoài scope = 404; validation = 422; state/rowversion conflict = 409. MVC GET chưa đăng nhập có thể redirect login; form lỗi render validation an toàn hoặc xử lý theo [13](13_api_and_interface_contracts.md). Response không có stack trace, SQL/connection string hoặc dữ liệu đối tượng khác; dùng correlationId. Update có điều kiện thiếu If-Match trả 428 PRECONDITION_REQUIRED; token sai/hết hạn trả 410 không tiết lộ invitee. API error adapter ánh xạ CSRF sang403 ANTIFORGERY_FAILED, cần test thay vì dựa mặc định framework. Không cache chia sẻ response có điểm/phản hồi; private/no-store theo độ nhạy.

## 5. Chuỗi an toàn file — RULE-07

[PROPOSED] PDF/PNG/JPEG là allowlist ban đầu; 20 MiB/file và 100 MiB/nhóm là giá trị cấu hình cần xác nhận. Server đối chiếu extension, MIME và chữ ký nội dung, dùng tên lưu do server sinh, lưu ngoài wwwroot; scan trước khi cho tải. Đây là áp dụng cho minh chứng của dự án từ [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html), đã đọc ngày 2026-11-02.

Luồng riêng của dự án: upload có quyền → kiểm kích thước/quota → tạo metadata và tệp **Quarantined** → scanner Clean/Rejected → action tải qua policy ownership → stream nội dung với Content-Disposition attachment và nosniff. DB/file không có transaction chung nên cần trạng thái staging, cleanup orphan và reconciliation; không cho report submit tham chiếu file chưa Clean. Scan timeout giữ Quarantined, không tự chuyển Clean.

Không nhận đường dẫn vật lý từ browser; không phục vụ private storage như static folder. URL download chỉ chứa EvidenceId, mỗi request kiểm tra quyền lại; không tiết lộ storage key. Chặn HTML/SVG/executable/archive mặc định; filename hiển thị được encode. Bản file đã gắn ReportVersion không được thay bytes; thay minh chứng phải tạo Evidence mới. Backup và scanner account không có quyền công bố điểm.

## 6. Điểm và peer feedback

- Draft/Finalized score chỉ Instructor có scope được xem; Published G chia sẻ trong nhóm snapshot, I/C chỉ chính sinh viên tương ứng và Instructor. Leader không nhận thêm quyền đọc điểm cá nhân.
- Engine server tính điểm; rubric/membership/formula snapshot giữ bất biến. Chỉ Instructor phụ trách Finalized/Published; correction có lý do, rowversion và thay thế atomic, bản Published cũ còn hiển thị tới khi bản mới công bố.
- Peer reviews chỉ Instructor và người viết theo scope được đọc; danh tính/nguyên văn nhận xét từ người khác không hiển thị cho thành viên hay tổng hợp nhóm. Peer không tự trở thành điểm C; C phải Instructor IsApproved và PublishedAt.
- F không hoạt động tới khi công thức/thẩm quyền được xác nhận. Không gửi score/peer text vào telemetry hay query string, không xuất bảng chứa điểm chưa công bố.

## 7. Khảo sát và ẩn danh — RULE-12/13

[PROPOSED] Token invitation có entropy đủ do thư viện mật mã tạo, DB lưu hash; không lưu token thô trong audit/log/APM. Token chia sẻ thủ công trong MVP, không tự gửi email. Token sai/hết hạn/đã dùng không cho thêm response. Consume invitation và insert response/answers trong **một transaction**, có khóa/điều kiện update để một token chỉ ghi được một phản hồi kể cả hai submit đồng thời. Anonymous trả receipt thành công không có responseId. IdempotencyRecords dùng ActorScopeHash HMAC của capability và RequestDigest HMAC, ResourceId=NULL, ResponseMetadataJson chỉ receipt chung, không raw token/body/responseId. Cùng key/digest trả receipt cũ, khác body cùng key trả 409; record TTL hết không cho token Consumed tạo phản hồi thứ hai. User-auth mutations kiểm quyền hiện tại trước trả cached receipt; không biến replay thành đường vượt quyền.

Privacy mode phải chọn ở Draft và bất biến sau Open:

| Mode | Lưu định danh | Quyền đọc và giới hạn |
|---|---|---|
| Identified | Liên kết người trả lời theo schema đã thông báo và được duyệt | Chỉ người có quyền raw-response được duyệt; Student/Reviewer không đọc danh sách đáp viên |
| Anonymous | SurveyResponses.RespondentUserId/InvitationId=NULL; invitation chỉ đánh dấu ConsumedAt, không liên kết ResponseId | Chỉ tổng hợp mặc định; tránh log IP/token/correlation nối được với câu trả lời |

[NEEDS CONFIRMATION] Anonymous ở đây là **giảm liên kết định danh trong ứng dụng**, chưa bảo đảm chống suy đoán hoặc quản trị hạ tầng. DBA có thể tương quan timestamp/transaction; câu trả lời mở cũng tự tiết lộ tên. Không hứa “ẩn danh tuyệt đối”. Nếu cần bảo đảm mạnh, thiết kế kỹ thuật/tổ chức độc lập và xác minh riêng trước Open; không gắn nhãn vượt khả năng chứng minh.

[PROPOSED] minAggregateCount=5 là cấu hình mặc định cần xác nhận: aggregate chia sẻ Student/trưởng nhóm dưới 5 phản hồi phải che, kể cả SAMPLE 4; không trả exact count của nhánh nhỏ hoặc raw answer để client tự che. Instructor vẫn xem số tổng trong scope theo tài liệu 13, không mặc định đọc raw Anonymous. Đây không phải quy định UEF. Bộ lọc kết hợp không được dùng để suy ra cá nhân; xác nhận threshold trước pilot. Raw answer/export không bật cho leader; câu trả lời mở có hướng dẫn không nhập thông tin nhận dạng và được xem xét trước khi chia sẻ rộng. Không log raw response body; không đưa token vào query hoặc mã bên thứ ba; trang nhận token dùng Referrer-Policy hạn chế, token chỉ được gửi chủ động qua Authorization header cùng origin.

## 8. Vòng đời dữ liệu, audit và vận hành

[PROPOSED] Chỉ thu trường cần dùng; dữ liệu test là SAMPLE. Lưu thời điểm server UTC, hiển thị múi giờ đã chọn. Retention, quyền xem lịch sử và điều kiện xóa cần xác nhận với đơn vị quản lý; chưa tự đặt thời gian giữ như quy định pháp luật. Archive nhóm không cascade xóa report/evaluation/evidence. Purge phải có phê duyệt, xử lý references DB/file/backup phù hợp và biên bản; nếu có yêu cầu giữ thì không tự purge.

Audit bắt buộc cho membership/topic, bản nộp, rubric/finalization/publication, survey mode/open, quyền và thao tác nhạy cảm. Audit ghi actor/action/resource/time/correlation cùng transaction khi cùng DB, không chứa password, token thô, file bytes, peer text hoặc survey answers. App account chỉ append audit, không tự sửa/xóa; access tới audit giới hạn theo technical/academic scope.

Secrets nằm trong cơ chế cấu hình bảo vệ, không đưa vào repo, JSON sample hoặc log. Service account DB tối thiểu quyền; production migration dùng tài khoản triển khai riêng, không cho runtime DDL. Bảo vệ backup/keys và giới hạn operator; diễn tập restore theo [12](12_deployment_and_mlops.md). Với sự cố lộ điểm/token: hạn chế truy cập liên quan, thu hồi phiên/token, giữ bằng chứng không chứa dữ liệu thừa, xác định scope, khắc phục và thông báo theo quy trình đơn vị được duyệt; không tự gửi thông báo ra ngoài trong giai đoạn tài liệu.

## 9. Kiểm chứng và điểm cần xác nhận

TC-041–TC-045 kiểm tra cửa vào HTTP/file; TC-046–TC-051 kiểm tra publication/privacy/concurrency/time; TC-054–TC-056 kiểm tra khôi phục/retention/thu hồi quyền. Ma trận và chi tiết tại [11](11_testing_strategy.md). Threat review phải kiểm cả dashboard, count, autocomplete, download, error body, logs và export tương lai.

[NEEDS CONFIRMATION] Phê duyệt: quyền sửa/nộp báo cáo; ReviewerAssignments và quyền file; privacy mode/raw-response/threshold; thời gian retention; MFA/session; file limits/quota; người duyệt công thức/điểm; quy trình correction và ứng phó sự cố. Theo dõi theo mức ảnh hưởng ở [20](20_open_questions.md). Chưa có kiểm toán bảo mật hoặc xác nhận tuân thủ được thực hiện.

## Hồ sơ cá nhân và ảnh đại diện — 20/11/2026

[IMPLEMENTED] Hồ sơ liên hệ chỉ đọc/sửa bởi chủ phiên; không đưa điện thoại, ngày sinh hoặc địa chỉ vào danh sách nhóm/chat. Email/role chỉ đọc ở UI và bị từ chối trong body PATCH hồ sơ. Ảnh đi qua upload/scanner/ACL private; chỉ ảnh đại diện hiện tại được chia sẻ cho thành viên cùng nhóm có membership/enrollment hiệu lực, admin không có quyền xem ảnh mặc định. Audit chỉ lưu tên trường thay đổi. Gỡ/thay ảnh thu hồi đường truy cập theo nhóm vào ảnh cũ. [Hợp đồng hiện hành](30_role_workflows_implementation.md#sắp-xếp-giao-diện-và-hồ-sơ-cá-nhân--20112026).

## Hoàn thiện giao diện — 21/11/2026

[IMPLEMENTED] Bộ lọc thu gọn, biểu đồ theo dữ liệu/phân quyền, quản lý tài khoản theo ba nhóm; Nhân sự là admin hiện có. Hợp đồng API, quyền riêng tư, ngoại lệ và bằng chứng thực thi: [32 — Hoàn thiện giao diện và tham khảo Shopping](32_ui_refinement_from_shopping_reference.md).
