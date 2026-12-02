# 13 — API/action contracts và giao diện theo vai trò

> **Rà soát 26/11/2026:** Đối chiếu 76 mục chức năng Word và yêu cầu bổ sung; khôi phục bàn giao trưởng tạm thời trước khi rời, xử lý lời mời trùng và đồng bộ yêu cầu tham gia. [Ma trận, kiểm thử và các điều kiện chưa nghiệm thu thực tế](52_requirements_and_group_workflow_audit.md). Không suy đạt 100% từ số ca kiểm thử.

> **Phân cấp mới 26/11/2026:** Học phần là danh mục độc lập; mỗi lớp học phần thuộc một học phần và một học kỳ. Ghi danh/nhóm/nhiệm vụ/điểm theo lớp; các ID courses cũ được giữ làm ID lớp. [Mô hình, quyền, schema 022 và API/UI hiện hành](51_subjects_course_classes_and_semesters.md) thay cách gộp học phần và lớp ở nội dung lịch sử phía dưới.

> **Cập nhật 26/11/2026:** Nhóm thống nhất trong học phần, nhiều tư cách thành viên; giảng viên duyệt thành lập trước, bầu trưởng nhóm tùy chọn sau. Cấu hình sĩ số/hoạt động theo loại nhóm, riêng Project giữ 3–5 suất sinh viên và một suất hiệu lực mỗi học phần. [Yêu cầu, trạng thái, quyền, schema 021 và API hiện hành](46_course_group_hierarchy.md) thay các quy tắc bầu trước duyệt/một nhóm cho mọi loại ở baseline cũ phía dưới.

> Cập nhật 23/11/2026: [43 — giao diện nộp bài, bản soạn, lịch sử và quyền](43_assignment_submission_workspaces.md) là bổ sung hiện hành cho bài giảng viên và nhiệm vụ nhóm.

> Cập nhật 23/11/2026: menu ngang mở rộng và cảnh báo sớm theo kế hoạch đã triển khai theo [42 — luồng, thuật toán, quyền và API](42_header_navigation_and_early_progress.md). Đây là bổ sung mới; giới hạn AI/notifications trong baseline cũ phía dưới không thay hiện trạng mới.

**Tổng quan và checklist AI 21/11/2026:** Menu ngang theo vai trò, trung tâm công việc và checklist riêng cho người được giao; schema 018. [Luồng và hợp đồng](40_work_center_and_horizontal_menu.md).

**Chat và AI bình chọn 21/11/2026:** Giao diện theo ảnh mẫu, hội thoại/bảng tin, bốn loại bình chọn và trợ lý phân loại cục bộ; schema đến 017. [Luồng, quyền, API và kiểm chứng](39_group_chat_and_ai_polls.md).

**Gmail theo dự án mẫu 21/11/2026:** Đã có form cấu hình, verify/gửi thử, HTML, lịch sử và chính sách email mẫu được phép; schema đến 014. Hiện kiểm chứng bằng SMTP cục bộ. [Hướng dẫn hiện hành](38_gmail_from_shopping_reference.md).

**Cập nhật bảo mật/tài khoản 21/11/2026:** Chính sách theo đề tài, 28 tài khoản mẫu theo Word, khôi phục mật khẩu tạm ngẫu nhiên và SMTP thử nghiệm; schema đến 013. [Nguồn, luồng, API và kiểm chứng](37_privacy_accounts_and_password_recovery.md).

**Đường dẫn hiện hành 21/11/2026:** Website dùng /project-design/{vai-tro}/{man-chinh}/{man-con}; bốn vai trò có không gian riêng. /lam-viec là hợp đồng nội bộ/alias cũ. [Bản đồ URL, tương thích và kiểm chứng](36_role_based_web_routes.md).

> **Cập nhật 21/11/2026 — giữ ReactJS/Node.js:** Đã rà và điều chỉnh hộp yêu cầu theo role, kế hoạch chỉ đọc, quyền đề tài, enrollment đã thu hồi và bộ lọc dư. [35 — Rà soát mức phù hợp](35_project_fit_review.md).

> **Cập nhật 21/11/2026 — tất cả vai trò:** Đồng bộ giao diện student/lecturer/expert/admin, các mục học vụ/nhiệm vụ/yêu cầu, bộ lọc và thông báo. [34 — Giao diện tất cả vai trò](34_all_role_interface_consistency.md).

> **Cập nhật 21/11/2026 — danh mục học vụ:** Danh sách/form/chi tiết học kỳ và học phần, bộ lọc cơ bản/nâng cao, phân trang, ràng buộc thời gian/version/xóa và kiểm chứng tại [33 — Quản lý học kỳ/học phần](33_academic_catalog_management.md). Giữ bốn role, schema đến 012 và quyền học thuật hiện hành.

