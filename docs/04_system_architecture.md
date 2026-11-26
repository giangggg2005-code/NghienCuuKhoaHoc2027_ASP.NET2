# 04. Kiến trúc hệ thống

> **Phân cấp mới 26/11/2026:** Học phần là danh mục độc lập; mỗi lớp học phần thuộc một học phần và một học kỳ. Ghi danh/nhóm/nhiệm vụ/điểm theo lớp; các ID courses cũ được giữ làm ID lớp. [Mô hình, quyền, schema 022 và API/UI hiện hành](51_subjects_course_classes_and_semesters.md) thay cách gộp học phần và lớp ở nội dung lịch sử phía dưới.

> **Hiện hành 19/11/2026:** Runtime React/Vite → Node.js/Express → SQL Server; Socket.IO chat/signaling, WebRTC/MediaRecorder, SMTP outbox. Không dùng runtime .NET/EF/Razor. Xem [30 — Triển khai theo Word](30_role_workflows_implementation.md) và [31 — Nguồn yêu cầu](31_user_functional_requirements_source.md). Baseline có ngày cũ phía dưới giữ để truy vết lịch sử.

> **Cập nhật 14/11/2026:** Kiến trúc thực thi là modular monolith Node.js/Express + ReactJS, SQL Server, Socket.IO và worker nội bộ; sơ đồ .NET bên dưới thuộc baseline lịch sử. [Bản triển khai, API và kiểm chứng](28_enhancement_implementation_and_operations.md).

**Stack hiện hành 06/11/2026: ReactJS + Node.js/Express theo yêu cầu người dùng và ADR-014.** Các ví dụ/công nghệ/lệnh .NET, EF, Identity, Razor hoặc IIS trong baseline bên dưới là lịch sử, không dùng làm hướng dẫn chạy hiện tại. Xem [09 — Source](09_codebase_structure.md), [24 — Setup](24_frontend_backend_setup.md). Quy tắc nghiệp vụ/bảo mật độc lập framework vẫn phải giữ.

**Trạng thái triển khai 06/11/2026:** frontend React và backend API đã tách riêng; backend chỉ có nền health/system status, chưa có DB/auth/nghiệp vụ. Các sơ đồ dưới là thiết kế nghiệp vụ tương lai. Cấu trúc thực tế ở [09](09_codebase_structure.md) và [24](24_frontend_backend_setup.md); thay đổi UI theo ADR-013.

[PROPOSED] Bản thiết kế modular monolith cho “Xây dựng hệ thống hỗ trợ quản lý và đánh giá quá trình thực hiện dự án trong học phần Project Design tại UEF”. Nền frontend/API đã chạy riêng; các component nghiệp vụ, SQL và benchmark của thiết kế này vẫn chưa triển khai. Yêu cầu nguồn ở [01](01_requirements.md), dữ liệu ở [06](06_dataset_and_data_pipeline.md), contracts ở [13](13_api_and_interface_contracts.md).

## 1. Context và ranh giới tin cậy

```mermaid
flowchart LR
    Admin["Admin kỹ thuật"] -->|HTTPS, quản trị vận hành| App["Web Project Design"]
    Teacher["Giảng viên phụ trách"] -->|HTTPS, học phần được giao| App
    Student["Sinh viên"] -->|HTTPS, học phần và nhóm của mình| App
    Reviewer["Giảng viên chuyên môn"] -->|HTTPS, phạm vi được mời| App
    Respondent["Đối tượng khảo sát"] -->|HTTPS, lời mời một lượt| App
    App -->|truy vấn có phạm vi| Db[("SQL Server")]
    App -->|metadata và khóa lưu trữ| Files["Kho file riêng"]
    App --> Audit["Nhật ký đã che dữ liệu"]
    Ops["Người vận hành được cấp quyền"] --> Backup["Bản sao DB, file và khóa"]
    Db --> Backup
    Files --> Backup
```

