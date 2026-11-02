# 09. Cấu trúc codebase dự kiến

[PROPOSED] Thiết kế cho modular monolith; **cây dưới đây chưa được scaffold**. Hiện repo chỉ chứa tài liệu. Mục đích là quy định ranh giới trước khi bắt đầu code theo [10](10_implementation_roadmap.md).

## 1. Cây solution tương lai

```text
ProjectDesign/
  README.md
  docs/
  ProjectDesign.sln
  global.json
  Directory.Packages.props
  .config/
    dotnet-tools.json
  src/
    ProjectDesign.Web/
      Controllers/
      Areas/Identity/
      Views/
      ViewModels/
      Filters/
      Authorization/
      wwwroot/
      Program.cs
    ProjectDesign.Application/
      Access/
      Courses/
      Projects/
      WorkTracking/
      Reporting/
      Evidence/
      Assessment/
      Surveys/
      Insights/
      Operations/
      Common/
        Authorization/
        Errors/
        Persistence/
        Storage/
        Time/
    ProjectDesign.Domain/
      Courses/
      Projects/
      WorkTracking/
      Reporting/
      Assessment/
      Surveys/
      Common/
    ProjectDesign.Infrastructure/
      Identity/
      Persistence/
        Configurations/
        Migrations/
      Evidence/
      Auditing/
      Operations/
  tests/
    ProjectDesign.Domain.Tests/
    ProjectDesign.Application.Tests/
    ProjectDesign.Integration.Tests/
    ProjectDesign.Web.Tests/
    ProjectDesign.E2E.Tests/
  deploy/
    README.md
```

global.json, package/tool manifests, migrations và mọi thư mục src/tests/deploy là **artifact tương lai**, không được tạo trong đợt documentation. Evidence và backup không nằm trong cây này; file thật ngoài deploy tree. Không tạo project ML/dataset/model registry.

## 2. Trách nhiệm từng tầng

| Tầng | Chịu trách nhiệm | Không được làm |
|---|---|---|
| Web | Route, ModelState, cookie auth, antiforgery, view/JSON, mapping ViewModel | Tính điểm bằng JavaScript làm nguồn chính, ghi DB trực tiếp từ view |
| Application | Điều phối use case, policy theo tài nguyên, DTO, transaction, validation cần dữ liệu | Phụ thuộc HttpContext/đường dẫn vật lý hoặc thực hiện SQL rải rác |
| Domain | Invariants, state transitions, value objects, rubric calculation xác định | Tham chiếu EF, ASP.NET, email, file system hoặc session |
| Infrastructure | EF mapping/repository/query, Identity stores, private storage, audit persistence, clock | Bỏ qua authorization của use case, tự công bố điểm |
| Tests | Unit domain; integration SQL thật cho constraint/concurrency; HTTP/E2E cho contract | Coi EF in-memory là bằng chứng SQL Server constraint/transaction đúng |

Web là composition root, có thể tham chiếu Infrastructure để đăng ký DI. Controller phải gọi cùng use case như JSON action; không duy trì hai phiên bản nghiệp vụ cho Razor và API.

## 3. Quy tắc phụ thuộc

```mermaid
flowchart LR
    Web["ProjectDesign.Web"] --> Application["ProjectDesign.Application"]
    Web -->|composition root only| Infrastructure["ProjectDesign.Infrastructure"]
    Infrastructure --> Application
    Application --> Domain["ProjectDesign.Domain"]
    Infrastructure --> Domain
    Tests["Tests"] --> Web
    Tests --> Application
    Tests --> Domain
```

[PROPOSED] Module bên trong Application là thư mục/namespace thay vì mỗi module một service deploy riêng. Không bắt buộc generic repository, CQRS framework, mediator hoặc message bus khi chưa thấy giá trị. EF DbContext chỉ ở Infrastructure; Application dùng port nhỏ theo nhu cầu, giữ transaction ở use case.

Read dashboard dùng projection có scope và chỉ cột cần. Module sở hữu dữ liệu quy định thao tác ghi; không để Insights cập nhật điểm. Mapping entity → DTO phải có allowlist, đặc biệt anonymous surveys và Published evaluations.

## 4. Phân chia use case và quy tắc đặt tên

