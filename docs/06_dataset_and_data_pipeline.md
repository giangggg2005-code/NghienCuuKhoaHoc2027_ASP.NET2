# 06 — Database design và vòng đời dữ liệu

**Tổng quan và checklist AI 21/11/2026:** Menu ngang theo vai trò, trung tâm công việc và checklist riêng cho người được giao; schema 018. [Luồng và hợp đồng](40_work_center_and_horizontal_menu.md).

**Chat và AI bình chọn 21/11/2026:** Giao diện theo ảnh mẫu, hội thoại/bảng tin, bốn loại bình chọn và trợ lý phân loại cục bộ; schema đến 017. [Luồng, quyền, API và kiểm chứng](39_group_chat_and_ai_polls.md).

**Gmail theo dự án mẫu 21/11/2026:** Đã có form cấu hình, verify/gửi thử, HTML, lịch sử và chính sách email mẫu được phép; schema đến 014. Hiện kiểm chứng bằng SMTP cục bộ. [Hướng dẫn hiện hành](38_gmail_from_shopping_reference.md).

**Cập nhật bảo mật/tài khoản 21/11/2026:** Chính sách theo đề tài, 28 tài khoản mẫu theo Word, khôi phục mật khẩu tạm ngẫu nhiên và SMTP thử nghiệm; schema đến 013. [Nguồn, luồng, API và kiểm chứng](37_privacy_accounts_and_password_recovery.md).

> **Hiện hành 19/11/2026:** Schema hiện hành ở backend/migrations/001–011: học kỳ, đề tài, milestone, report versions/reviews, rubric/grades, contribution versions/confirmations, expert ratings, video consent, email outbox/deadline, task revisions và cohort cuối kỳ. Xem [30 — Triển khai theo Word](30_role_workflows_implementation.md) và [31 — Nguồn yêu cầu](31_user_functional_requirements_source.md). Baseline có ngày cũ phía dưới giữ để truy vết lịch sử.

> **Cập nhật 14/11/2026:** Schema thực thi mới ở backend/migrations/001–004; đã áp dụng riêng Dev/Test. ERD học thuật cũ bên dưới vẫn là thiết kế. [Bản triển khai, API và kiểm chứng](28_enhancement_implementation_and_operations.md).

[PROPOSED] Thiết kế logic/quan hệ cho SQL Server và EF Core; chưa có database, seed chạy thật hoặc migration. [NOT APPLICABLE] Dataset huấn luyện, train/validation/test split, feature store và pipeline ML không áp dụng.

Nguồn nghiệp vụ: [00](00_project_overview.md). Quy tắc: [01](01_requirements.md). Thuật toán điểm: [05](05_ai_model_design.md). API: [13](13_api_and_interface_contracts.md). Toàn bộ tên trường, kiểu dữ liệu và chính sách dưới đây cần được duyệt trước triển khai.

## 1. Quy ước và miền dữ liệu

- PK nghiệp vụ dùng uniqueidentifier, server tạo; payload không được tự chọn owner/offering từ quyền của client.
- Trường văn bản dùng nvarchar, độ dài là số ký tự; thời điểm datetime2(3) theo UTC, trả JSON ISO-8601 với Z. Giao diện đổi sang múi giờ học phần; không so sánh deadline theo đồng hồ trình duyệt.
- Mỗi aggregate sửa được có RowVersion rowversion; API dùng ETag base64 và If-Match. rowversion là concurrency token, không phải timestamp.
- Các FK không ghi nullable là bắt buộc. Các entity scoped chứa CourseOfferingId (gọi tắt OfferingId trong phần mô tả) và GroupId khi thuộc nhóm. FKs/alternate keys ghép phải ngăn trỏ khác học phần, không chỉ dựa vào GUID khó đoán.
- Trường kiểm toán chung C gồm CreatedAt datetime2(3), CreatedBy uniqueidentifier FK Users, UpdatedAt datetime2(3); actor là dịch vụ vận hành được ghi actor type thay vì tạo tài khoản admin giả.
- RV dưới đây là RowVersion; ID là uniqueidentifier; UTC là datetime2(3). “UQ” là unique constraint/index; IX là index không unique.
- Dùng decimal(9,4) cho điểm nhập, decimal(9,6) cho Weight, decimal(19,9) cho raw score, decimal(5,2) cho điểm hiển thị và ProgressPercent.
- Code không chứa PII; username/email của Identity không đưa vào dashboard nhóm hoặc log. Null khác 0: chưa có điểm/tiến độ không đồng nghĩa 0.
- Xóa dùng NO ACTION mặc định; không cascade từ User/Offering/Group làm mất điểm, bài nộp hoặc audit. IsActive/Status và retention job được dùng theo từng loại.

### Enum thống nhất

| Entity/trường | Giá trị |
|---|---|
| Enrollments.Role | Instructor, Student, Reviewer |
| ProjectGroups.Status | Draft, Active, Archived |
| Tasks.Status | Todo, InProgress, Blocked, Done, Cancelled |
| ProgressReports.Status | Draft, Submitted, Reviewed, RevisionRequested, Approved |
| Evidences.ScanStatus | Quarantined, Clean, Rejected |
| Rubrics.Status / TargetType | Draft, Active, Retired / Group, Individual |
| Evaluations.Status | Draft, Finalized, Published, Superseded |
| ContributionReviews.Kind | Peer, Instructor |
| Surveys.Status / AudienceMode | Draft, Open, Closed, Archived / Identified, Anonymous |
| SurveyQuestions.Type | Text, SingleChoice, MultipleChoice, Rating |