[SOURCE] Giảng viên, sinh viên và người tham gia khảo sát xuất phát từ bản chép yêu cầu. [PROPOSED] Admin là vai trò vận hành; Reviewer chỉ đọc và phản hồi nhóm có ReviewerAssignments hợp lệ, không tự có quyền chốt điểm hoặc đọc toàn học phần. Trưởng nhóm là thuộc tính GroupMember trong một nhóm, không phải role toàn hệ thống. Người dùng có thể có nhiều Enrollment ở các học phần; role toàn hệ thống không thay quyền trên tài nguyên.

Ranh giới: browser và đầu vào file là không tin cậy; Web xác thực/CSRF nhưng Application phải tự kiểm tra policy khi gọi use case; SQL và kho file là vùng riêng. Admin không tự động được đọc báo cáo/điểm/khảo sát. Ngoại lệ hỗ trợ cần cấp quyền có lý do, thời hạn và audit, còn quy trình phê duyệt cần xác nhận.

## 2. Component và phụ thuộc

```mermaid
flowchart TB
    Browser["Razor Views và JavaScript tối thiểu"] --> Web["Web: MVC, JSON actions, auth, antiforgery"]
    Web --> App["Application: use cases, DTO, resource policies, transaction boundary"]
    App --> Domain["Domain: group, task, report, rubric, survey rules"]
    Infra["Infrastructure: EF Core, Identity, file store, audit, clock"] --> App
    Infra --> Domain
    App --> Ports["Application ports"]
    Ports -. implementation .-> Infra
    Infra --> Sql[("SQL Server")]
    Infra --> Private["Private file storage"]
    Worker["Worker trong cùng bản phát hành"] --> App
```

Phụ thuộc compile: Web → Application; Application → Domain; Infrastructure → Application + Domain. Web chỉ tham chiếu Infrastructure tại composition root để đăng ký DI. Domain không biết HttpContext, EF hoặc đường dẫn đĩa. Một ứng dụng được deploy; worker quét file/chạy tác vụ cùng phiên bản có thể là tiến trình riêng nếu môi trường yêu cầu, không biến thành microservice cho MVP.

| Module | Dữ liệu sở hữu | Ranh giới thao tác |
|---|---|---|
| Access/Courses | Users, CourseOfferings, Enrollments, ReviewerAssignments | Danh sách học phần, cấp phạm vi, khóa tài khoản |
| Projects | Topics, ProjectGroups, GroupMembers, GroupInvitations | Tạo/đóng nhóm, chấp nhận lời mời, giao đề tài |
| WorkTracking | ProjectPlans, Milestones, Tasks, TaskAssignments | Kế hoạch và trạng thái nhiệm vụ |
| Reporting | ReportPeriods, ProgressReports, ReportVersions, ReportEvidences, Feedback | Nộp phiên bản bất biến và phản hồi |
| Evidence | Evidences và file riêng | Quarantine, quét, tải có quyền |
| Assessment | Rubrics, RubricCriteria, Evaluations, CriterionScores, ContributionReviews | Điểm xác định, chốt và công bố |
| Surveys | Surveys, SurveyQuestions, SurveyInvitations, SurveyResponses, SurveyAnswers | Cấu hình, mời và nhận một lượt |
| Insights/Ops | Truy vấn tổng hợp, AuditLogs, sao lưu | Chỉ đọc dữ liệu đã scope và đã công bố |

Module khác không ghi trực tiếp bảng của module sở hữu. Use case điều phối có thể gọi dịch vụ cùng tiến trình và dùng cùng Unit of Work. Không cần event bus cho MVP; Notifications và export là giai đoạn sau.

## 3. Luồng dữ liệu và invariants

```mermaid
flowchart LR
    Input["Form hoặc JSON"] --> Auth["Xác thực và chống CSRF"]
    Auth --> Scope["Tải tài nguyên theo CourseOfferingId và policy"]
    Scope --> Validate["Validation và Domain rules"]
    Validate --> Tx["Transaction nghiệp vụ"]
    Tx --> State[("Dữ liệu nghiệp vụ")]
    Tx --> Audit[("AuditLogs tối thiểu")]
    State --> Projection["Projection theo vai trò và Published"]
    Projection --> Output["ViewModel hoặc JSON DTO"]
    Upload["File upload"] --> Quarantine["Quarantined"]
    Quarantine --> Scan["Kiểm tra nội dung và malware"]
    Scan --> Clean["Clean hoặc Rejected"]
    Clean --> State
```