> **Hiện hành 19/11/2026:** API thật: /api/v1/academic/admin/*, /academic/courses/:id/*, /academic/groups/:id/*, /evaluation-requests/:id/{rating,video/*}. Client dùng adapters/platform.ts; cookie/CSRF và role+scope+state/version. Endpoint của adapter gallery cũ không đại diện API học vụ hiện hành. Xem [30 — Triển khai theo Word](30_role_workflows_implementation.md) và [31 — Nguồn yêu cầu](31_user_functional_requirements_source.md). Baseline có ngày cũ phía dưới giữ để truy vết lịch sử.

> **Cập nhật 14/11/2026:** API thực thi mới dùng /api/v1 và cookie session + CSRF; hợp đồng chi tiết ở docs/28. Các ví dụ endpoint .NET dưới đây là baseline. [Bản triển khai, API và kiểm chứng](28_enhancement_implementation_and_operations.md).

**Stack hiện hành 06/11/2026: ReactJS + Node.js/Express theo yêu cầu người dùng và ADR-014.** Các ví dụ/công nghệ/lệnh .NET, EF, Identity, Razor hoặc IIS trong baseline bên dưới là lịch sử, không dùng làm hướng dẫn chạy hiện tại. Xem [09 — Source](09_codebase_structure.md), [24 — Setup](24_frontend_backend_setup.md). Quy tắc nghiệp vụ/bảo mật độc lập framework vẫn phải giữ.

**Cập nhật triển khai 06/11/2026:** UI hiện dùng React/Vite, backend tách Node.js/Express theo ADR-014. Endpoint đã có: GET /health và GET /api/v1/system/status; endpoint nghiệp vụ dưới đây vẫn PROPOSED. HTTP adapter frontend dùng /api/v1, cần đối chiếu mapping/CSRF/auth trước khi triển khai từng contract; chưa có Identity/DB và /api/v1/me.

[PROPOSED] Các hợp đồng nghiệp vụ dưới đây là baseline thiết kế; phần UI hiện dùng React theo ADR-013. API controller phải gọi cùng application use case, không nhân đôi quy tắc ở frontend. Các endpoint nghiệp vụ này chưa triển khai; nền API vận hành đã có như ghi trên. Tên API-001–020 là **nhóm hợp đồng**, không phải chỉ một URL.

Đối chiếu [01](01_requirements.md), [04](04_system_architecture.md), [06](06_dataset_and_data_pipeline.md), [11](11_testing_strategy.md), [14](14_security_privacy_and_responsible_ai.md). Các trường và chính sách đều cần xác nhận khi chốt SRS.

## 1. Quy ước giao tiếp

- Prefix /api; HTTPS; JSON UTF-8; GUID trong URL; time UTC ISO-8601. c=CourseOfferingId, g=GroupId, r=ProgressReportId, v=VersionNo.
- Identity cookie cho người dùng đăng nhập; mutation dùng anti-forgery token hợp lệ qua RequestVerificationToken. API chưa đăng nhập trả 401; MVC dẫn tới trang đăng nhập với returnUrl chỉ trong ứng dụng.
- Survey external dùng capability token ngẫu nhiên trong Authorization: SurveyToken <opaque>, không gửi token trong query/path/log. Landing page nhận fragment, JS tối thiểu đọc vào bộ nhớ và xóa fragment khỏi history; server không nhận fragment. Không có account ngoài được tạo tự động.
- Capability không được tự động đính kèm như cookie. Nếu về sau đổi sang cookie cho respondent, phải bổ sung CSRF tương ứng trước khi triển khai.
- Resource policy kiểm role + enrollment còn active + offering + group/assignment + state trên server. Không tin ownerId, actorId, IsLeader, computed score, ScanStatus từ request.
- Create trả 201 với Location; async scan upload trả 202; GET/PATCH thành công 200; mutation không body trả 204. Validation miền dữ liệu 422; JSON sai cú pháp 400; thiếu If-Match cho update có điều kiện 428; rowversion cũ 409.
- GET aggregate trả ETag là base64 RowVersion bọc dấu ngoặc kép; update aggregate hiện có dùng If-Match. Tạo mới, append feedback, upload, token-submit không bắt ETag nhưng có lock/unique/transaction guard.
- Idempotency-Key bắt buộc cho accept invitation, submit report, finalize/publish evaluation và submit survey; độ dài 1–128 ký tự không chứa control characters. Server lưu key hash, HMAC request digest và kết quả tối thiểu trong transaction. Cùng key cùng nội dung trả lại kết quả; cùng key khác nội dung trả 409. Luôn kiểm quyền hiện tại trước replay của account. Survey kiểm token hợp lệ/chưa revoke/chưa hết hạn trước replay; token đã consumed nhưng cùng key/digest trả receipt cũ trước nhánh INVITATION_USED. Token expired/revoked trả410 kể cả retry; không dùng receipt để đọc câu trả lời.
- Pagination page>=1, pageSize mặc định20, tối đa100; sort theo allowlist; filter không thể mở rộng quyền. Response list gồm items/page/pageSize/totalCount đã scope.
- Trường lạ có khả năng mass assignment bị từ chối; không bind entity trực tiếp. POST xác lập actor và parent từ resource đã authorize.
- Các lỗi tài nguyên ngoài scope trả 404 RESOURCE_NOT_FOUND; role không có quyền vào thao tác trả 403 FORBIDDEN. Không dùng khác biệt thông báo để tiết lộ tên nhóm/điểm ngoài quyền.

[NEEDS CONFIRMATION] Cách ký/thời hạn invitation, chính sách cookie/session, kênh gửi invitation và form validation. MVP chia sẻ invitation khảo sát thủ công qua kênh được chấp thuận; FR-020 gửi thông báo tự động là tương lai.

## 2. Navigation, màn hình và quyền

Navigation sau login: chọn học phần được tham gia → dashboard cho Instructor/Student hoặc danh sách nhóm được giao cho Reviewer → các mục đúng vai trò. Student mở workspace nhóm của mình; Instructor có bộ lọc nhóm trong học phần; Reviewer thấy nhóm được ReviewerAssignments giao. Người làm khảo sát chỉ thấy form/receipt của invitation. Admin quản lý tài khoản/metadata vận hành; không mặc nhiên nhìn báo cáo, file, điểm hay câu trả lời.

Trưởng nhóm là GroupMembers.IsLeader, không phải system role. “R nhóm” trong bảng nghĩa chỉ nhóm đang tham gia; student khác nhóm không được mở chi tiết hoặc đoán URL.

| UI ID | Màn hình, actor và dữ liệu nhập | Validation / thao tác |
|---|---|---|
| UI-001 | Login, profile; tất cả account | Username bắt buộc, password không hiển thị lại; lỗi credential chung; lockout không tiết lộ tài khoản tồn tại |
| UI-002 | CourseOfferings, roster; Admin metadata, Instructor roster, Student/Reviewer xem enrollment của mình | Code<=60, Title<=200, Term<=60, dates hợp lệ; enrollment không trùng; không ghi role qua profile |
| UI-003 | Topic list/detail; Instructor CRUD/assign, Student đọc cùng offering | Code<=50, Title<=200, Description<=4000, MaxGroups>=1; assign khi nhóm Active; topic cùng offering |
| UI-004 | Group list/create/detail; Student tạo Draft, Instructor activate/archive | Name<=120, Code<=50; create chỉ mình là leader; activate3–5; archive có lý do<=500 |
| UI-005 | Members/invitations; leader mời, invitee chấp nhận/từ chối | Chọn Student enrolled, chưa có nhóm, không tự accept thay người; hạn invitation hợp lệ |
| UI-006 | Plan và milestones; leader chỉnh, members đọc, Instructor đọc scope | Objective<=2000, StartOn<=EndOn; milestone Title<=200, DueAt hợp lệ, Position không trùng |
| UI-007 | Task board/detail; leader tạo/giao, assignee cập nhật phần việc được giao | Title<=200, Description<=4000; primary assignee cùng nhóm; Todo0, Done100, InProgress/Blocked0–99 |
| UI-008 | Report editor/history; leader soạn/nộp, members đọc | Summary<=4000, nội dung không rỗng, period mở; chỉ Draft sửa; đã nộp hiển thị version read-only |
| UI-009 | Feedback/review panel; Instructor decision, Reviewer comment assigned group | Body<=4000; Review: Submitted→Reviewed; Approval/RevisionRequest chỉ từ Reviewed |
| UI-010 | Evidence library; members upload/read, Instructor/assigned Reviewer đọc | PDF/PNG/JPEG; giới hạn cấu hình; file Quarantined có trạng thái chờ kiểm tra; Clean mới tải/gắn bài nộp |
| UI-011 | Rubric builder/version cho Instructor; Student xem read-only rubric Active đã giao/công khai trong học phần | Tên<=200, criterion MaxScore>0, Weight>0, tổng1; Active chỉ đọc, tạo version mới để sửa |
| UI-012 | Gradebook/evaluation; Instructor chấm/công bố; Student xem published G nhóm, I/F của mình | Đủ tiêu chí, Score đúng thang; nút finalize/publish theo state; correction yêu cầu lý do |
| UI-013 | Contribution round/review; peers chấm thành viên khác, Instructor duyệt C | Score0–10, Comment<=2000, không tự chấm, không trùng cùng round; Student chỉ xem own C published |
| UI-014 | Survey builder/invitations/aggregate; leader Draft, Instructor mở/đóng | Title<=200, Purpose<=2000, ít nhất1 question; Open khóa schema; anonymous cảnh báo tránh nhập danh tính |
| UI-015 | Survey form/receipt; Student/Reviewer/External có invitation | Required/option/rating/length; consent notice; một lượt; lỗi không trả thông tin người khác |
| UI-016 | Dashboard; Instructor toàn scope, Student own group; Reviewer không có quyền mặc định | Filters offering/topic/group/time scope; null khác0; điểm trước publish và dữ liệu nhỏ bị ẩn |
| UI-017 | Audit viewer; Instructor scope nghiệp vụ, Admin log kỹ thuật được cấp | Read-only, filter phân trang; redacted; không cho Student/Reviewer đọc audit |
| UI-018 | Operations runbook; operator được cấp quyền | Không phải trang restore public; phê duyệt môi trường và backup cụ thể trước vận hành |
| UI-019 | Export [PROPOSED] giai đoạn sau | Chưa có menu/API live; yêu cầu format/phạm vi được duyệt |
| UI-020 | Notification center [PROPOSED] giai đoạn sau | Chưa có menu/API live; cần policy recipient, delivery, retry, retention |

### Trạng thái UI dùng chung

| Trạng thái | Hành vi người dùng thấy |
|---|---|
| Loading | Skeleton hoặc chỉ báo đang tải, giữ focus, vô hiệu nút gửi khi đang submit; server vẫn chống duplicate |
| Empty | Mô tả cụ thể: chưa có nhiệm vụ/không có báo cáo trong bộ lọc/chưa công bố điểm; chỉ hiện nút tạo nếu có quyền |
| Validation error | Thông báo tiếng Việt tại field và summary; giữ draft nhập hợp lệ; không hiển thị SQL/stack trace |
| Conflict | Nêu dữ liệu đã thay đổi, cho tải lại; không ghi đè chỉnh sửa người khác |
| Access/session error | Hết phiên yêu cầu đăng nhập lại; trang ngoài quyền không tiết lộ tên tài nguyên |
| Success | Xác nhận kết quả và version/trạng thái mới; focus chuyển tới thông báo có aria-live |
| No score | Hiện “Chưa công bố” hoặc “Chưa đủ dữ liệu”; không dùng 0 thay null |
| Survey suppressed | “Chưa đủ phản hồi để hiển thị thống kê”; không trả dữ liệu chi tiết qua JSON ẩn sau UI |

[PROPOSED] Form có label, keyboard navigation, focus rõ ràng; trạng thái không chỉ phân biệt bằng màu. Mobile table có chế độ cuộn/stack dễ đọc. Không đưa nội dung token, quyền DB hoặc chi tiết engine vào các bước người dùng.

## 3. API/action catalog — MVP

| ID → FR/UC/UI tương ứng | Route và schema request chính | Quyền và kết quả |
|---|---|---|
| API-001 | POST /api/session {userName,password}; GET /api/session; DELETE /api/session | Đăng nhập/logout có anti-forgery; 200 user và scopes an toàn, 401 credentials chung; logout204 |
| API-002 | GET/POST /api/course-offerings; PATCH /api/course-offerings/{c}; GET/POST/PATCH /api/course-offerings/{c}/enrollments; GET/POST/DELETE /api/course-offerings/{c}/reviewer-assignments/{id?} | Admin được cấp metadata/account, Instructor roster/reviewer-assignments offering mình; Student/Reviewer đọc own enrollment; assignment chỉ Reviewer enrolled và group cùng offering, delete là revoke logic;201/200/204, duplicate409 |
| API-003 | GET/POST /api/course-offerings/{c}/topics; PATCH /.../topics/{id}; PUT /api/course-offerings/{c}/groups/{g}/topic {topicId} | Instructor tạo/assign, enrolled Student đọc topics; group Active; capacity và cùng offering;201/200 |
| API-004 | GET/POST /api/course-offerings/{c}/groups; GET /.../groups/{g}; POST /.../groups/{g}/activate; POST /.../groups/{g}/archive {reason} | Student tạo Draft1 member; Instructor activate/archive; GET danh sách Student chỉ own group;201/200 |
| API-005 | POST /.../groups/{g}/invitations {inviteeUserId,expiresAt}; GET /api/group-invitations/{id}; POST /api/group-invitations/{id}/accept hoặc /decline | Leader mời, invitee own accept/decline; accept idempotent và atomic max5;201/200; không force-add |
| API-006 | POST /.../groups/{g}/plan {objective,startOn,endOn}; PATCH /.../groups/{g}/plan; GET /.../groups/{g}/plan; POST/PATCH /.../groups/{g}/milestones/{id?} | Leader mutate, members/Instructor/assigned Reviewer read; milestones đúng plan;201/200 |
| API-007 | GET/POST /.../groups/{g}/tasks; PATCH /.../groups/{g}/tasks/{id}; PUT /.../tasks/{id}/assignments {memberIds,primaryMemberId}; PATCH /.../tasks/{id}/progress {status,progressPercent} | Leader task/assignment mutation, assignee progress own; Instructor giám sát, xử lý mở lại Done có lý do;201/200 |
| API-008 | GET/POST/PATCH /api/course-offerings/{c}/report-periods/{id?}; POST /.../groups/{g}/reports {reportPeriodId,summary,workDone,risks,nextPlan}; GET /.../reports/{r}; PATCH /.../reports/{r}/versions/{v}; POST /.../reports/{r}/submit; POST /.../reports/{r}/versions | Instructor tạo/sửa report-periods, không đổi deadline hồi tố của submission; enrolled users đọc kỳ; leader create/edit/submit report, newversion chỉ RevisionRequested; others read scope;201/200; submission server time, late flag |
| API-009 | POST /.../reports/{r}/versions/{v}/feedback {kind,body}; GET /.../reports/{r}/versions/{v}/feedback | Reviewer assigned chỉ Comment; Instructor Review/Approval/RevisionRequest;201, decision update report state atomic |
| API-010 | POST /.../groups/{g}/evidences multipart(file,taskId?); GET /.../evidences; GET /.../evidences/{id}/download; DELETE /.../evidences/{id}; PUT /.../reports/{r}/versions/{v}/evidences {evidenceIds} | Group member upload; read scope; file check/quota;202,200 stream,204; không xóa file đang được version submitted tham chiếu |
| API-011 | GET/POST /api/course-offerings/{c}/rubrics; PATCH /.../rubrics/{id}; PUT /.../rubrics/{id}/criteria; POST /.../rubrics/{id}/activate; POST /.../rubrics/{id}/versions | Instructor mutate chỉ offering mình; Student GET read-only rubric Active được giao/công khai, không Draft hoặc family chưa công khai; Reviewer mặc định deny; Active immutable;201/200; weights exact1 khi activate |
| API-012 | POST /api/course-offerings/{c}/evaluations {groupId,targetStudentUserId?,rubricId}; PATCH /.../evaluations/{id}/scores; POST /.../{id}/finalize; POST /.../{id}/publish; POST /.../{id}/revisions {reason}; GET /.../results | Instructor write; Student read only eligible published target; computed fields injected bị từ chối422, không lưu thay đổi; snapshot, replacement atomic |
| API-013 | PUT /api/course-offerings/{c}/contribution-rounds/{roundCode} {opensAt,closesAt}; GET/POST /.../groups/{g}/contribution-reviews; PATCH /.../contribution-reviews/{id}; POST /.../{id}/approve; POST /.../{id}/publish | Instructor configure/approve/publish C; Student peer in active round, no self; duplicate same round409;201/200 |
| API-014 | GET/POST /.../groups/{g}/surveys; PATCH /.../surveys/{id}; PUT /.../surveys/{id}/questions; POST /.../{id}/open hoặc /close hoặc /archive; POST /.../{id}/invitations {audienceKind,count?,inviteeUserIds?}; GET /.../{id}/aggregate | Leader Draft create/edit; Instructor Open/close/archive and issue invitations; aggregate scoped + suppress nhỏ;201/200 |
| API-015 | GET /api/survey-form dùng SurveyToken; POST /api/survey-responses {noticeVersion,answers:[{questionId,value}]} dùng SurveyToken và Idempotency-Key | Respondent chỉ form được mời; token hash/TTL/Open check; consume+insert atomic;201 receipt chung khôngresponseId |
| API-016 | GET /api/course-offerings/{c}/dashboard?groupId=&topicId=&from=&to= | Scoped dashboard; response các trường được phép, không serialize trước rồi mới ẩn UI;200 |
| API-017 | GET /api/course-offerings/{c}/audit?from=&to=&action=&page= | Instructor business audit đã redacted; Admin technical audit được cấp quyền khác;200; không expose changes nhạy cảm |
| API-018 | Không có HTTP endpoint trong MVP; action vận hành backup/restore theo runbook12/15 | Operator theo môi trường; backup manifest, restore verification, RPO/RTO record; TC-035/036 |
| API-019 | Hợp đồng FUTURE export; chưa định nghĩa endpoint thực thi | FR-019/UI-019/TC-037/038 deferred; chỉ thiết kế khi format và permission được xác nhận |
| API-020 | Hợp đồng FUTURE notification; chưa định nghĩa endpoint thực thi | FR-020/UI-020/TC-039/040 deferred; không mặc định email/chat tích hợp |

Các route bắt đầu /.../groups trong bảng có prefix đầy đủ **/api/course-offerings/{c}/groups/{g}** theo ngữ cảnh. Route /.../reports là report dưới group; resolve tất cả parent IDs và kiểm membership trước đọc/ghi. Tương tự /.../rubrics, /.../evaluations nằm dưới offering. Khi triển khai OpenAPI phải ghi URL đầy đủ, operationId riêng cho từng verb/action, dùng các family API-ID này để trace.

