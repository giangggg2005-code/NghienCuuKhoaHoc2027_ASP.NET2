# 10 — Lộ trình triển khai sau khi hồ sơ được duyệt

> **Phân cấp mới 26/11/2026:** Học phần là danh mục độc lập; mỗi lớp học phần thuộc một học phần và một học kỳ. Ghi danh/nhóm/nhiệm vụ/điểm theo lớp; các ID courses cũ được giữ làm ID lớp. [Mô hình, quyền, schema 022 và API/UI hiện hành](51_subjects_course_classes_and_semesters.md) thay cách gộp học phần và lớp ở nội dung lịch sử phía dưới.

> **Cập nhật 26/11/2026:** Nhóm thống nhất trong học phần, nhiều tư cách thành viên; giảng viên duyệt thành lập trước, bầu trưởng nhóm tùy chọn sau. Cấu hình sĩ số/hoạt động theo loại nhóm, riêng Project giữ 3–5 suất sinh viên và một suất hiệu lực mỗi học phần. [Yêu cầu, trạng thái, quyền, schema 021 và API hiện hành](46_course_group_hierarchy.md) thay các quy tắc bầu trước duyệt/một nhóm cho mọi loại ở baseline cũ phía dưới.

> **Hiện hành 19/11/2026:** Đã triển khai các luồng Word theo vai trò. Còn điều kiện môi trường: SMTP Gmail, HTTPS/TURN, quyền Drive; không coi deployment/SSO/production là đã hoàn tất. Xem [30 — Triển khai theo Word](30_role_workflows_implementation.md) và [31 — Nguồn yêu cầu](31_user_functional_requirements_source.md). Baseline có ngày cũ phía dưới giữ để truy vết lịch sử.

> **Cập nhật 14/11/2026:** Phần nâng cấp survey/expert/chat/poll/task đã qua kiểm tra local; đây không phải hoàn tất tất cả milestone chấm điểm học phần trong roadmap gốc. [Bản triển khai, API và kiểm chứng](28_enhancement_implementation_and_operations.md).

**Stack hiện hành 06/11/2026: ReactJS + Node.js/Express theo yêu cầu người dùng và ADR-014.** Các ví dụ/công nghệ/lệnh .NET, EF, Identity, Razor hoặc IIS trong baseline bên dưới là lịch sử, không dùng làm hướng dẫn chạy hiện tại. Xem [09 — Source](09_codebase_structure.md), [24 — Setup](24_frontend_backend_setup.md). Quy tắc nghiệp vụ/bảo mật độc lập framework vẫn phải giữ.

> [PROPOSED] Đây là kế hoạch triển khai **chưa thực hiện**. Phạm vi lượt làm việc hiện tại chỉ là tài liệu, không scaffold, migrations, package hoặc server.

## 1. Cách ước lượng và thứ tự

Dùng kích thước tương đối S/M/L/XL cho từng milestone: S nhỏ, M trung bình, L lớn, XL có nhiều luồng/tích hợp. Đây không phải số ngày, chi phí hoặc cam kết tiến độ; đội thực hiện phải phân rã và ước lượng lại sau M0. Chưa có số người, năng lực thực tế, lịch học hoặc ngân sách để lập timeline theo ngày.

[PROPOSED] Mỗi lát cắt triển khai phải có UI → authorization → application/domain → transaction/storage → test. Không chờ xong toàn bộ UI mới kiểm tra RBAC hay phép tính. Một milestone chỉ được DONE khi có bằng chứng tương ứng; trạng thái thiết kế hiện ở [17](17_project_readiness_checklist.md).

## 2. Milestone và Definition of Done