[PROPOSED] Mọi API nhận resource ID đều kiểm tra chuỗi học phần → nhóm → tài nguyên; không chỉ kiểm tra ID tồn tại. Các input CourseOfferingId/GroupId từ client được đối chiếu với quan hệ lưu trong DB. DTO không bind role, owner, điểm tổng hoặc trạng thái Published từ client.

- Nhóm Draft có 1–5 thành viên; Active cần 3–5; lời mời chưa chấp thuận không tính thành viên. Một sinh viên chỉ thuộc một nhóm chưa Archived trong cùng học phần, kể cả Draft.
- Chấp nhận lời mời, kiểm tra slot và uniqueness chạy cùng transaction, khóa theo nhóm/học phần cần thiết; rowversion đơn thuần trên lời mời không ngăn được phantom count.
- Nộp báo cáo chốt ReportVersion và liên kết minh chứng Clean của cùng nhóm; sửa sau RevisionRequested tạo Draft revision mới.
- Rubric đã dùng để Finalized không được sửa tại chỗ; tạo version mới. Finalized chưa lộ cho sinh viên; Published mới được đưa vào DTO công bố.
- Mặc định chỉ hiển thị G, I, C riêng. Điểm học phần tổng hợp bị khóa cho đến khi có công thức được phê duyệt.
- Survey Open đóng băng câu hỏi, cấu hình quyền riêng tư và loại đối tượng; token một lượt chỉ được tiêu thụ khi lưu câu trả lời thành công. Khảo sát ẩn danh không có FK response → user/invitation.
- Audit tối thiểu cho thao tác thay đổi điểm, quyền, thành viên, trạng thái và lượt nộp được ghi cùng transaction; không ghi raw token/câu trả lời kín vào log.

## 4. Sequence: lập nhóm và nhận đề tài

[SOURCE] Giảng viên giao đề tài trước khi nhóm thực hiện. [PROPOSED] Phân biệt công bố danh sách đề tài cho học phần với gán đề tài cụ thể cho nhóm đã Active.

```mermaid
sequenceDiagram
    actor GV as Giảng viên
    actor TN as Trưởng nhóm
    actor SV as Sinh viên được mời
    participant W as Web
    participant P as Projects
    participant DB as SQL Server
    GV->>W: Tạo hoặc công bố Topics
    W->>P: Kiểm tra giảng viên học phần
    P->>DB: Lưu topic và audit
    TN->>W: Tạo nhóm Draft và mời thành viên
    W->>P: FR-004 và FR-005
    P->>DB: Lưu nhóm, trưởng nhóm, lời mời
    SV->>W: Chấp nhận lời mời
    W->>P: AcceptInvitation với version
    P->>DB: Transaction khóa nhóm, kiểm tra enrollment và count
    alt Trùng nhóm hoặc đã đủ 5 người
        DB-->>P: Không thỏa invariant
        P-->>W: 409, không thêm thành viên
    else Hợp lệ
        P->>DB: Thêm GroupMember và tiêu thụ lời mời, audit
        DB-->>P: Commit
    end
    TN->>W: Gửi đề nghị kích hoạt nhóm
    W-->>GV: Hiển thị nhóm chờ kiểm tra
    GV->>W: Duyệt kích hoạt trong học phần phụ trách
    W->>P: Kiểm tra Instructor, 3 đến 5 thành viên và version
    P->>DB: Draft thành Active và audit
    GV->>W: Gán TOP-SAMPLE-01 cho nhóm Active
    W->>P: Kiểm tra cùng học phần và chính sách đề tài
    P->>DB: Lưu TopicId và audit trong transaction
    P-->>W: Nhóm Active có đề tài
```