### Hành vi chi tiết của mutation nhạy cảm

| Mutation | Preconditions | Side effects trong transaction | Điều kiện từ chối |
|---|---|---|---|
| Group activate | Instructor, Draft, 3–5 active, một leader | Active, ActivatedAt, audit | GROUP_SIZE_INVALID422, INVALID_STATE409 |
| Topic assign | Instructor, group Active, topic same offering available | Topic capacity lock, Group.TopicId, audit | TOPIC_CAPACITY_REACHED409 |
| Invite accept | Own unexpired invitation, group chưa Archived, enrolled Student | Membership+acceptedAt+audit+idempotency | GROUP_FULL409; GROUP_MEMBERSHIP_CONFLICT409; invitation expired410 |
| Task progress | Assignee active cập nhật phần việc được giao; leader/Instructor chỉ reopen Done hoặc cancel có lý do | Status/progress/completedAt+audit state change | ASSIGNEE_INVALID422; state409 |
| Report submit | Leader, Draft, period cho nộp, đủ nội dung, files Clean | Freeze version, SubmittedAt/By/IsLate, statusSubmitted, audit | REPORT_PERIOD_CLOSED409; EVIDENCE_NOT_READY409; validation422 |
| Feedback decision | Instructor, đúng current version và state | Append Feedback; Review→Reviewed; Approval→Approved; request→RevisionRequested; audit | INVALID_STATE409; stale409 |
| Evaluation finalize | Instructor, Draft, đầy đủ scores và rubric hợp lệ | Frozen rubric/members/raw/display, Finalized, audit | SCORE_INCOMPLETE422; RUBRIC_INVALID422 |
| Evaluation publish | Instructor, Finalized, revision guard | PublishedAt/By; oldPublished→Superseded atomic; audit+idempotency | stale409; config F chưa duyệt422 nếu yêu cầu F |
| Survey open | Instructor, Draft, schema/lịch/privacy đã duyệt | Open, frozen schema/settings version, audit | SURVEY_INVALID422; state409 |
| Survey response | Token đúng, chưa dùng/thu hồi/hết hạn; surveyOpen và trong cửa sổ | Response+answers+consume token+minimal receipt record | INVITATION_USED409; SURVEY_CLOSED409; invalid/expired410 |