Status được lưu chuỗi có CHECK, không dùng giá trị số không diễn giải. Các trạng thái của invitation là kết quả từ AcceptedAt/DeclinedAt/RevokedAt/ExpiresAt; một invitation không được đồng thời accepted và revoked/declined.

## 2. Danh mục bảng và từ điển dữ liệu

### 2.1. Identity, học phần và quyền

| Bảng | Trường thiết kế | Khóa/index/ràng buộc |
|---|---|---|
| Users | Id ID PK; StudentCode nvarchar(32) NULL; DisplayName nvarchar(120); IsActive bit; các trường chuẩn Identity như UserName, NormalizedUserName, Email, PasswordHash, SecurityStamp, LockoutEnd | UQ NormalizedUserName theo Identity; UQ StudentCode WHERE NOT NULL; StudentCode chỉ là định danh nội bộ không dùng cấp quyền |
| CourseOfferings | Id PK; Code nvarchar(60); Title nvarchar(200); Term nvarchar(60); StartsOn date; EndsOn date; TimeZoneId nvarchar(80); Status nvarchar(20) = Draft/Active/Closed; ConfigJson nvarchar(max); GradingConfigJson nvarchar(max); RV,C | UQ Code+Term; CHECK EndsOn>=StartsOn; ISJSON configs; Config chứa giới hạn/retention/report policy đã duyệt, không chứa secrets |
| Enrollments | Id PK; CourseOfferingId FK; UserId FK; Role nvarchar(20); IsActive bit; JoinedAt UTC; LeftAt UTC NULL; RV | UQ CourseOfferingId+UserId+Role; alternate key OfferingId+UserId+Role; Instructor/Student/Reviewer theo CHECK; chỉ enrollment active được thao tác |
| ReviewerAssignments | Id PK; CourseOfferingId FK; GroupId FK; ReviewerUserId FK; AssignedBy FK; IsActive bit; C | UQ OfferingId+GroupId+ReviewerUserId; kiểm Reviewer đang enrolled ở offering; quyền phản biện chỉ trong các nhóm assigned |

Identity dùng các bảng chuẩn UserRoles, Roles, UserClaims, UserLogins, UserTokens, RoleClaims theo provider; không lặp lại thiết kế password/crypto. Global role Admin là quản trị kỹ thuật; Instructor/Student/Reviewer có scope qua Enrollments, không suy quyền học phần từ một role global. Cần kiểm cùng người có vai trò xung đột trong một học phần: mặc định không cho Instructor đồng thời là Student ở cùng offering [NEEDS CONFIRMATION].

### 2.2. Đề tài và nhóm

| Bảng | Trường thiết kế | Khóa/index/ràng buộc |
|---|---|---|
| Topics | Id PK; CourseOfferingId FK; Code nvarchar(50); Title nvarchar(200); Description nvarchar(4000); MaxGroups smallint = 1; IsAvailable bit; AssignedByUserId FK NULL; RV,C | UQ OfferingId+Code; CHECK MaxGroups>=1; IX OfferingId+IsAvailable |
| ProjectGroups | Id PK; CourseOfferingId FK; Code nvarchar(50); Name nvarchar(120); TopicId FK NULL; Status; ActivatedAt UTC NULL; ArchivedAt UTC NULL; ArchiveReason nvarchar(500) NULL; RV,C | UQ OfferingId+Code; alternate key OfferingId+Id; TopicId cùng offering; số nhóm đang dùng một topic kiểm transaction theo Topics.MaxGroups |
| GroupMembers | Id PK; CourseOfferingId FK; GroupId FK; UserId FK; IsLeader bit; JoinedAt UTC; LeftAt UTC NULL; RV | UQ filtered OfferingId+UserId WHERE LeftAt IS NULL; UQ filtered GroupId WHERE IsLeader=1 AND LeftAt IS NULL; IX GroupId+LeftAt; FK ghép GroupId/OfferingId |
| GroupInvitations | Id PK; CourseOfferingId FK; GroupId FK; InviteeUserId FK; InvitedByUserId FK; TokenHash varbinary(32); ExpiresAt UTC; AcceptedAt/DeclinedAt/RevokedAt UTC NULL; RV,C | UQ TokenHash; IX GroupId+InviteeUserId; không lưu raw token; chặn invitation còn hiệu lực trùng cùng group/invitee bằng transaction |

[PROPOSED] RULE-01/02/03: tạo nhóm Draft với người tạo là leader; Draft có 1–5 thành viên, Active phải 3–5. Invitation chưa nhận không giữ chỗ. Accept lấy khóa nhóm và kiểm lại enrollment, số lượng, uniqueness membership trong cùng transaction. Hai nhóm cùng mời một sinh viên: chỉ một membership hiệu lực được commit; request thua nhận GROUP_MEMBERSHIP_CONFLICT. Khi nhóm Active có đề nghị rời làm còn dưới 3, không tự xóa membership: Instructor quyết định đưa nhóm về Draft và xử lý kế hoạch/đánh giá liên quan. Không tự cho leader xóa nhóm.