[NEEDS CONFIRMATION] Một nhóm có một đề tài đang gán; Topics.MaxGroups mặc định đề xuất 1, có thể cấu hình khác sau xác nhận. Nếu áp quota, khóa kiểm tra quota cùng transaction. Giảng viên mới được archive; không xóa cascade dữ liệu đánh giá.

## 5. Sequence: báo cáo và phản hồi

```mermaid
sequenceDiagram
    actor TN as Trưởng nhóm
    actor GV as Giảng viên
    participant W as Web
    participant R as Reporting
    participant E as Evidence
    participant Q as Worker quét file
    participant DB as SQL Server
    TN->>W: Tải minh chứng lên
    W->>E: Kiểm tra ownership, quota, size, extension và signature
    alt Storage hoặc scanner không sẵn sàng trước khi nhận
        E-->>W: 503 STORAGE_UNAVAILABLE hoặc SCANNER_UNAVAILABLE
        W-->>TN: Chưa nhận upload, không trả receipt thành công
    else File được nhận vào vùng kiểm soát
        E->>E: Ghi tệp riêng với storage key do server sinh
        E->>DB: Commit metadata Quarantined
        E-->>W: evidenceId và trạng thái Quarantined
        W-->>TN: 202 Accepted, chờ kiểm tra
        Q->>E: Quét file bất đồng bộ, retry có giới hạn
        E->>DB: Clean hoặc Rejected; lỗi quét giữ Quarantined
    end
    TN->>W: Đọc lại trạng thái evidence theo quyền
    W->>E: GET metadata đã scope
    E-->>W: ScanStatus hiện hành
    W-->>TN: Chỉ Clean mới được đính kèm
    TN->>W: Submit báo cáo sau khi file Clean
    W->>R: FR-008
    R->>DB: Kiểm tra nhóm, deadline, rowversion
    R->>E: Kiểm tra mọi evidence Clean và cùng nhóm
    R->>DB: Đóng băng ReportVersion, Submitted và audit
    DB-->>W: Commit và receipt
    GV->>W: Xem phiên bản đã nộp, nhận xét
    W->>R: FR-009, kiểm tra giảng viên học phần
    R->>DB: Submitted thành Reviewed, lưu Feedback
    GV->>W: Yêu cầu sửa hoặc duyệt
    alt Yêu cầu sửa
        W->>R: RevisionRequested với lý do
        R->>DB: Lưu quyết định và audit
        TN->>W: Tạo revision Draft mới từ bản trước
        W->>R: Giữ nguyên bản đã nộp
        R->>DB: Thêm ReportVersion Draft mới
    else Duyệt
        W->>R: Approved với version hiện hành
        R->>DB: Lưu Approved và audit
    end
```

Nếu file vẫn Quarantined hoặc Rejected, từ chối submit/download bằng 409 EVIDENCE_NOT_READY; không âm thầm bỏ attachment. Upload đã được nhận với 202 giữ Quarantined khi scanner lỗi sau đó; không đổi receipt thành kết quả quét Clean. Lỗi trước nhận upload trả 503 STORAGE_UNAVAILABLE/SCANNER_UNAVAILABLE, quá byte/quota trả 413, kiểu/chữ ký bị cấm trả 415 theo [13](13_api_and_interface_contracts.md). DB/file không có transaction chung; file ghi trước metadata cần cleanup orphan và đối soát, không trả 202 khi metadata chưa commit. Nếu quá hạn và AllowLate=false, không submit; nếu true, lưu IsLate và thời điểm UTC, không tự trừ điểm.

## 6. Sequence: khảo sát và một lượt phản hồi