[PROPOSED] Task Done mở lại chỉ leader/Instructor với reason và audit, assignee không tự đổi Done. Cancelled chỉ leader/Instructor; các chuyển thông thường Todo→InProgress, InProgress↔Blocked, InProgress→Done. Report Approved không reopen trong MVP; cần kỳ/bản quy trình riêng nếu giảng viên yêu cầu thay đổi sau duyệt.

Contribution C đã công bố không sửa tại chỗ. Điều chỉnh tạo round/revision mới có mã xác định, giữ bản cũ và lựa chọn nguồn C theo cấu hình được duyệt; nếu bật F, snapshot kết quả dẫn chiếu đúng reviewId. [NEEDS CONFIRMATION] Quy trình chốt round cuối và khiếu nại.

## 4. Request/response JSON SAMPLE

Các GUID là giả lập theo [06](06_dataset_and_data_pipeline.md). Không có password, API key, invitation token hoặc thông tin sinh viên thật trong ví dụ.

### 4.1. Tạo nhóm — API-004

POST /api/course-offerings/10000000-0000-0000-0000-000000000001/groups:
```json
{
  "code": "GRP-SAMPLE-01",
  "name": "Nhóm Không gian học tập"
}
```

201 Created, sau đó mời và nhận 3 người còn lại qua API-005:
```json
{
  "id": "40000000-0000-0000-0000-000000000001",
  "code": "GRP-SAMPLE-01",
  "name": "Nhóm Không gian học tập",
  "status": "Draft",
  "memberCount": 1,
  "isCurrentUserLeader": true,
  "canActivate": false
}
```