[NEEDS CONFIRMATION] Chuyển leader, thay thành viên sau bắt đầu/chấm, một đề tài nhiều nhóm và cách xử lý nhóm thiếu người. Min/Max là 3/5 theo bản chép nguồn; cấu hình khác chỉ được áp dụng khi yêu cầu nguồn được xác nhận thay đổi.

### 2.3. Kế hoạch, nhiệm vụ, báo cáo, minh chứng

| Bảng | Trường thiết kế | Khóa/index/ràng buộc |
|---|---|---|
| ProjectPlans | Id PK; CourseOfferingId FK; GroupId FK; Objective nvarchar(2000); StartOn/EndOn date; RV,C | UQ GroupId; CHECK EndOn>=StartOn; một kế hoạch aggregate, lịch sử đổi quan trọng qua audit |
| Milestones | Id PK; CourseOfferingId FK; GroupId FK; ProjectPlanId FK; Title nvarchar(200); DueAt UTC; Position int; RV,C | UQ ProjectPlanId+Position; FK plan cùng nhóm |
| Tasks | Id PK; CourseOfferingId FK; GroupId FK; ProjectPlanId FK; MilestoneId FK NULL; Title nvarchar(200); Description nvarchar(4000); DueAt UTC; Status; ProgressPercent decimal(5,2); CompletedAt UTC NULL; RV,C | CHECK progress0..100; Todo=0, Done=100, InProgress/Blocked trong 0..99; Cancelled0..100 giữ lịch sử nhưng loại thống kê; IX GroupId+Status+DueAt |
| TaskAssignments | TaskId FK; GroupMemberId FK; CourseOfferingId FK; GroupId FK; IsPrimary bit; AssignedAt UTC; AssignedBy FK | PK TaskId+GroupMemberId; UQ filtered TaskId WHERE IsPrimary=1; member đang active và cùng nhóm ở thời điểm giao; ít nhất một primary khi bắt đầu task, kiểm transaction |
| ReportPeriods | Id PK; CourseOfferingId FK; Code nvarchar(50); Label nvarchar(120); OpensAt/DueAt UTC; ClosesAt UTC NULL; AllowLate bit = 1; RV,C | UQ OfferingId+Code; OpensAt<=DueAt; ClosesAt NULL hoặc >=DueAt; chu kỳ do Instructor cấu hình |
| ProgressReports | Id PK; CourseOfferingId FK; GroupId FK; ReportPeriodId FK; Status; CurrentVersionNo int; RV,C | UQ GroupId+ReportPeriodId; CurrentVersionNo>=1; FK period cùng offering; current version tồn tại khi transaction hoàn tất |
| ReportVersions | Id PK; CourseOfferingId FK; GroupId FK; ProgressReportId FK; VersionNo int; Summary nvarchar(4000); WorkDone nvarchar(max); Risks nvarchar(4000); NextPlan nvarchar(4000); SubmittedAt UTC NULL; SubmittedBy FK NULL; IsLate bit; RV,C | UQ ProgressReportId+VersionNo; version đã SubmittedAt bất biến nội dung và liên kết minh chứng; draft được sửa bằng RV |
| Evidences | Id PK; CourseOfferingId FK; GroupId FK; TaskId FK NULL; StorageKey nvarchar(300); OriginalName nvarchar(255); DetectedMime nvarchar(100); SizeBytes bigint; Sha256 varbinary(32); ScanStatus; UploadedBy FK; UploadedAt UTC; DeletedAt UTC NULL; RV | UQ StorageKey; CHECK SizeBytes>0; IX GroupId+ScanStatus; StorageKey do server sinh, không trả đường dẫn file thật |
| ReportEvidences | ReportVersionId FK; EvidenceId FK; CourseOfferingId FK; GroupId FK; AttachedAt UTC | PK ReportVersionId+EvidenceId; composite FK ngăn gắn chéo nhóm; chỉ Clean ở thời điểm submit; không gỡ khỏi version đã submit |
| Feedback | Id PK; CourseOfferingId FK; GroupId FK; ReportVersionId FK; AuthorUserId FK; Kind nvarchar(30)=Comment/Review/RevisionRequest/Approval; Body nvarchar(4000); CreatedAt UTC | IX ReportVersionId+CreatedAt; feedback append-only; Reviewer chỉ Comment, Instructor được decision; không sửa lịch sử quyết định |

[PROPOSED] Bất biến sau submit được bảo vệ ở domain/transaction và quyền DB ứng dụng không cung cấp đường update bỏ qua service. Storage không public. Upload chỉ chấp nhận PDF/PNG/JPEG đã xác thực extension, MIME và chữ ký; UploadMaxBytes mặc định đề xuất 20 MiB/file, GroupQuotaBytes 100 MiB/nhóm, cần xác nhận. Quarantine → Clean/Rejected; scanner lỗi giữ Quarantined và chặn submit/download. File đã gắn bản báo cáo nộp không bị xóa vật lý khi sửa bản sau.

[PROPOSED] Status report nằm ở aggregate ProgressReports; ReportVersions giữ nội dung và submission, lịch sử decision nằm Feedback/AuditLogs. New revision chỉ khi RevisionRequested, tăng CurrentVersionNo và đưa report về Draft trong một transaction. Người đọc lịch sử lấy phiên bản được chỉ định, không ghi đè version cũ.

### 2.4. Rubric và kết quả