| Module | Use case dự kiến | IDs truy vết |
|---|---|---|
| Access/Courses | SignIn, UpdateEnrollment, ListAccessibleOfferings | FR-001, FR-002 |
| Projects | AssignTopic, CreateGroup, ActivateGroup, AcceptInvitation, ArchiveGroup | FR-003, FR-004, FR-005 |
| WorkTracking | SavePlan, SaveMilestone, AssignTask, ChangeTaskState | FR-006, FR-007 |
| Reporting | SaveDraft, SubmitReportVersion, AddFeedback, RequestRevision, ApproveReport | FR-008, FR-009 |
| Evidence | UploadEvidence, ScanEvidence, DownloadEvidence | FR-010 |
| Assessment | VersionRubric, SaveScores, FinalizeEvaluation, PublishEvaluation, SubmitContributionReview | FR-011, FR-012, FR-013 |
| Surveys | SaveSurveyDraft, IssueInvitation, OpenSurvey, SubmitSurveyResponse, CloseSurvey | FR-014, FR-015 |
| Insights/Operations | GetScopedDashboard, ReadAudit, BackupRestoreRunbook | FR-016, FR-017, FR-018 |
| Giai đoạn sau | ExportReport, SendNotification | FR-019, FR-020 |

- Namespace/class PascalCase; biến/JSON camelCase; constants nghiệp vụ tập trung, không gõ chuỗi trạng thái rải rác.
- Entity plural ở DB theo [06](06_dataset_and_data_pipeline.md), entity C# singular; Tasks là bảng, Task domain có thể đặt ProjectTask để tránh nhầm System.Threading.Tasks.Task.
- Thời gian đặt hậu tố Utc trong entity; UI đổi sang timezone hiển thị. Percent và score dùng decimal đúng precision schema.
- Request/Response DTO tách khỏi entity và ViewModel; input không chứa actor đáng tin, role hệ thống, tổng điểm do client tính hoặc file path.
- Mỗi use case ghi ID FR/API trong chú thích thiết kế hoặc test description; test names theo behavior, không mirror câu lệnh implementation.
- Trạng thái nhóm: Draft/Active/Archived; task: Todo/InProgress/Blocked/Done/Cancelled; report: Draft/Submitted/Reviewed/RevisionRequested/Approved; survey: Draft/Open/Closed/Archived; evaluation: Draft/Finalized/Published/Superseded.
- Group leader là quan hệ thành viên, không tạo role Leader toàn cục. Quyền Instructor/Student/Reviewer lấy từ Enrollment của học phần.

## 5. Trình tự xử lý một lệnh

1. Web kiểm tra xác thực, CSRF với cookie và input syntactic validation.
2. Application tải tài nguyên theo CourseOfferingId, kiểm tra Enrollment, group ownership, action policy và rowversion.
3. Domain xác thực trạng thái/quy tắc; Application mở transaction cho thay đổi cần atomic.
4. Infrastructure ghi dữ liệu và audit tối thiểu cùng transaction; file I/O theo quy trình Quarantined/Clean của [04](04_system_architecture.md).
5. Sau commit, trả DTO đã lọc quyền và version mới; lỗi có mã/correlationId theo [13](13_api_and_interface_contracts.md).

[PROPOSED] Domain unit tests kiểm tra tính điểm, nhóm và state transitions. Integration tests dùng SQL Server riêng để kiểm tra filtered unique index, kiểm tra đồng thời số thành viên, transaction survey và sửa điểm. HTTP tests bảo đảm cả MVC lẫn JSON không bỏ policy.

## 6. Quản lý dependency và cấu hình

[PROPOSED] Tập trung version ở Directory.Packages.props, SDK ở global.json, CLI tools ở manifest sau khi xác minh. Không pin patch bằng suy đoán. Config không có mật khẩu trong source; dev dùng User Secrets, production dùng cơ chế secrets được duyệt. Dependency được scan vulnerability/license trước merge và nâng cấp có review.

Dữ liệu seed chỉ có nhãn SAMPLE, không tự provisioning admin mật khẩu mặc định. Feature flags cho điểm tổng kết và tính năng sau MVP phải mặc định tắt; không chỉ giấu menu mà còn chặn service/API.

## 7. Điều kiện cho phép tạo code

M0 phê duyệt câu hỏi có tác động cao, ADR công nghệ và quy tắc nghiệp vụ; database/contract được review; có môi trường dev được ghi nhận; bảo mật upload và survey được quyết định. Sau đó bắt đầu M1 theo [roadmap](10_implementation_roadmap.md), không tự suy ra tài liệu hiện tại đã được UEF phê duyệt.