Chỉ Instructor có nút activate khi memberCount hợp lệ. Header ETag dùng RowVersion thật do server tạo; tài liệu không giả làm token hợp lệ. Khi nhóm Active4 người mới thực hiện giao TOP-SAMPLE-01.

### 4.2. Task progress — API-007

PATCH task của assignee, If-Match là ETag đã đọc:
```json
{
  "status": "InProgress",
  "progressPercent": 50
}
```

200:
```json
{
  "code": "TSK-SAMPLE-03",
  "status": "InProgress",
  "progressPercent": 50,
  "completedAt": null
}
```

Không nhận memberCount, ownerId hoặc canPublish từ client. Done với progress50 bị từ chối422; nhập “100%” dạng string bị từ chối kiểu dữ liệu.

### 4.3. Report submission — API-008

POST /.../reports/70000000-0000-0000-0000-000000000001/submit, body trống (server lấy nội dung Draft và attachments hiện tại). 200:
```json
{
  "reportId": "70000000-0000-0000-0000-000000000001",
  "versionNo": 1,
  "status": "Submitted",
  "submittedAt": "2027-01-11T02:00:00Z",
  "isLate": false,
  "evidenceCount": 2
}
```

Timestamp là SAMPLE. Không chấp nhận SubmittedAt/IsLate từ client. Nếu hai nút submit cùng idempotency key, trả cùng kết quả, chỉ một submission/audit. Sau RevisionRequested, POST versions tạo v2 Draft; v1 không đổi.