| Bảng | Trường thiết kế | Khóa/index/ràng buộc |
|---|---|---|
| Rubrics | Id PK; CourseOfferingId FK; FamilyId ID; Version int; Name nvarchar(200); TargetType Group/Individual; Status; ActivatedAt UTC NULL; RV,C | UQ OfferingId+FamilyId+Version; UQ filtered OfferingId+FamilyId WHERE Status=Active; CHECK Version>=1 |
| RubricCriteria | Id PK; RubricId FK; Name nvarchar(200); Description nvarchar(2000); MaxScore decimal(9,4); Weight decimal(9,6); Position int | UQ RubricId+Position; MaxScore>0; 0<Weight<=1; tổng Weight=1 kiểm ở transaction activate/finalize |
| Evaluations | Id PK; CourseOfferingId FK; GroupId FK; TargetStudentUserId FK NULL; RubricId FK; RubricFamilyId ID; TargetKey nvarchar(80); Revision int; Status; RawScore decimal(19,9) NULL; DisplayScore decimal(5,2) NULL; RubricSnapshotJson nvarchar(max) NULL; MembershipSnapshotJson nvarchar(max) NULL; EngineVersion nvarchar(40); FinalizedAt/PublishedAt UTC NULL; FinalizedBy/PublishedBy FK NULL; ReplacesEvaluationId FK NULL; CorrectionReason nvarchar(1000) NULL; RV,C | UQ OfferingId+RubricFamilyId+TargetKey+Revision; UQ filtered OfferingId+RubricFamilyId+TargetKey WHERE Status=Published; TargetKey do server tạo từ Group hoặc Student; raw/display0..10; target khớp Rubrics.TargetType |
| CriterionScores | EvaluationId FK; RubricCriterionId FK; Score decimal(9,4); Comment nvarchar(2000) NULL | PK EvaluationId+RubricCriterionId; Score>=0; Score<=MaxScore và criterion cùng rubric kiểm trong service transaction; chỉ đổi khi Evaluation Draft |
| ContributionReviews | Id PK; CourseOfferingId FK; GroupId FK; RoundCode nvarchar(50); ReviewerUserId FK; SubjectUserId FK; Kind Peer/Instructor; Score decimal(9,4); Comment nvarchar(2000); IsApproved bit; ApprovedBy FK NULL; ApprovedAt/PublishedAt UTC NULL; RV,C | UQ GroupId+RoundCode+ReviewerUserId+SubjectUserId+Kind; score0..10; Reviewer<>Subject; Peer không được tự đặt approved/published; C chính thức do Instructor duyệt |
| FinalResultSnapshots | Id PK; CourseOfferingId FK; StudentUserId FK; Revision int; RawScore decimal(19,9); DisplayScore decimal(5,2); InputsJson nvarchar(max); FormulaSnapshotJson nvarchar(max); EngineVersion nvarchar(40); PublishedAt UTC; PublishedBy FK; SupersededAt UTC NULL; CorrectionReason nvarchar(1000) NULL | UQ OfferingId+StudentUserId+Revision; UQ filtered OfferingId+StudentUserId WHERE SupersededAt IS NULL; điểm0..10; chỉ tạo khi config F đã duyệt; snapshot immutable |

[PROPOSED] Rubric Active được xem là công khai tiêu chí cho Student đang enrolled trong cùng học phần; Draft không công khai, rubric Retired chỉ đọc qua snapshot đánh giá đã công bố đúng quyền. Reviewer không có quyền đọc rubric mặc định. Ít nhất một criterion khi Active; Draft có thể chưa có criterion. Tương tự, Survey Draft có thể chưa có question, nhưng Open bắt buộc có ít nhất một question hợp lệ.

FinalResultSnapshots là khả năng đề xuất có nghiệp vụ khi công thức điểm học phần được duyệt; mặc định không tạo dữ liệu bảng này (RULE-20). InputsJson chứa ID và raw value của từng G/I/C cùng phiên bản, không chỉ chứa điểm cuối. Khi config tắt, dashboard tổng hợp các điểm công bố riêng, không gọi chúng là điểm học phần. Nếu một offering dùng nhiều rubric family cho cùng G/I, phải xác nhận rule chọn/tổng hợp; mặc định chặn bật F khi cấu hình đầu vào không duy nhất.

[PROPOSED] ContributionReviews kiểu Instructor: UQ filtered GroupId+RoundCode+SubjectUserId WHERE Kind=Instructor để chỉ một đánh giá có thẩm quyền mỗi round, dù có nhiều Instructor. Bản đã Published không sửa tại chỗ; dùng round/revision đánh giá mới theo quy trình được xác nhận. Peer chỉ cập nhật bản nháp trong cửa sổ round; mặc định round do Instructor mở/đóng qua ConfigJson, cần xác nhận lịch.

### 2.5. Khảo sát, audit và idempotency