```mermaid
sequenceDiagram
    actor Owner as Người tạo được cấp quyền
    actor GV as Giảng viên
    actor P as Người được mời
    participant W as Web
    participant S as Surveys
    participant DB as SQL Server
    Owner->>W: Tạo Draft, câu hỏi, phạm vi và loại đối tượng
    W->>S: Kiểm tra quyền học phần hoặc nhóm của mình
    S->>DB: Lưu Draft
    GV->>W: Duyệt và Open khảo sát
    W->>S: FR-014
    S->>DB: Đóng băng câu hỏi, cấu hình và deadline
    GV->>W: Phát hành lời mời theo policy
    W->>S: Kiểm tra Instructor và scope
    S->>DB: Lưu SurveyInvitations với token hash và expiry
    P->>W: Mở landing page nhận token bằng fragment
    Note over P,W: Xóa fragment khỏi history, gửi SurveyToken trong Authorization
    W->>S: Kiểm tra hash, expiry và Survey Open
    S-->>W: DTO câu hỏi, không lộ thông tin người khác
    P->>W: Submit một lượt với answers
    W->>S: FR-015
    S->>DB: Begin transaction và tiêu thụ lời mời có điều kiện
    alt Token đã dùng hoặc khảo sát đóng
        DB-->>S: Không cập nhật được
        S-->>W: 409 INVITATION_USED hoặc SURVEY_CLOSED
    else Hợp lệ
        S->>DB: Insert Response và Answers cùng transaction
        Note over S,DB: Chế độ ẩn danh không ghi UserId hoặc InvitationId vào response
        S->>DB: Commit
        S-->>W: Receipt chung, không chứa token hoặc responseId
    end
    GV->>W: Xem kết quả tổng hợp được phép
    W->>S: Scope, Instructor xem count; aggregate chia se Student ap nguong 5
    S-->>W: Thống kê đã hạn chế nhận diện
```

[PROPOSED] Retry cùng Idempotency-Key và digest hợp lệ trả receipt cũ, không tiêu thụ token hoặc chèn response lần hai; sơ đồ từ chối token đã dùng áp dụng lượt gửi mới khác key. Với Anonymous, IdempotencyRecords không được lưu responseId trong ResourceId/metadata và không tạo mapping tới response. Token không vào query/path/log; capability được gửi qua Authorization và không dựa vào cookie respondent.

[PROPOSED] Không có gửi email tự động trong MVP; link lời mời được chia sẻ qua quy trình được giảng viên duyệt. Việc phát hành link không cấp quyền đọc dữ liệu học phần. “Ẩn danh” chỉ mô tả tách liên kết ở tầng ứng dụng; thời điểm, log vận hành hoặc nội dung tự khai vẫn có thể tạo nguy cơ nhận diện.

## 7. Sequence: rubric và công bố

```mermaid
sequenceDiagram
    actor GV as Giảng viên phụ trách
    actor SV as Sinh viên
    participant W as Web
    participant A as Assessment
    participant DB as SQL Server
    GV->>W: Tạo rubric và trọng số đề xuất
    W->>A: Validate tổng trọng số bằng 1
    A->>DB: Lưu Rubric version
    GV->>W: Nhập CriterionScores cho nhóm hoặc cá nhân
    W->>A: FR-012, Evaluation Draft
    A->>A: S = 10 nhân tổng weight nhân score chia max
    A->>DB: Lưu Draft và rowversion
    GV->>W: Finalize
    W->>A: Kiểm tra đủ tiêu chí, quyền, version
    A->>DB: Khóa Finalized, snapshot rubric và audit
    SV->>W: Xem kết quả trước công bố
    W-->>SV: Không có điểm chưa Published
    GV->>W: Publish các evaluation đã chốt
    W->>A: Kiểm tra cùng học phần và bản hiện hành
    A->>DB: Transaction Published và audit
    SV->>W: Xem điểm bản thân và điểm nhóm được công bố
    W->>A: Projection theo scope
    A-->>SV: Điểm, rubric và giải thích phép tính
```

Đính chính: giữ bản Published cũ, tạo Draft revision liên kết bản trước; khi revision mới được Finalized và Publish, transaction thay bản hiện hành và chuyển bản cũ thành Superseded. Không tạo khoảng trống hoặc công bố Draft bằng cập nhật metadata.

## 8. Giao dịch, lỗi, retry và hiệu năng