### 4.4. Chấm rubric — API-012

PATCH /.../evaluations/{id}/scores:
```json
{
  "scores": [
    {"criterionId": "81000000-0000-0000-0000-000000000001", "score": 8, "comment": "SAMPLE"},
    {"criterionId": "81000000-0000-0000-0000-000000000002", "score": 7, "comment": "SAMPLE"},
    {"criterionId": "81000000-0000-0000-0000-000000000003", "score": 9, "comment": "SAMPLE"}
  ]
}
```

Sau finalize200 (chưa hiển thị cho Student):
```json
{
  "status": "Finalized",
  "revision": 1,
  "rawScore": 7.9,
  "displayScore": 7.90,
  "publishedAt": null,
  "overallCourseScore": null,
  "overallCourseScoreState": "ConfigurationUnconfirmed"
}
```

UI format displayScore thành 2 chữ số. Publish là action riêng, không suy ra từ việc GET hoặc finalize. Student đọc trước publish không nhận object chứa điểm này.

### 4.5. Survey template và response — API-014/015

Câu hỏi SAMPLE trong Draft:
```json
{
  "title": "Nhu cầu sử dụng không gian tự học",
  "audienceMode": "Anonymous",
  "questions": [
    {
      "id": "91000000-0000-0000-0000-000000000001",
      "type": "Rating",
      "prompt": "Mức độ cần thiết của không gian tự học?",
      "required": true,
      "minRating": 1,
      "maxRating": 5
    },
    {
      "id": "91000000-0000-0000-0000-000000000002",
      "type": "SingleChoice",
      "prompt": "Thời điểm thường sử dụng?",
      "required": true,
      "options": [
        {"id": "morning", "label": "Buổi sáng"},
        {"id": "afternoon", "label": "Buổi chiều"},
        {"id": "evening", "label": "Buổi tối"}
      ]
    }
  ]
}
```

Respondent gửi capability header (không có token trong ví dụ):
```json
{
  "noticeVersion": "SAMPLE-NOTICE-1",
  "answers": [
    {"questionId": "91000000-0000-0000-0000-000000000001", "value": {"rating": 4}},
    {"questionId": "91000000-0000-0000-0000-000000000002", "value": {"optionId": "evening"}}
  ]
}
```

201 receipt (response ẩn danh không có userId/invitationId/responseId; IdempotencyRecords.ResourceId=NULL và metadata chỉ giữ receipt):
```json
{
  "accepted": true,
  "message": "Đã ghi nhận phản hồi."
}
```

Request có thừa question, option lạ, required trống, rating ngoài miền hoặc noticeVersion cũ trả422 và **không consume token**. Không cung cấp màn hình sửa response sau submit trong MVP.

## 5. Dashboard contracts — API-016

[PROPOSED] Instructor nhận tổng hợp những nhóm trong offering mình phụ trách; Student chỉ own group progress và own eligible results. Reviewer không có dashboard trong MVP; đọc plan/task/report/file của nhóm được giao qua resource policy, không nhận điểm hoặc câu trả lời riêng.