| Bảng | Trường thiết kế | Khóa/index/ràng buộc |
|---|---|---|
| Surveys | Id PK; CourseOfferingId FK; GroupId FK; Title nvarchar(200); Purpose nvarchar(2000); Status; AudienceMode; OpensAt/ClosesAt UTC; SettingsJson nvarchar(max); OpenedBy FK NULL; RV,C | CHECK ClosesAt>OpensAt; IX GroupId+Status; SettingsJson có retention/visibility/minAggregateCount, không chứa token |
| SurveyQuestions | Id PK; SurveyId FK; Position int; Type; Prompt nvarchar(1000); Required bit; OptionsJson nvarchar(max) NULL; MinRating/MaxRating smallint NULL; MaxTextLength int NULL | UQ SurveyId+Position; OptionsJson chứa ID option ổn định không chỉ label; rating min<max; câu hỏi/options immutable từ Open |
| SurveyInvitations | Id PK; SurveyId FK; AudienceKind nvarchar(30)=Student/Reviewer/External; InviteeUserId FK NULL; ContactCiphertext varbinary(max) NULL; TokenHash varbinary(32); ExpiresAt UTC; ConsumedAt UTC NULL; RevokedAt UTC NULL; RV,C | UQ TokenHash; invitation thuộc một survey; InviteeUserId nếu được định danh; contact chỉ lưu khi thực sự cần, mã hóa; index SurveyId+ConsumedAt |
| SurveyResponses | Id PK; SurveyId FK; AudienceModeSnapshot nvarchar(20); RespondentUserId FK NULL; InvitationId FK NULL; CreatedAt UTC; ConsentNoticeVersion nvarchar(40) | UQ filtered InvitationId WHERE NOT NULL; Anonymous bắt buộc cả RespondentUserId/InvitationId NULL; Identified bắt buộc InvitationId, RespondentUserId có thể NULL cho người ngoài |
| SurveyAnswers | SurveyResponseId FK; SurveyQuestionId FK; ValueJson nvarchar(max) | PK ResponseId+QuestionId; ISJSON; server kiểm question thuộc cùng survey, optionIDs/rating/text length hợp lệ |
| AuditLogs | Id ID PK; CourseOfferingId FK NULL; GroupId FK NULL; ActorType nvarchar(30); ActorUserId FK NULL; ActionCode nvarchar(80); EntityType nvarchar(80); EntityId nvarchar(100); CorrelationId nvarchar(80); Reason nvarchar(1000) NULL; RedactedChangesJson nvarchar(max); CreatedAt UTC | IX OfferingId+CreatedAt; append-only; không body khảo sát, raw token, password, điểm chi tiết hoặc file bytes |
| IdempotencyRecords | Id PK; ActorScopeHash varbinary(32); Operation nvarchar(100); KeyHash varbinary(32); RequestDigest varbinary(32); ResourceId ID NULL; HttpStatus smallint; ResponseMetadataJson nvarchar(max); ExpiresAt UTC | UQ ActorScopeHash+Operation+KeyHash; lưu hash/HMAC chứ không raw token; response metadata không chứa câu trả lời khảo sát/PII |

[PROPOSED] Anonymous response không FK tới user/invitation. Consume invitation + insert response/answers trong một transaction; không ghi cặp token/response vào log hoặc audit. Exact CreatedAt là dữ liệu vận hành nhạy cảm, chỉ hệ thống được dùng; UI aggregate theo khoảng thời gian thô. Đây là giảm khả năng liên kết, không bảo đảm ẩn danh tuyệt đối trước DBA, timing hoặc nội dung tự tiết lộ danh tính.

Identified response giữ InvitationId để chống trùng, nhưng thông tin định danh vẫn chỉ Instructor được xem nếu chính sách cho phép. Survey owner Student chỉ xem aggregate đã đạt ngưỡng; mặc định đề xuất minAggregateCount=5. Khi 4 phản hồi SAMPLE, aggregate sẽ bị ẩn theo default này. Không dùng filter nhỏ để suy ra người trả lời.

Idempotency scope cho survey lấy HMAC của capability token, không dùng account ngoài giả. Retry cùng key/digest trả receipt chung “đã ghi nhận”; không chứa responseId liên kết trong response ẩn danh. Khác body cùng key → 409 IDEMPOTENCY_KEY_REUSED. Với API-015 Anonymous, IdempotencyRecords.ResourceId bắt buộc NULL; ResponseMetadataJson chỉ chứa accepted/message, không responseId, invitationId, userId hoặc raw answers. RequestDigest dùng HMAC có key riêng để không dò được nội dung ít lựa chọn từ hash. Record có TTL cấu hình; sau TTL, token đã Consumed vẫn chặn response thứ hai. HMAC key lưu trong secret store, không trong database.

## 3. ERD Mermaid