| Tình huống | Xử lý đề xuất |
|---|---|
| Validation thiếu hoặc sai miền giá trị | 422, field errors; không ghi một phần |
| Chưa xác thực / sai quyền | 401 cho JSON; 403 cho thao tác rõ phạm vi; 404 khi cần che sự tồn tại tài nguyên ngoài scope |
| Thiếu If-Match trên update aggregate có điều kiện | 428 PRECONDITION_REQUIRED; không ghi dữ liệu |
| Rowversion cũ hoặc vi phạm unique do cạnh tranh | 409, tải lại dữ liệu và cho người dùng quyết định; không ghi đè âm thầm |
| SQL transient trước commit | Retry giới hạn với backoff theo EF execution strategy, bao toàn transaction |
| Không biết commit đã thành công hay chưa | Đọc trạng thái nghiệp vụ hoặc receipt trước retry; không tự tạo bản nộp/điểm mới |
| File/quét không sẵn sàng | Trước khi nhận upload trả 503; sau khi nhận 202 giữ Quarantined; worker retry có giới hạn, không tải xuống |
| Dashboard nặng | Projection chỉ trường cần, index theo học phần/nhóm/trạng thái; phân trang; tránh N+1 |
| DB không sẵn sàng | 503 và correlationId; không hiển thị stack trace/connection string |
| Audit tối thiểu không ghi được | Hủy transaction thay đổi nhạy cảm; logging chẩn đoán ngoài transaction có thể độc lập |

[PROPOSED] RULE-15 dùng rowversion/If-Match theo contract. Các lệnh không tự nhiên idempotent cần uniqueness nghiệp vụ hoặc request receipt; không coi retry mạng là quyền nhân bản submission. Không thêm cache dùng chung cho điểm/khảo sát trong MVP; nếu thêm sau, cache key phải có phạm vi quyền và invalidation khi thu hồi quyền/công bố lại.

[PROPOSED] Tải thử 50 nhóm, 250 sinh viên, 30 phiên đồng thời; p95 thao tác thường ≤2 giây, dashboard ≤3 giây theo [07](07_experiment_and_evaluation.md). Đây là mục tiêu chờ xác nhận, chưa đo; không dùng làm cam kết khi chưa biết hạ tầng.

## 9. Logging, sao lưu và quan sát

- Log cấu trúc gồm correlationId, operation, duration, outcome và resource ID tối thiểu; không log mật khẩu, raw token, câu trả lời kín hay điểm chi tiết.
- AuditLogs chứa actor, scope, action, target, UTC, version trước/sau hoặc tóm tắt an toàn; hạn chế người đọc riêng.
- Metrics: lỗi 5xx, p95, truy vấn chậm, số file Quarantined, lỗi quét, xung đột nghiệp vụ và tuổi bản sao lưu.
- Backup đồng bộ DB, file và khóa cần khôi phục; có manifest và kiểm tra tham chiếu. Chỉ backup DB không khôi phục được minh chứng.
- Khôi phục thử ở môi trường riêng; không trả dữ liệu thật sang dev. Đề xuất RPO/RTO ở [12](12_deployment_and_mlops.md) cần người vận hành duyệt.
- [NOT APPLICABLE] Không có model serving, vector store, training jobs hay MLOps trong kiến trúc MVP.

## 10. Quyết định cần chốt trước code

Quyền tạo/mở survey, chính sách nhóm–đề tài, chính sách nộp trễ, thời hạn lưu dữ liệu, công thức tổng kết và hạ tầng vận hành theo [câu hỏi mở](20_open_questions.md). Khi thay đổi quyết định, sửa đồng thời requirements, schema, contracts, test và ADR; không chỉ đổi một màn hình.

## Mô hình nhóm hiện hành 26/11/2026

Cùng project_groups/group_members cho Project/Class/Council/Collaboration; group_join_requests bổ sung xin tham gia. Nhóm là con của học phần, hoạt động theo cờ cấu hình và quyền từng nhóm. Duyệt thành lập trước khi bầu; đồng bộ thành viên quản lý và thu hồi quyền Socket. Schema 021 và ADR-030; [hợp đồng chi tiết](46_course_group_hierarchy.md) thay unique mọi membership và thứ tự bầu trước duyệt của bản cũ.