| Metric | Định nghĩa đề xuất |
|---|---|
| progressPercent | Trung bình ProgressPercent các task không Cancelled; không có task → null |
| doneTaskRate | Done / số task không Cancelled; không có task → null; khác progressPercent |
| overdueTaskCount | DueAt<serverUtcNow và Status không Done/Cancelled |
| submittedReportCount | Số report có version đã submitted trong khoảng lọc; không đếm mỗi revision như một report mới |
| submissionVersionCount | Nếu hiển thị, gọi rõ số lượt/bản nộp; không đặt cùng tên với reportCount |
| surveyResponseCount | Instructor được xem số tổng trong scope; Student nhận aggregate đủ ngưỡng, không được dùng filter suy cá nhân |
| groupRubricScore / ownIndividualScore / ownContributionScore | Chỉ Published; Student không nhận I/C thành viên khác |
| overallCourseScore | null khi config disabled/unconfirmed; chỉ snapshot Published mới được gọi là điểm học phần |
| asOfUtc | Thời điểm snapshot truy vấn; cache có key scope và bị invalidated sau publish/revoke |

Ví dụ Student khi survey chỉ có4 response mà minAggregateCount=5:
```json
{
  "groupCode": "GRP-SAMPLE-01",
  "progressPercent": 62.50,
  "doneTaskRate": 0.50,
  "surveyAggregate": {
    "suppressed": true,
    "minimumCount": 5,
    "items": []
  },
  "ownPublishedResult": null
}
```

Không trả exact respondent list/timestamps, suppressed counts theo nhánh nhỏ hoặc dữ liệu raw rồi chỉ ẩn bằng CSS. minAggregateCount=5 là đề xuất cần xác nhận, không bảo đảm ẩn danh tuyệt đối.

## 6. Lỗi thống nhất và validation

Response lỗi theo Problem Details, application error code ổn định. Thông báo UI tiếng Việt; log chỉ correlationId và metadata đã redacted.
```json
{
  "type": "about:blank",
  "title": "Nhóm đã đủ thành viên.",
  "status": 409,
  "code": "GROUP_FULL",
  "detail": "Không thể nhận thêm thành viên. Hãy tải lại nhóm.",
  "correlationId": "SAMPLE-CORRELATION-01",
  "errors": {}
}
```

| Status | Code chuẩn dùng trong hồ sơ | Hành vi |
|---|---|---|
| 400 | INVALID_JSON | Request sai cấu trúc JSON, không ghi dữ liệu |
| 401 | AUTHENTICATION_REQUIRED | Login lại; không trả HTML redirect cho API |
| 403 | FORBIDDEN, ANTIFORGERY_FAILED | Không được thao tác; không cho client tự nâng role |
| 404 | RESOURCE_NOT_FOUND | Tài nguyên không tồn tại hoặc ngoài scope |
| 409 | CONCURRENCY_CONFLICT, INVALID_STATE | Tải lại; giữ bản nhập local để đối chiếu |
| 409 | GROUP_FULL, GROUP_MEMBERSHIP_CONFLICT, TOPIC_CAPACITY_REACHED | Không thay đổi membership/topic một phần |
| 409 | REPORT_IMMUTABLE, REPORT_PERIOD_CLOSED, EVIDENCE_NOT_READY | Hướng dẫn version/kỳ nộp/kiểm tra file |
| 409 | INVITATION_USED, SURVEY_CLOSED, IDEMPOTENCY_KEY_REUSED | Không tạo response/submission thứ hai |
| 410 | INVITATION_EXPIRED, INVITATION_INVALID | Link không còn hợp lệ; không tiết lộ người được mời |
| 413 | FILE_TOO_LARGE, GROUP_QUOTA_EXCEEDED | Từ chối trước lưu blob; quota recheck khi commit |
| 415 | FILE_TYPE_NOT_ALLOWED | Không chấp nhận kiểu file/extension/chữ ký |
| 422 | VALIDATION_FAILED, GROUP_SIZE_INVALID, ASSIGNEE_INVALID | Lỗi field/ràng buộc nghiệp vụ |
| 422 | RUBRIC_INVALID, SCORE_INCOMPLETE, GRADING_CONFIG_UNCONFIRMED, RESULT_INPUT_MISSING, SURVEY_INVALID | Dữ liệu/cấu hình chưa đủ để chốt |
| 428 | PRECONDITION_REQUIRED | Thiếu If-Match cho update aggregate |
| 429 | RATE_LIMITED | Retry sau giới hạn; không lộ invitation/token |
| 503 | STORAGE_UNAVAILABLE, SCANNER_UNAVAILABLE | Không đánh dấu file Clean hoặc báo thành công giả |

CSRF mặc định middleware có thể trả400; lớp error adapter dự kiến chuẩn hóa thành403 ANTIFORGERY_FAILED cho API, MVC hiển thị trang hết hạn form. Cần integration test để chứng minh ánh xạ này, không chỉ dựa vào mặc định framework.

## 7. Hợp đồng tương lai và acceptance

FR-019 export và FR-020 notifications chỉ có thiết kế định hướng, TC-037–040 chưa thực thi và chưa thuộc tiêu chí phát hành MVP. Xuất file cần cùng policy scope, chống CSV formula injection và TTL download. Thông báo cần loại sự kiện, recipient chính xác, opt-out khi phù hợp, retry idempotent và không gửi điểm/feedback qua nội dung không được bảo vệ.

Acceptance dùng TC-001–040 theo family API, thêm TC-041–056 cho IDOR, CSRF, dữ liệu điểm, anonymity, concurrency, thời gian và vận hành ở [11](11_testing_strategy.md). Trước code cần chuyển catalog này thành DTO/action cụ thể và OpenAPI đầy đủ; không được bỏ scope/guard khi chuyển đổi tên route. Chưa gọi API, chạy UI hay test trên hệ thống thật.
## Hợp đồng thực thi nâng cấp