[PROPOSED] Sơ đồ hiển thị khóa và quan hệ chính; composite keys/filtered index theo từ điển trên. Các bảng Identity chuẩn được rút gọn về Users.
```mermaid
erDiagram
    Users ||--o{ Enrollments : participates
    CourseOfferings ||--o{ Enrollments : contains
    CourseOfferings ||--o{ Topics : offers
    CourseOfferings ||--o{ ProjectGroups : contains
    Topics o|--o{ ProjectGroups : assigned_to
    ProjectGroups ||--o{ GroupMembers : has
    Users ||--o{ GroupMembers : joins
    ProjectGroups ||--o{ GroupInvitations : invites
    Users ||--o{ GroupInvitations : receives
    ProjectGroups ||--o{ ReviewerAssignments : scoped_review
    Users ||--o{ ReviewerAssignments : assigned
    ProjectGroups ||--o| ProjectPlans : plans
    ProjectPlans ||--o{ Milestones : schedules
    ProjectPlans ||--o{ Tasks : defines
    Milestones o|--o{ Tasks : groups
    Tasks ||--o{ TaskAssignments : assigns
    GroupMembers ||--o{ TaskAssignments : works
    CourseOfferings ||--o{ ReportPeriods : schedules
    ReportPeriods ||--o{ ProgressReports : expects
    ProjectGroups ||--o{ ProgressReports : submits
    ProgressReports ||--|{ ReportVersions : versions
    ReportVersions ||--o{ ReportEvidences : attaches
    Evidences ||--o{ ReportEvidences : linked
    ProjectGroups ||--o{ Evidences : owns
    Tasks o|--o{ Evidences : supports
    ReportVersions ||--o{ Feedback : receives
    Users ||--o{ Feedback : writes
    CourseOfferings ||--o{ Rubrics : configures
    Rubrics ||--o{ RubricCriteria : contains
    Rubrics ||--o{ Evaluations : used_by
    ProjectGroups ||--o{ Evaluations : receives
    Evaluations ||--o{ CriterionScores : records
    RubricCriteria ||--o{ CriterionScores : scored
    ProjectGroups ||--o{ ContributionReviews : assesses
    Users ||--o{ ContributionReviews : subject
    Users ||--o{ FinalResultSnapshots : receives
    CourseOfferings ||--o{ FinalResultSnapshots : publishes
    ProjectGroups ||--o{ Surveys : owns
    Surveys ||--o{ SurveyQuestions : asks
    Surveys ||--o{ SurveyInvitations : permits
    Surveys ||--o{ SurveyResponses : collects
    SurveyResponses ||--o{ SurveyAnswers : includes
    SurveyQuestions ||--o{ SurveyAnswers : answered
    CourseOfferings o|--o{ AuditLogs : scopes
    Users o|--o{ AuditLogs : acts
    Users {
        uniqueidentifier Id PK
        string DisplayName
    }
    CourseOfferings {
        uniqueidentifier Id PK
        string Code
        string Term
    }
    ProjectGroups {
        uniqueidentifier Id PK
        uniqueidentifier CourseOfferingId FK
        uniqueidentifier TopicId FK
        string Status
    }
    GroupMembers {
        uniqueidentifier Id PK
        uniqueidentifier GroupId FK
        uniqueidentifier UserId FK
        boolean IsLeader
    }
    Evaluations {
        uniqueidentifier Id PK
        uniqueidentifier RubricId FK
        uniqueidentifier GroupId FK
        string TargetKey
        int Revision
        string Status
    }
    SurveyResponses {
        uniqueidentifier Id PK
        uniqueidentifier SurveyId FK
        uniqueidentifier RespondentUserId FK
        uniqueidentifier InvitationId FK
    }
    IdempotencyRecords {
        uniqueidentifier Id PK
        string Operation
        binary KeyHash
    }
```

Quan hệ SurveyInvitations → SurveyResponses chỉ tồn tại ở chế độ Identified nên không vẽ thành FK bắt buộc chung. IdempotencyRecords độc lập theo actor scope; không tạo liên kết response ẩn danh.

## 4. Constraints cần transaction thay vì CHECK đơn bảng

| Invariant | Cách thực thi đề xuất | Lỗi trả về |
|---|---|---|
| Nhóm Active 3–5, ít nhất một và đúng một leader | Lock row ProjectGroups, đếm active members rồi cập nhật; unique index bảo vệ leader/membership | GROUP_SIZE_INVALID / GROUP_MEMBERSHIP_CONFLICT |
| Hai accept tranh chỗ thứ 5 | Transaction SERIALIZABLE hoặc UPDLOCK,HOLDLOCK nhóm; thứ tự lock group rồi membership | GROUP_FULL, không retry thao tác nghiệp vụ mù |
| Hai nhóm nhận cùng topic có MaxGroups=1 | Lock row Topic, đếm nhóm chưa Archived, kiểm capacity, gán topic | TOPIC_CAPACITY_REACHED |
| Member/task/report/evidence cùng offering/group | Composite FKs và application resource policy; member active kiểm khi assign | RESOURCE_NOT_FOUND / ASSIGNEE_INVALID |
| Weight tổng1; điểm không vượt MaxScore | Load rubric cố định, tính decimal trong transaction, activate/finalize atomic | RUBRIC_INVALID / SCORE_INCOMPLETE |
| Một Published evaluation hiện hành | Unique filtered index theo offering/family/target; supersede và publish cùng transaction | CONCURRENCY_CONFLICT |
| Submitted version bất biến | Service không expose write, kiểm SubmittedAt; attachment mutation cùng guard | REPORT_IMMUTABLE |
| Survey trả lời một lần kể cả Anonymous | Lock invitation row; kiểm survey Open và server time; consume + answers atomic | INVITATION_USED / SURVEY_CLOSED |
| Chỉ Clean files được gắn/nộp/tải | Kiểm ScanStatus, DeletedAt và group scope mỗi request, không chỉ lúc tạo URL | EVIDENCE_NOT_READY |
| Audit nghiệp vụ quan trọng không mất | Cùng DB transaction với membership/report/evaluation; no external log dependency | Rollback toàn bộ khi DB audit lỗi |

Ánh xạ FK/unique violation sang lỗi domain nhất quán; không trả raw SQL hoặc constraint name cho client. Deadlock/transient retry chỉ cho transaction idempotent, giới hạn số lần; không tự chấp nhận submission muộn sau khi retry đã vượt cutoff mà không kiểm lại server time.

## 5. Bộ dữ liệu SAMPLE nhất quán

Không phải dữ liệu UEF. Các code sau là alias đọc tài liệu; Id thật trong JSON là GUID giả lập. Không tạo Identity password, account admin hoặc token thật.