| Mốc | Phạm vi và output dự kiến | Phụ thuộc | Ước lượng tương đối | Test/gate | Definition of Done |
|---|---|---|---|---|---|
| M0 — Chốt baseline | Duyệt FR/RULE, nhóm, scope, rubric/công bố, khảo sát; xác nhận môi trường, owner, MVP | Đầu mối giảng viên/IT và câu hỏi P0/P1 | M | Review tài liệu, fit-gap, ADR | Quyết định có người duyệt; IDs liên kết đủ; không lấy SAMPLE làm quy chế |
| M1 — Nền tảng dữ liệu/auth | Solution/layer tối thiểu, Identity, CourseOfferings, Enrollments, policy scope, schema/migration đầu tiên | M0, stack/license/secrets | L | TC-001..004; auth/scope tests | Login/logout, khóa scope, constraint/transaction hoạt động trên SQL Server; secrets ngoài repo |
| M2 — Đề tài và nhóm | Topics, ProjectGroups, GroupMembers/Invitations; Draft/Active/Archived; giao đề tài | M1; RULE-01..04/19 | L | TC-005..010; test race nhận lời mời | Active 3–5, một membership hiện hành/học phần, max5 atomic, topic cùng scope, archive giữ lịch sử |
| M3 — Thực hiện và báo cáo | ProjectPlans/Milestones, Tasks/Assignments, ReportPeriods/ProgressReports/ReportVersions, Feedback, Evidences | M2; private storage/scanner; lịch báo cáo được duyệt | XL | TC-011..020; versioning/upload/rowversion | Đi được kế hoạch → nhiệm vụ → file Clean → nộp → phản hồi → revision; bản nộp không bị ghi đè |
| M4 — Rubric, đóng góp, khảo sát | Rubrics/Criteria, Evaluations/Scores, ContributionReviews; Survey/questions/invites/responses/answers | M3 và rubric/privacy policy được duyệt | XL | TC-021..030; oracle/race/publication | Điểm khớp tính tay, chốt/công bố đúng role; peer không tự thành C; một token một phản hồi; Anonymous không có liên kết định danh |
| M5 — Dashboard và audit | Query tổng hợp đúng scope, filter, G/I/C riêng; AuditLogs tìm theo quyền | M3/M4; định nghĩa KPI | L | TC-031..034; aggregate/privacy/cache | Số liệu đối chiếu được về dữ liệu gốc; không lộ điểm nháp; noTasks/allCancelled=null; audit mutation nhạy cảm atomic/redacted |
| M6 — Xác minh tích hợp | Luồng đầu cuối, security, load, usability, UAT; sửa lỗi và ghi bằng chứng | M1–M5, môi trường/dataset được ghi nhận | L | Các TC MVP; NFR-01..06; [07](07_experiment_and_evaluation.md) | Không còn lỗi ngăn luồng/lộ dữ liệu; test có expected/actual; workload và giới hạn được báo cáo trung thực; UAT sign-off |
| M7 — Triển khai và phục hồi | Pipeline, staging/production, migration review, TLS/secrets/monitoring, backup/restore, pilot | M6; owner vận hành; approval môi trường thật | L | TC-035/036; NFR-07; diễn tập rollback/restore | Backup DB+file phục hồi có đối soát; RPO/RTO duyệt; runbook và người trực rõ; pilot được chấp thuận |
| Sau M7 — Mở rộng | FR-019 export, FR-020 notifications; tích hợp SSO/SIS/LMS hoặc chức năng khác nếu được chọn | Đánh giá pilot và ngân sách | Ước lượng lại | TC-037..040 deferred | Thiết kế riêng, policy/data-flow/privacy cập nhật, không làm tăng quyền của MVP |

## 3. Đồ thị phụ thuộc

```mermaid
flowchart LR
    M0["M0 Chốt yêu cầu"] --> M1["M1 DB và auth"]
    M1 --> M2["M2 Nhóm và đề tài"]
    M2 --> M3["M3 Kế hoạch, nhiệm vụ, báo cáo, file"]
    M3 --> M4["M4 Rubric, đóng góp, khảo sát"]
    M3 --> M5["M5 Dashboard và audit"]
    M4 --> M5
    M5 --> M6["M6 Security, performance, UAT"]
    M6 --> M7["M7 Deploy, restore, pilot"]
    M7 --> Future["Sau M7: mở rộng được duyệt"]
```

[PROPOSED] Thiết kế audit, idempotency, rowversion và ownership bắt đầu ở M1; M5 hoàn thiện tra cứu audit. Không trì hoãn ghi audit tới sau khi đã có các mutation nhạy cảm. Backup/restore runbook được lập từ giai đoạn thiết kế, dù gate diễn tập ở M7. Khảo sát và scoring có thể phát triển song song trong M4 khi chung scope/model đã ổn định.

## 4. Bàn giao giữa các mốc

| Bàn giao | Nội dung tối thiểu |
|---|---|
| BA → dev | FR/UC/AC, RULE, trạng thái, câu hỏi chưa chốt, mẫu dữ liệu giả và quyền |
| Data → backend | Field/FK/index/check, quy tắc transaction đa bảng, lịch sử/retention, cách xử lý rowversion |
| Backend → UI | Contract/error code, phân quyền, form validation, empty/loading/success/error |
| Dev → QA | Commit/build, feature flags, seed test giả, migration và các giới hạn đã biết |
| QA → owner nghiệp vụ | Kịch bản UAT, expected/actual và lỗi còn lại; không chỉ số lượng case |
| Dev/QA → vận hành | Artifact, cấu hình không có secrets, migration/rollback plan, monitoring và backup manifest |
| Vận hành → chủ dự án | Bằng chứng deploy/restore, owner, RPO/RTO thực đo, rủi ro còn lại và sign-off |

## 5. Các cổng dừng cần xử lý

- M0 chưa chốt cách tính/thẩm quyền: vẫn có thể chuẩn bị code nền sau phê duyệt phạm vi, nhưng không bật công thức điểm học phần hoặc công bố như quy định chính thức.
- Có IDOR, file public hoặc điểm chưa công bố bị lộ: không đưa dữ liệu thật vào môi trường bị ảnh hưởng; sửa và chạy lại test âm liên quan.
- Không có quét file hoạt động: file ở Quarantined, không bypass để demo bằng dữ liệu thật; dùng SAMPLE và nêu giới hạn.
- Không có bằng chứng restore: không mở pilot dữ liệu thật, dù web khởi chạy được.
- Thay yêu cầu trọng yếu sau M0: cập nhật ADR, schema/contract/test và ước lượng lại; không sửa riêng một file.

[NEEDS CONFIRMATION] Người chịu trách nhiệm từng milestone, số lượng người thực hiện, thời gian UAT, môi trường triển khai và tiêu chí mở rộng sau pilot.