API hiện thực dùng /api/v1, phiên cookie pd.sid (HttpOnly), CSRF synchronizer. Sau GET /auth/csrf, dùng X-CSRF-Token trên mutation; register/login đổi phiên và trả token mới. Role + enrollment/ownership/membership được kiểm ở server.

Task và expert request dùng version hiện tại; stale command →409. Tạo task có commandId; chat có clientId; public survey có submissionId. Retry giữ ID và payload; ID đã dùng với nội dung khác →409. Poll confirmation nhận optionId thắng duy nhất cùng danh sách tasks; transaction ghi decision/tasks/notifications.

Public response chỉ nhận accepted/message, không trả responseId. Khảo sát anonymous chặn danh sách/detail/export từng response. CSV mode=aggregate hoặc responses, mode responses chỉ hợp lệ với survey không anonymous và user có scope.

[28 — Danh mục endpoint, payload và realtime](28_enhancement_implementation_and_operations.md) là hợp đồng hiện tại cho module nâng cấp. Endpoint chấm điểm/rubric trong baseline chưa được hiện thực trong lần này.

## Hồ sơ cá nhân đang triển khai — 20/11/2026

[IMPLEMENTED] GET /api/v1/auth/profile và PATCH cùng đường dẫn chỉ phục vụ tài khoản trong phiên hiện tại, có no-store; PATCH cần CSRF, hỗ trợ version và trả 409 khi xung đột. Nhận họ tên, điện thoại, ngày sinh, giới tính, mã sinh viên/nhân sự, khoa, ngành, lớp, niên khóa, đơn vị, chức danh, địa chỉ, giới thiệu và avatarId tùy chọn; không cho sửa role/email bằng API này. Tương thích body cũ chỉ có name. Upload dùng POST /api/v1/attachments hiện có; ảnh đại diện PNG/JPEG tối đa 5 MB đã Clean và thuộc chủ hồ sơ. [Schema, phạm vi ảnh và trường cụ thể](30_role_workflows_implementation.md#sắp-xếp-giao-diện-và-hồ-sơ-cá-nhân--20112026).

## Hoàn thiện giao diện — 21/11/2026

[IMPLEMENTED] Bộ lọc thu gọn, biểu đồ theo dữ liệu/phân quyền, quản lý tài khoản theo ba nhóm; Nhân sự là admin hiện có. Hợp đồng API, quyền riêng tư, ngoại lệ và bằng chứng thực thi: [32 — Hoàn thiện giao diện và tham khảo Shopping](32_ui_refinement_from_shopping_reference.md).

> **Cập nhật 28/11/2026 — API giám sát:** `GET /api/v1/admin/monitoring` nhận `days=7|30|90`, `category`, `search`, `page`, `pageSize`; chỉ admin, `private, no-store`, aggregate + audit redacted. Giao diện canonical: `/project-design/quan-tri-vien/giam-sat-va-bao-cao`. Xem [59](59_admin_monitoring_and_reports.md).

## Hộp thông báo 23/11/2026

Hợp đồng đang triển khai: GET /api/v1/notifications thêm readThrough; GET /api/v1/notifications/:id chỉ người nhận; POST /api/v1/notifications/read-all nhận through và trả updated, giới hạn người gọi và mốc tải danh sách. GET không đánh dấu đã đọc. POST /:id/read giữ idempotent và CSRF. [Đầy đủ](44_notification_inbox_and_preview.md). Không thay schema hoặc kênh email.

## Báo cáo Tổng quan 26/11/2026

OverviewReports dùng GET /api/v1/overview/reports?days=7|30|90 theo role đang chọn. Báo cáo ngày Việt Nam, kỳ trước, biểu đồ/bảng tương tác, CSV và cập nhật. Kiểm tra owner/enrollment/role, kỳ và ngày, query sai và mobile; không suy ngày hoàn thành từ updated_at, không trả anonymous responses hoặc điểm chưa công bố. Schema giữ 020. [Hợp đồng, yêu cầu và kiểm chứng](45_overview_statistics_and_dynamic_charts.md).

## Việc của tôi theo học phần — 26/11/2026

Danh sách dưới lịch mặc định học phần ghi danh mới nhất, đổi bằng dropdown; courseId áp dụng trước paging và cả thống kê. GET /my-tasks/courses trả danh mục/defaultCourseId, GET /my-tasks nhận courseId UUID tùy chọn. Lịch và consumer không truyền courseId giữ hợp đồng trước. Không seed Dev hoặc đổi schema. [Yêu cầu, API, quyền và kiểm chứng](47_my_tasks_course_filter.md).
# Bổ sung hợp đồng ghi danh Admin — 29/11/2026

Ngoài ghi danh đơn và duyệt yêu cầu hiện có, Admin dùng `POST /academic/admin/classes/:id/enrollment-import/preview` (multipart `file`, `role`) để đối chiếu không ghi dữ liệu và `POST /academic/admin/classes/:id/enrollment-import/commit` (`userIds`, `role`) để kiểm lại rồi ghi. Response preview trả metadata lớp/tệp, `summary` và từng dòng với trạng thái `ready|alreadyEnrolled|missing|wrongRole|blocked|inactive|duplicate|ambiguous|invalid`. Xem đầy đủ tại [60](60_admin_enrollment_three_methods.md).