| Alias SAMPLE | Id GUID giả lập | Nội dung |
|---|---|---|
| PD-SAMPLE-01 | 10000000-0000-0000-0000-000000000001 | Project Design — lớp minh họa, học kỳ SAMPLE-2027 |
| GV-SAMPLE-01 | 20000000-0000-0000-0000-000000000001 | Giảng viên giả lập A; enrollment Instructor |
| SV-SAMPLE-01..04 | 30000000-0000-0000-0000-000000000001 đến 000004 | Bốn sinh viên giả lập; enrollment Student |
| GRP-SAMPLE-01 | 40000000-0000-0000-0000-000000000001 | Nhóm Không gian học tập, 4 thành viên, SV01 leader, Active |
| TOP-SAMPLE-01 | 50000000-0000-0000-0000-000000000001 | Khảo sát nhu cầu không gian tự học; MaxGroups=1 |
| PLN-SAMPLE-01 | 60000000-0000-0000-0000-000000000001 | Kế hoạch khảo sát, 04–22/01/2027 SAMPLE |
| MIL-SAMPLE-01 | 61000000-0000-0000-0000-000000000001 | Hoàn thiện báo cáo khảo sát |
| REP-SAMPLE-01 | 70000000-0000-0000-0000-000000000001 | Báo cáo kỳ SAMPLE-W01, version1, Submitted |
| RPV-SAMPLE-01 | 71000000-0000-0000-0000-000000000001 | Bản nội dung đã đóng băng, nộp 11/01/2027 02:00Z SAMPLE |
| EVI-SAMPLE-01..02 | 72000000-0000-0000-0000-000000000001 đến 000002 | bien-ban.pdf và bieu-do.png, Clean, liên kết reportversion |
| RUB-SAMPLE-01 | 80000000-0000-0000-0000-000000000001 | Rubric nhóm version1; trọng số 0.40/0.35/0.25 |
| SRV-SAMPLE-01 | 90000000-0000-0000-0000-000000000001 | Nhu cầu sử dụng không gian tự học, Anonymous, Draft |

Thời điểm năm 2027 chỉ là kịch bản giả lập. Mốc học phần, tuần báo cáo và deadline thực tế cần xác nhận. ReportPeriods SAMPLE-W01 có DueAt=2027-01-11T03:00:00Z, AllowLate=true SAMPLE nên report ví dụ không muộn.

| Task SAMPLE | Chủ trì | Status | ProgressPercent | Minh chứng |
|---|---|---|---:|---|
| TSK-SAMPLE-01 — Xác định vấn đề | SV-SAMPLE-01 | Done | 100 | EVI-SAMPLE-01 |
| TSK-SAMPLE-02 — Soạn bảng hỏi | SV-SAMPLE-02 | Done | 100 | EVI-SAMPLE-02 |
| TSK-SAMPLE-03 — Thu thập phản hồi | SV-SAMPLE-03 | InProgress | 50 | Chưa có |
| TSK-SAMPLE-04 — Tổng hợp kết quả | SV-SAMPLE-04 | Todo | 0 | Chưa có |
| TSK-SAMPLE-05 — Phỏng vấn bổ sung | SV-SAMPLE-01 | Cancelled | 0 | Không tính tiến độ |

Tiến độ nhóm = (100+100+50+0)/4 = 62.50%; tỷ lệ task Done = 2/4 = 50%, hai chỉ số không được đặt cùng tên. Không có task hợp lệ → null, UI “Chưa có nhiệm vụ tính tiến độ”. Quá hạn = DueAt < serverUtcNow và Status không Done/Cancelled.

Survey SAMPLE có câu hỏi Rating 1–5 “Mức độ cần thiết của không gian tự học?” và SingleChoice với option IDs morning/afternoon/evening. Không có phản hồi thật hoặc token mẫu có thể sử dụng. Rubric và điểm SAMPLE ở [05](05_ai_model_design.md).

Mẫu JSON thiết kế (không phải seed executable):
```json
{
  "sampleOnly": true,
  "offeringCode": "PD-SAMPLE-01",
  "groupCode": "GRP-SAMPLE-01",
  "memberCodes": ["SV-SAMPLE-01", "SV-SAMPLE-02", "SV-SAMPLE-03", "SV-SAMPLE-04"],
  "topicCode": "TOP-SAMPLE-01",
  "reportPeriodCode": "SAMPLE-W01",
  "gradingConfig": {
    "enabled": false,
    "status": "NEEDS CONFIRMATION"
  },
  "uploadPolicy": {
    "allowedExtensions": [".pdf", ".png", ".jpg", ".jpeg"],
    "uploadMaxBytes": 20971520,
    "groupQuotaBytes": 104857600
  }
}
```

## 6. Nguồn, validation, import/export

| Dữ liệu | Nguồn đề xuất | Validation trước ghi |
|---|---|---|
| Users/Enrollments | Admin nhập danh sách được cho phép hoặc import được xác nhận | Code trùng, vai trò, học phần tồn tại, preview lỗi theo dòng; không gửi mail tự động |
| Topics/ReportPeriods/Rubrics | Instructor đúng offering | Độ dài, lịch hợp lệ, capacity, trọng số, chưa công bố |
| Groups/Tasks/Reports/Evidences | Student trong scope và leader theo action | Đúng nhóm, trạng thái, member active, file Clean, rowversion |
| Evaluations/Contribution C | Instructor đúng offering | Đủ điểm, version đúng, quyền công bố, snapshot |
| Surveys/Responses | Draft của nhóm được Instructor mở; respondent dùng invitation | Consent notice, token hash, TTL, required/option/rating, submit atomically |

Import danh sách hàng loạt là phương án quản trị cần xác nhận, không mặc định triển khai CSV parser trong MVP. Nếu bật: chỉ Admin/Instructor được cấp quyền, preview và dry-run; mọi lỗi trả line number và code đã che PII, không âm thầm bỏ dòng. Commit batch transaction hoặc chunk có báo cáo rõ ràng; kiểm lại duplicate khi commit. Chặn công thức CSV khi xuất bằng quoting/escaping và vô hiệu hóa ô bắt đầu =,+,-,@. FR-019 export là giai đoạn sau, không giả định PDF/Excel đã có.

## 7. Vòng đời, retention và phục hồi

[NEEDS CONFIRMATION] Chưa có chính sách lưu giữ được UEF cung cấp. Không tự đặt thời hạn như quy định bắt buộc hoặc tự động xóa dữ liệu thật.

| Loại | Vòng đời đề xuất | Điều kiện xóa/ẩn |
|---|---|---|
| Nhóm/đề tài/học phần | Draft → vận hành → Archived/Closed | Archive logic, giữ membership/evaluation lịch sử |
| Báo cáo/điểm | Draft sửa được; submitted/published immutable | Chỉ retention job có phê duyệt, legal hold nếu được áp dụng |
| Minh chứng | Quarantined → Clean/Rejected; logical delete | Không xóa file đang được referenced; purge sau đối soát retention/backup |
| Invitation/token | Tạo → expire/consume/revoke | Hủy token không xóa câu trả lời hợp lệ; purge hash theo TTL đã duyệt |
| Anonymous response | Nhận → aggregate → retention expiry | Không tái gắn danh tính; xóa đồng bộ Answers; giữ thống kê chỉ khi chính sách cho phép |
| Audit | Append-only → restricted archive | Retention riêng, không expose cho Student/Reviewer |
| Backup | Chu kỳ và RPO/RTO được duyệt | Encrypted; quyền riêng; xóa theo chính sách đã xác nhận |

Đề xuất retention cấu hình theo Offering, loại dữ liệu, ngày đóng học phần và legal hold; mặc định job purge bị tắt đến khi phê duyệt. Không cam kết việc xóa ở DB lập tức xóa được mọi bản backup; cần expiry và restore replay deletion policy. Backup DB và kho file phải cùng manifest/checksum; nếu phục hồi DB nhưng thiếu blob, chặn download và hiển thị trạng thái phục hồi thay vì trả file sai.

## 8. Migration và kiểm chứng sau này

1. Duyệt dictionary, constraints và quyền DB; tạo migration khi giai đoạn code được phép bắt đầu.
2. Dùng expand/backfill/validate/contract cho schema thay đổi; không đổi Weight hoặc published snapshot bằng migration ngầm.
3. Staging chạy migration trên dữ liệu SAMPLE và bản sao đã giảm định danh nếu được phép; kiểm filtered unique, composite FK, rowversion, Unicode và timezone.
4. Backup và kiểm restore trước migration production; chỉ một migration runner có quyền DDL, app runtime quyền DML tối thiểu.
5. Rollback ưu tiên bản ứng dụng tương thích; migration phá hủy cần maintenance window và restore plan, không chạy down migration mù.
6. Kiểm orphan file, missing blob, reportversion reference, published uniqueness và survey response cardinality theo job read-only có quyền giới hạn.

**Chưa thực hiện:** tạo DB, migration, seed, import, export, backup/restore hay test ràng buộc. TC-003/004,007–030,033–036 và các concurrency/security case ở [11](11_testing_strategy.md) là kế hoạch xác minh tương ứng.
## Schema thực thi nâng cấp

Migration canonical trong [backend/migrations](../backend/migrations/001_identity.sql):
001 identity (users/roles/sessions/audit/notifications), [002 domain](../backend/migrations/002_enhancement_domains.sql), [003 ảnh/lịch](../backend/migrations/003_profile_media.sql), [004 command/assignee](../backend/migrations/004_command_integrity.sql).

Bảng chính: courses/enrollments, project_groups/members/invitations; surveys/questions/options/responses/answers/submission_keys; expertise_categories/profiles/expertise; evaluation_requests/questions/responses/appointments/activity/attachments; chat_messages/reads; polls/options/ballots/vote_items/activity; group_decisions; tasks/assignees/comments/attachments/activity; attachments private.

Unique index giữ membership hiệu lực theo user/course, một leader, một ballot/poll/user, command chống trùng. FK decision/task giữ liên kết quyết định, FK answer giữ đúng survey/question. Anonymous response không có respondent_id và submission_keys không tham chiếu response ID. SQL session lưu hash ID; nội dung phiên không chứa mật khẩu.

Hai DB được chủ dự án duyệt: ProjectDesign2027_Dev và ProjectDesign2027_Test. Migration dùng checksum + schema lock, không tự reset. [Thiết kế logic](27_enhancement_business_and_data_design.md) và [cấu hình/kiểm chứng](28_enhancement_implementation_and_operations.md) mô tả vòng đời thực tế. Retention/backup drill chưa được triển khai.
