# 11. Chiến lược và bộ ca kiểm thử

> **Rà soát 26/11/2026:** Đối chiếu 76 mục chức năng Word và yêu cầu bổ sung; khôi phục bàn giao trưởng tạm thời trước khi rời, xử lý lời mời trùng và đồng bộ yêu cầu tham gia. [Ma trận, kiểm thử và các điều kiện chưa nghiệm thu thực tế](52_requirements_and_group_workflow_audit.md). Không suy đạt 100% từ số ca kiểm thử.

> **Phân cấp mới 26/11/2026:** Học phần là danh mục độc lập; mỗi lớp học phần thuộc một học phần và một học kỳ. Ghi danh/nhóm/nhiệm vụ/điểm theo lớp; các ID courses cũ được giữ làm ID lớp. [Mô hình, quyền, schema 022 và API/UI hiện hành](51_subjects_course_classes_and_semesters.md) thay cách gộp học phần và lớp ở nội dung lịch sử phía dưới.

> **Cập nhật 27/11/2026:** Chỉ một mô hình nhóm trong lớp học phần; tên/mô tả thể hiện mục đích, mọi nhóm dùng cùng chức năng và cách mời thành viên, không giới hạn membership theo loại. [Hợp đồng hiện hành và kiểm chứng](57_untyped_group_model.md) thay quy tắc Project/Class/Council/Collaboration cũ.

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

> **Hiện hành 19/11/2026:** Thêm academics.test.js, cập nhật flows.test.js. Đã đạt 49 ca SQL/HTTP/Socket trên Test DB, gồm scope, quota đồng thời, report versions, contribution history, điểm private/public, video signaling và mail render/retry. Xem kết quả browser và kiểm tra cuối ở docs/30. Xem [30 — Triển khai theo Word](30_role_workflows_implementation.md) và [31 — Nguồn yêu cầu](31_user_functional_requirements_source.md). Baseline có ngày cũ phía dưới giữ để truy vết lịch sử.

> **Cập nhật 14/11/2026:** Đã chạy 8 test foundation, 31 test tích hợp/hồi quy và browser desktop/mobile cho phân hệ nâng cấp. Kết quả có phạm vi local, không thay UAT/kiểm tải production. [Bản triển khai, API và kiểm chứng](28_enhancement_implementation_and_operations.md).

**Stack hiện hành 06/11/2026: ReactJS + Node.js/Express theo yêu cầu người dùng và ADR-014.** Các ví dụ/công nghệ/lệnh .NET, EF, Identity, Razor hoặc IIS trong baseline bên dưới là lịch sử, không dùng làm hướng dẫn chạy hiện tại. Xem [09 — Source](09_codebase_structure.md), [24 — Setup](24_frontend_backend_setup.md). Quy tắc nghiệp vụ/bảo mật độc lập framework vẫn phải giữ.

[PROPOSED] Đây là đặc tả kiểm thử để phát triển và nghiệm thu, **chưa thực thi bất kỳ test phần mềm nào**. TC-001–TC-040 ghép đôi với FR-001–FR-020; TC-037–TC-040 thuộc giai đoạn sau. Trạng thái thực thi ban đầu của toàn bộ ca là **NOT STARTED**. Định nghĩa yêu cầu tại [01](01_requirements.md), hợp đồng tại [13](13_api_and_interface_contracts.md), phép tính chuẩn tại [05](05_ai_model_design.md).

## 1. Phân tầng, môi trường và bằng chứng

| Tầng | Đối tượng cần kiểm chứng | Dụng cụ/hướng triển khai [PROPOSED] |
|---|---|---|
| Unit | GroupPolicy, StateTransition, RubricCalculator, ContributionPolicy; phép tính decimal và UTC | Test không phụ thuộc HTTP/DB; dùng bảng giá trị và đồng hồ giả |
| Integration | SQL Server FK/unique/check/rowversion, transaction, policy, lưu phiên bản, audit | DB SQL Server cách ly; không dùng EF InMemory để kết luận về khóa/race |
| API/MVC | Authentication, antiforgery, model validation, ownership, response; PRG của form | Test host và client có cookie/token hợp lệ; chứng minh request lỗi không làm đổi DB |
| E2E | Luồng giảng viên → sinh viên → giảng viên → dashboard trên browser | Browser tự động hoặc thao tác có biên bản; kiểm tra UI lẫn dữ liệu bền vững |
| Security | IDOR, CSRF, XSS, SQL injection, mass assignment, upload, lộ điểm/khảo sát | Chỉ môi trường được phép, dữ liệu giả, payload không phá hủy |
| Performance | NFR-03 và các race | Kế hoạch [07](07_experiment_and_evaluation.md); dụng cụ/version chọn lúc triển khai |
| UAT | Người dùng hiểu và hoàn thành nhiệm vụ, kết quả đúng quy trình | Instructor và Student đại diện ký biên bản sau lượt thử thực tế |
| Recovery | Backup DB + file + khóa mã hóa/data protection có thể khôi phục đồng bộ | Restore ở môi trường cách ly, không ghi đè production để “thử” |

Mỗi ca lưu TestRunId, build/commit, môi trường, dữ liệu trước/sau, bước thực hiện, actual, status, defect và bằng chứng đã che. PASS chỉ khi **mọi** expected đều đúng; sai một điều là FAIL. Ca chưa đủ điều kiện là BLOCKED trong biên bản chạy, không đổi thành PASS hoặc DONE.

## 2. Fixture và chuẩn kiểm tra chung

**SAMPLE, không phải dữ liệu UEF:** C1 là học phần có Instructor I1, nhóm G1 bốn Student S1–S4 với S1 làm trưởng nhóm; T1 là đề tài của G1. Dùng thêm C2/G2/I2/S5 làm dữ liệu đối chứng quyền; chỉ tồn tại ở môi trường thử. Admin A1 không được gán Instructor, Reviewer R1 chỉ được ReviewerAssignments gán G1 trong C1, ExternalRespondent X1 có lời mời khảo sát. Không dùng thông tin sinh viên thật.

- Mỗi test bắt đầu từ fixture độc lập hoặc rollback sau test; không dựa thứ tự chạy.
- Ghi rõ trạng thái ban đầu nếu khác G1 Active. Rubric SAMPLE có w = 0.40/0.35/0.25, max = 10, điểm 8/7/9; điểm chuẩn 7.90.
- Đối chiếu cùng lúc HTTP/UI, DB invariant và audit cho các lệnh làm thay đổi dữ liệu. Với từ chối, DB/file không được thay đổi một phần.
- Giả lập thời gian UTC; hiển thị Asia/Ho_Chi_Minh. Deadline dùng thời gian server, không tin đồng hồ trình duyệt.
- UploadMaxBytes và GroupQuotaBytes lấy từ cấu hình test; giá trị đề xuất 20 MiB/file, 100 MiB/nhóm vẫn [NEEDS CONFIRMATION].
- Không gửi mã độc thật hoặc thư tới người thật; dùng scanner giả lập cho các nhánh Clean/Rejected/unavailable và tệp thử an toàn.

## 3. Ca chức năng cốt lõi

| Test / yêu cầu | Điều kiện trước và đầu vào | Bước thực hiện | Kết quả mong đợi; PASS khi |
|---|---|---|---|
| TC-001 / FR-001 | S1 được kích hoạt, thông tin đăng nhập fixture hợp lệ | Đăng nhập, mở trang của S1, đăng xuất rồi truy cập lại | Có phiên đúng S1; đăng xuất mất quyền; API trả 401 sau logout, MVC về login; không lộ mật khẩu trong log |
| TC-002 / FR-001 | Tài khoản sai, khóa hoặc chưa được cấp quyền | Thử đăng nhập và gọi tài nguyên bảo vệ | Từ chối với thông báo không tiết lộ tài khoản có tồn tại; không tạo phiên; bộ đếm/rate limit theo cấu hình hoạt động |
| TC-003 / FR-002 | A1 có quyền quản trị, I1/S1 có UserId hợp lệ | Tạo C1 và phân công/ghi danh; gửi lại cùng StudentId | Tạo membership/enrollment duy nhất; dữ liệu trong C1; xử lý trùng không sinh bản ghi thứ hai |
| TC-004 / FR-002 | S1 là Student C1; A1 chỉ Admin | S1 tự gán Instructor; A1 mở điểm học tập C1 | Hai thao tác bị từ chối; vai trò và điểm không thay đổi; Admin kỹ thuật không có quyền đọc học thuật mặc định |
| TC-005 / FR-003 | G1 Active, T1 chưa được giao, I1 phụ trách C1 | I1 giao T1 cho G1 | G1 nhận đúng một topic trong C1; quan hệ được lưu và audit; UI đọc lại cùng kết quả |
| TC-006 / FR-003 | T1 đã giao G1, G2 cùng C1; T2 thuộc C2 | Giao T1 cho G2, hoặc T2 cho G1; hai request tranh cùng topic | Từ chối vi phạm uniqueness/scope; race chỉ một giao dịch thành công; không có hai nhóm giữ cùng topic |
| TC-007 / FR-004 | Nhóm Draft với lần lượt 3, 4 và 5 thành viên hợp lệ | Trưởng nhóm gửi yêu cầu; Instructor phụ trách duyệt Active ở fixture 3/4/5 thành viên | Chuyển Active; số lượng đúng; không đòi thành viên thứ 6; thao tác được ghi audit |
| TC-008 / FR-004 | Draft 2 người; request giả tạo nhóm 6; nhóm Active | Instructor thử duyệt nhóm 2; thêm người thứ 6; Student tự archive Active | Kích hoạt 2 người trả 422 GROUP_SIZE_INVALID, thêm người thứ 6 trả 409 GROUP_FULL, Student archive trả 403; Draft 1–2 vẫn lưu được để chuẩn bị; chỉ Instructor được archive, không cascade dữ liệu |
| TC-009 / FR-005 | G1 Draft có 3 người, S4 ghi danh C1, chưa thuộc nhóm hiệu lực | S1 mời S4; S4 chấp nhận bằng phiên của S4 | Invitation dùng đúng người, GroupMembers thành 4, IsLeader không đổi; không tự nhận thay người khác |
| TC-010 / FR-005 | G1 có 4 người, hai lời mời; S4 được mời vào hai nhóm C1 | Gửi hai accept đồng thời; thử accept một invite hai lần | G1 không vượt 5, S4 không thuộc hai nhóm hiệu lực C1; kết quả conflict/idempotency rõ; không phát sinh thành viên trùng |
| TC-011 / FR-006 | S1 trưởng G1 Active | Tạo plan và milestone trong thời gian hợp lệ; đọc lại | Plan/mốc gắn G1/C1; tên và ngày chính xác; thành viên G1 xem được; task sau đó tham chiếu đúng milestone |
| TC-012 / FR-006 | Milestone của G2; ngày kết thúc trước bắt đầu | S1 gắn milestone G2 hoặc lưu ngày đảo ngược | Từ chối scope và validation; không sửa plan G1; UI giữ input và nêu trường cần sửa |
| TC-013 / FR-007 | Task G1 Todo 0%, S2 được phân công | S2 chuyển InProgress 50%, Blocked 50%, trở lại InProgress 80%, rồi Done 100% | Chuyển trạng thái hợp lệ; lưu người sửa và rowversion; Done luôn 100%; dashboard tính lại đúng |
| TC-014 / FR-007 | S3 không được phân công, S5 ngoài G1 | Đổi trạng thái bằng S3/S5; assignee thử Todo 20, Done 90, InProgress 99/99.01/100 | Chặn quyền/điểm phần trăm không hợp lệ; InProgress 99 hợp lệ, 99.01 và 100 trả 422, Done 100 mới hợp lệ; leader chỉ sửa tiến độ của mình khi được giao, Instructor can thiệp theo policy có lý do; không tin AssigneeId do client giả |
| TC-015 / FR-008 | Report Draft, hai Evidences Clean của G1 | Nộp báo cáo; đọc snapshot; sửa nội dung client sau khi nộp | ReportVersions có SubmittedAt; ProgressReports chuyển Submitted; nội dung/minh chứng đã nộp bất biến; retry cùng Idempotency-Key/digest trả kết quả cũ, chỉ một submission/audit; bản client không ghi đè được |
| TC-016 / FR-008 | ProgressReports.Status=RevisionRequested, CurrentVersionNo=1 do I1 yêu cầu; V1 đã SubmittedAt | S1 tạo Draft V2, sửa và nộp; thử sửa trực tiếp V1 | V2 có số mới và snapshot mới; V1 giữ nguyên; sửa frozen version bị từ chối, không mất feedback cũ |
| TC-017 / FR-009 | Report Submitted tại C1, I1 phụ trách | I1 đánh dấu Reviewed, yêu cầu sửa kèm nhận xét; nhóm đọc | Feedback gắn đúng ReportVersion; state RevisionRequested; Student chỉ G1 đọc; tác giả/thời gian rõ |
| TC-018 / FR-009 | R1 có ReviewerAssignments cho G1; I2 không phụ trách | R1 gửi nhận xét rồi thử Approved; I2 gửi feedback | Nhận xét của R1 được phép chỉ G1 được gán; G2 cùng C1 vẫn bị chặn; R1 không duyệt chính thức/chấm điểm; I2 bị chặn; trạng thái không bị đổi trái quyền |
| TC-019 / FR-010 | S2 thuộc G1; PDF/PNG/JPEG dưới giới hạn còn quota | Upload; scanner trả Clean; tải lại bằng S2/I1 | Bắt đầu Quarantined; chỉ Clean mới tải/gắn report; nội dung/checksum khớp; storage key không lộ trong URL |
| TC-020 / FR-010 | File quá UploadMaxBytes, MIME giả hoặc scan Rejected/unavailable | Upload mỗi biến thể; thử tải file chưa Clean | File quá cỡ/loại sai bị từ chối; scan lỗi giữ Quarantined; Rejected không tải/gắn; không thực thi tệp, không mất quota do orphan |
| TC-021 / FR-011 | I1 tạo rubric Draft ba tiêu chí SAMPLE | Lưu weights 0.40/0.35/0.25 và max 10; dùng để chấm | Tổng w đúng 1; rubric version được khóa khi sử dụng; criteria/score liên kết đúng phiên bản |
| TC-022 / FR-011 | Rubric tổng w = 0.99, max = 0; một version đã dùng | Finalize/evaluate bằng rubric sai; sửa version đã dùng | Chặn cấu hình sai; version đang được evaluation tham chiếu bất biến; thay đổi hợp lệ phải tạo version mới |
| TC-023 / FR-012 | Evaluation Draft đủ ba score 8/7/9, I1 có quyền | Tính, Finalized, Published; S1 mở kết quả | Score = 7.90; Instructor xác nhận trước publish; Student thấy Published thuộc mình; riêng G/I/C, không tự có F |
| TC-024 / FR-012 | Evaluation thiếu score hoặc Draft; S1/R1/A1 không quyền chấm | Publish trực tiếp Draft; tự publish bằng các vai trò sai | Chặn chuyển sai trạng thái và actor; không lộ draft score; không cập nhật từng phần; log/audit không chứa score trái chính sách |
| TC-025 / FR-013 | Vòng peer mở, S2/S3 cùng G1; I1 có quyền duyệt C | S2 chấm S3 điểm 8; I1 ghi Instructor C và IsApproved/PublishedAt | Peer là tham khảo; C chỉ chính thức khi Instructor duyệt/công bố; tác giả và vòng đúng; không tự suy ra C từ peer |
| TC-026 / FR-013 | S2 đã chấm S3 cùng vòng | S2 chấm chính mình, POST tạo bản thứ hai cho S3 hoặc chấm người ngoài G1 | Chặn tự chấm và POST duplicate reviewer/subject/round; không phát sinh bản thứ hai; PATCH cùng bản nháp còn cửa sổ dùng rowversion được phép; ngoài nhóm bị chặn trước trả chi tiết |
| TC-027 / FR-014 | S1 là trưởng G1; I1 phụ trách C1; survey Draft có câu hỏi hợp lệ | S1 tạo Draft/questions; I1 duyệt invitation/hạn và chuyển Open | Schema và privacy mode được khóa; invitation token chỉ cung cấp lúc phát hành, DB giữ hash; không tự gửi email thật |
| TC-028 / FR-014 | Survey Open hoặc Closed | Sửa loại câu hỏi/anonymous; thử reopen Closed bằng Student | Từ chối sửa schema/mode sau Open và thao tác trái actor; Closed không nhận submit; Archived không xóa câu trả lời |
| TC-029 / FR-015 | Survey Open, token chưa dùng, câu trả lời đúng schema | Submit một lần; dùng lại token | Lần đầu 201 lưu một response/answers và consume invite atomic; retry cùng key/digest trả cùng receipt 201 không responseId; dùng key mới với token đã dùng trả 409 INVITATION_USED; không thêm response, token/raw answer không vào log |
| TC-030 / FR-015 | Token hết hạn, sai hoặc hai request cùng token | Submit mỗi trường hợp; fault giữa insert response/consume | Token sai/hết hạn trả 410, Survey Closed 409; đáp án sai 422 không consume; race tối đa một response, retry cùng key/digest có cùng receipt; cùng key khác body 409 IDEMPOTENCY_KEY_REUSED; fault rollback cả hai phía |
| TC-031 / FR-016 | Năm task 100/100/50/0/Cancelled; điểm chưa/đã publish | I1/S1 xem dashboard và filter C1/G1 | Progress 62.50%; Cancelled loại mẫu số; số báo cáo/overdue/survey khớp dữ liệu; Student chỉ thấy Published đúng phạm vi |
| TC-032 / FR-016 | S1 biết G2/C2; evaluation Draft G1 | Đổi group/offering/filter trong URL/body; thử xem score draft | Không lộ aggregate, count hoặc detail chéo phạm vi; không có điểm chưa Published; no-task trả null thay chia 0 |
| TC-033 / FR-017 | Một lệnh đổi thành viên hoặc publish thành công | Gửi lệnh, đối chiếu dữ liệu và AuditLogs | Audit ghi actor, action, resource, timestamp, correlation; đồng commit với thay đổi; không ghi token/câu trả lời mở/password |
| TC-034 / FR-017 | Student/S1 và service account thông thường | Đọc/xóa/sửa audit; giả lập lỗi append audit của lệnh bắt buộc | Đọc/sửa trái quyền bị chặn; audit bất biến với app thông thường; lệnh bắt buộc audit rollback khi append thất bại |
| TC-035 / FR-018 | Backup DB/file/keys giả lập nhất quán, môi trường restore cách ly | Operator restore; xác minh quan hệ, file checksum, login/decrypt cần thiết | Dữ liệu/file khớp checkpoint; không thiếu khóa; ghi RPO/RTO thực đo và biên bản; chỉ PASS sau diễn tập thật |
| TC-036 / FR-018 | Thiếu file hoặc khóa; checksum backup sai | Diễn tập restore và kiểm tra sau restore | Phát hiện thiếu/không giải mã được; chặn công bố môi trường “sẵn sàng”; có quy trình báo sự cố, không ghi đè production |
| TC-037 / FR-019 | Giai đoạn sau, export được phê duyệt và bật | Instructor export dữ liệu lớp được giao | Chỉ trường/phạm vi được duyệt; score Published theo chính sách; CSV chống formula injection; file xuất có kiểm soát quyền |
| TC-038 / FR-019 | MVP mặc định chưa bật export | Gọi route/export hoặc chèn filter lớp khác | Không có chức năng export hoạt động trong MVP; không phát sinh file/job ngoài phạm vi, không vô tình bật bởi query client |
| TC-039 / FR-020 | Giai đoạn sau, notification đã duyệt và bật | Phát một sự kiện rồi retry delivery | Một thông báo logic theo idempotency key; người nhận đúng scope; retry không gửi trùng không kiểm soát |
| TC-040 / FR-020 | MVP chưa bật notification, provider email giả | Phát sự kiện và thử tự chọn người nhận ngoài nhóm | Không tự gửi email/tin ra ngoài; không tạo tác dụng phụ ngoài cấu hình; không lộ danh sách người nhận |

## 4. Ca bổ sung về bảo mật, tính đúng và NFR

| Test / liên kết | Đầu vào và bước thực hiện | Kết quả mong đợi; điều kiện PASS |
|---|---|---|
| TC-041 / NFR-01, RULE-14 | S1 đổi ID ở detail/list/search/download task, report, evidence, feedback, evaluation của G2/C2; thử nested route C1/G2 | Mọi cửa vào áp cùng ownership; tài nguyên ngoài scope trả 404; không lộ tên, số lượng, file bytes hoặc sự tồn tại qua body |
| TC-042 / NFR-01 | Cookie hợp lệ nhưng thiếu/sai antiforgery token; gửi form/API đổi nhóm, publish và logout từ origin khác | Lệnh cookie-auth bị từ chối trước mutation; API adapter trả 403 ANTIFORGERY_FAILED (không mặc định 400); MVC hiện lỗi form; GET không thay state; token đúng đi tiếp policy; capability SurveyToken không fallback sang cookie |
| TC-043 / NFR-01 | Chèn chuỗi HTML/script vào tên đề tài, feedback, filename, survey answer rồi xem mọi UI liên quan | Hiển thị như văn bản an toàn; không thực thi script/sự kiện; không dùng Html.Raw với nội dung người dùng |
| TC-044 / NFR-01 | Tìm kiếm bằng dấu nháy, chuỗi SQL injection an toàn; thêm IsAdmin/IsLeader/PublishedAt vào DTO không cho phép | Tham số không sửa cấu trúc SQL; không có truy vấn trái scope; field ngoài allowlist không đổi dữ liệu/quyền |
| TC-045 / NFR-01, RULE-07 | File tên ../x, double extension, HTML giả PDF; kích thước max−1/max/max+1 byte; quota−1/quota/quota+1; scanner timeout | Path được tạo bởi server, không thoát storage; chỉ loại/chữ ký được duyệt; biên max/quota xử lý theo cấu hình; timeout giữ Quarantined |
| TC-046 / NFR-04, RULE-10/15 | Evaluation E1 Published; tạo E2 Draft sửa điểm; hai phiên finalize/publish cùng rowversion cũ | E1 còn hiển thị tới khi E2 publish atomically; lúc thay E1 thành Superseded, E2 Published; stale request 409; không có cửa sổ mất điểm hoặc hai kết quả hiện hành |
| TC-047 / NFR-02, RULE-13 | Submit anonymous survey, xem DB schema/log/export/dashboard; lọc nhóm phản hồi rất nhỏ | Anonymous response có RespondentUserId/InvitationId=NULL; IdempotencyRecords.ResourceId=NULL, metadata/receipt không responseId/raw answer; không log token/IP gắn answer; aggregate chia sẻ Student/leader dưới minAggregateCount=5 bị che (SAMPLE 4); Instructor chỉ count scope; không hứa chống suy đoán tuyệt đối |
| TC-048 / NFR-04, RULE-09/20 | Tính tổng chính xác 7.895 và 7.8949999995; score 0/max/ngoài biên; score thiếu; G/C có giá trị nhưng hệ số F chưa duyệt | Decimal: chuẩn hóa raw 9 số AwayFromZero; 7.8949999995→7.895000000 rồi display 7.90; 7.895→7.90; Round2 chỉ từ raw chuẩn hóa, không từng tiêu chí; ngoài biên/thiếu bị chặn; F dùng raw 9 G/I và chỉ khi đã duyệt; mẫu 0.7G+0.3C không thành quy chế |
| TC-049 / NFR-04, RULE-02/03 | Hai luồng accept vào nhóm 4 người; cùng SV accept hai nhóm; lỗi DB sau đếm thành viên | Atomic membership/capacity và unique giữ nguyên dưới race/rollback; tối đa 5, mỗi SV một nhóm hiệu lực/học phần; không chỉ dựa đếm ở UI |
| TC-050 / NFR-04, RULE-06/15 | Hai client sửa cùng task/report với cùng ETag/If-Match; thiếu If-Match; một client nộp rồi client kia sửa Draft cũ | Chỉ lệnh đầu hợp lệ commit; thiếu If-Match 428 PRECONDITION_REQUIRED, stale 409 CONCURRENCY_CONFLICT; report snapshot bất biến; replay cùng key/digest của lệnh idempotent trả kết quả trước, không commit lại; UI cho reload/so sánh thay overwrite |
| TC-051 / NFR-04, RULE-16 | Thời gian server sát hạn, trình duyệt sai ±1 ngày, thời điểm UTC qua ngày địa phương | Quyết định late theo server UTC; late được nhận và gắn cờ theo đề xuất, không tự trừ điểm; hiển thị đúng múi giờ, không dựa clock client |
| TC-052 / NFR-03 | Workload 50 nhóm/250 SV/30 phiên như [07](07_experiment_and_evaluation.md), ba lượt đo có warm-up | p95 normal ≤2s, dashboard ≤3s theo điều kiện đã ghi; không có 5xx trong lượt nghiệm thu; không mất invariant; báo actual chứ không tự điền kết quả |
| TC-053 / NFR-05 | Thực hiện UAT bằng bàn phím và màn hình nhỏ; tạo lỗi field, phiên hết hạn, mạng chậm | Label/focus/lỗi truy cập được; không mất input ngoài yêu cầu bảo vệ phiên; trạng thái loading/empty/success rõ; người dùng hoàn thành nhiệm vụ theo tiêu chí đã chốt |
| TC-054 / NFR-07 | Restore checkpoint gồm DB, private files, keys tại môi trường cách ly; mất một thành phần | Lượt đủ dữ liệu đọc được file và xác thực theo chính sách; thiếu thành phần được phát hiện; đo RPO/RTO so ngưỡng đã duyệt, chưa có ngưỡng thì chưa PASS nghiệm thu |
| TC-055 / NFR-02/06, RULE-18/19 | Dữ liệu hết hạn retention giả lập, đang giữ theo yêu cầu quản trị; nhóm archive còn report/eval | Không tự purge khi retention chưa xác nhận; archive không cascade; job được duyệt xử lý DB/file có biên bản và không bỏ sót references/audit tối thiểu |
| TC-056 / NFR-01/06 | Đổi quyền hoặc vô hiệu hóa S1 đang có phiên; đọc tài nguyên/audit; replay lệnh cũ với Idempotency-Key trước khi bị thu hồi | Quyền cũ bị thu hồi theo session/security stamp đã chốt; replay user-auth vẫn kiểm quyền hiện tại trước cached receipt, không lộ dữ liệu hoặc ghi thêm; cache không giữ quyền quá giới hạn; audit thay đổi quyền không chứa bí mật |

TC-041–TC-056 là định nghĩa bổ sung chuẩn. Mọi lỗ hổng phát hiện phải được tái hiện bằng regression test hoặc biên bản riêng phù hợp mức rủi ro; không sinh test chỉ để lặp lại cách code được viết.

## 5. Bảng quyết định chuyển trạng thái

| Đối tượng | Cho phép [PROPOSED] | Chặn và kiểm tra |
|---|---|---|
| Task | Todo → InProgress; InProgress ↔ Blocked; InProgress → Done; Blocked phải về InProgress trước; thao tác của assignee hoặc người có policy quản lý | Done khác 100, Todo khác 0; sửa chéo nhóm; Cancelled bị tính progress; Done → InProgress chỉ leader/Instructor có lý do, progress phải về 0..99 theo chính sách đề xuất |
| ProgressReport | Draft → Submitted → Reviewed → RevisionRequested hoặc Approved; yêu cầu sửa tạo Draft **phiên bản mới** | Sửa snapshot đã nộp; approve bởi Student/Reviewer; revision làm mất phiên bản trước |
| Survey | Draft → Open → Closed → Archived | Chỉnh schema/ẩn danh sau Open; submit khi Closed/Archived; dùng invite đã consume |
| Evaluation | Draft → Finalized → Published; sửa sau công bố tạo revision mới, thay thế Published cũ thành Superseded atomically | Publish thiếu score; sửa Finalized/Published; Student tự publish; thay thế lẻ gây mất kết quả hiện hành |

Chuyển trạng thái bổ sung chỉ được thêm khi cập nhật đồng thời [01](01_requirements.md), [05](05_ai_model_design.md), [13](13_api_and_interface_contracts.md) và bộ test; không suy ra hành động tùy ý từ tên enum.

## 6. Entry/exit và quản lý lỗi

Entry cho functional test: đặc tả/bản build truy vết được, schema và dữ liệu test tạo được, secrets thử cách ly, môi trường có SQL Server và storage giả lập. Entry UAT: các luồng nền hoàn tất, lỗi chặn đã xử lý, giảng viên hiểu những quyết định còn [NEEDS CONFIRMATION]. Những điều kiện này hiện chưa được chứng minh.

Exit [PROPOSED]: TC bắt buộc của phạm vi đã duyệt có kết quả thực thi và bằng chứng; không còn lỗi mất dữ liệu, IDOR, lộ điểm/token hoặc sai công bố; mọi lỗi thấp hơn có người chấp thuận và thời hạn sửa; performance/recovery đáp ứng ngưỡng đã duyệt; nghiệp vụ UAT được xác nhận. TC-037–TC-040 không chặn MVP khi tính năng tương ứng được giữ ngoài phạm vi và không triển khai.

Severity: Critical = truy cập trái phép/lộ điểm hoặc mất dữ liệu; High = bất biến nhóm/khảo sát/tính điểm sai; Medium = luồng có cách tránh và dữ liệu còn đúng; Low = lỗi trình bày ít ảnh hưởng. Ghi defect bằng trigger và kết quả cụ thể, không chỉ “không hoạt động”.

## 7. Trạng thái hiện tại

Đã thiết kế kế hoạch và 56 ca kiểm thử trong tài liệu này. **Chưa chạy unit/integration/E2E/security/performance/UAT, chưa restore hoặc deployment.** Việc kiểm tra file/link/ID của bộ hồ sơ là kiểm tra tài liệu, không thay kết quả kiểm thử phần mềm. Theo dõi tại [17](17_project_readiness_checklist.md).
## Kết quả nâng cấp local — 14/11/2026

- npm run build và check: React typecheck/build, backend syntax và 8 HTTP foundation tests.
- npm run test:integration: 31/31 ca trong [flows.test.js](../backend/test/integration/flows.test.js); assert DB_NAME=ProjectDesign2027_Test, không truncate/reset Dev. SQL/HTTP/Socket/Defender thật; có một ca validation thuần cho option ID và calendar date.
- MCP smoke: 11 tool, 2 prompt, 57 resource; review 51 file, 0 error/0 warning.
- Browser Playwright CLI: hai user chat realtime và search/context; survey public/CSV; poll → decision/task → review; private expert draft/final; admin role/category/enrollment; desktop và mobile 390×844.
- Hồi quy thêm: command đồng thời trả một task; hai progress cùng version nhận 200/409; revoke member/enrollment chặn quyền; video đổi lịch cùng request và chặn overlap request khác; file draft chuyên gia không thể tải trước khi final.

[28 — Bằng chứng và cách chạy lại](28_enhancement_implementation_and_operations.md). Đây không phải kết quả UAT đại diện sinh viên UEF, kiểm tải, security audit độc lập hay kiểm chứng production.

## Hồi quy bố cục và hồ sơ — 20/11/2026

[VERIFIED] Thêm 3 ca frontend cho giờ ẩn/hiện, vị trí phút, thẻ không đè khoảng thu gọn và ngày không có việc (tổng 8). Thêm 3 ca SQL integration cho lưu hồ sơ/409, validation/chặn tự cấp quyền, ảnh Clean đúng chủ/quyền thành viên/thu hồi ảnh (tổng 56); 19 test backend nền tảng vẫn đạt. Playwright kiểm lưu và tải lại hồ sơ, ảnh private, nhắn hai tài khoản, tìm/ngữ cảnh, giữ vị trí khi tải lịch sử và desktop/mobile; 70 màn hình/trạng thái theo role đã rà. [Kết quả và giới hạn](30_role_workflows_implementation.md#sắp-xếp-giao-diện-và-hồ-sơ-cá-nhân--20112026).

## Hoàn thiện giao diện — 21/11/2026

[IMPLEMENTED] Bộ lọc thu gọn, biểu đồ theo dữ liệu/phân quyền, quản lý tài khoản theo ba nhóm; Nhân sự là admin hiện có. Hợp đồng API, quyền riêng tư, ngoại lệ và bằng chứng thực thi: [32 — Hoàn thiện giao diện và tham khảo Shopping](32_ui_refinement_from_shopping_reference.md).

> **Cập nhật 28/11/2026 — giám sát quản trị:** Kiểm thử tích hợp xác nhận API monitoring chỉ cho admin, số liệu lấy từ SQL, bộ lọc bị giới hạn, role khác nhận `403`, và phản hồi không chứa audit detail, session JSON, mật khẩu, câu trả lời khảo sát hay nội dung riêng tư. Kiểm thử URL xác nhận đường dẫn canonical chỉ thuộc vai trò admin. Xem [59](59_admin_monitoring_and_reports.md).

## Hộp thông báo 23/11/2026

Kiểm tra detail của người nhận so với tài khoản khác/ID thiếu; giữ timestamp khi đọc lại; CSRF và payload không hợp lệ; read-all theo cutoff không đọc thông báo mới hoặc của người khác. Kiểm tra bốn role, chuông/đổi trang/Escape, nội dung đã chọn sau lọc chưa đọc, bộ lọc ẩn/hiện, URL tải lại và mobile. [Hợp đồng và kết quả](44_notification_inbox_and_preview.md).

## Báo cáo Tổng quan 26/11/2026

OverviewReports dùng GET /api/v1/overview/reports?days=7|30|90 theo role đang chọn. Báo cáo ngày Việt Nam, kỳ trước, biểu đồ/bảng tương tác, CSV và cập nhật. Kiểm tra owner/enrollment/role, kỳ và ngày, query sai và mobile; không suy ngày hoàn thành từ updated_at, không trả anonymous responses hoặc điểm chưa công bố. Schema giữ 020. [Hợp đồng, yêu cầu và kiểm chứng](45_overview_statistics_and_dynamic_charts.md).

## Việc của tôi theo học phần — 26/11/2026

Danh sách dưới lịch mặc định học phần ghi danh mới nhất, đổi bằng dropdown; courseId áp dụng trước paging và cả thống kê. GET /my-tasks/courses trả danh mục/defaultCourseId, GET /my-tasks nhận courseId UUID tùy chọn. Lịch và consumer không truyền courseId giữ hợp đồng trước. Không seed Dev hoặc đổi schema. [Yêu cầu, API, quyền và kiểm chứng](47_my_tasks_course_filter.md).

## Khung chat rộng — 26/11/2026

Trang tin nhắn tràn chiều rộng phần nội dung; danh sách hội thoại co giãn, panel thông tin/tìm kiếm nằm cạnh hoặc nổi theo container 1100px. Sidebar thu gọn và mobile không che ô soạn tin. Không thay API/quyền hoặc loại nhóm. [Bố cục và kiểm chứng](48_wide_group_messenger_layout.md).

## Điều hướng một hàng — 26/11/2026

Workspace chỉ một header trên cùng: tìm kiếm, tin nhắn, chuông và menu tài khoản/đổi role. Thanh dọc chứa nghiệp vụ; không render lại Danh mục/Tổng quan/Học phần hay thanh vai trò thứ hai. Cảnh báo/Báo cáo về sidebar, Tin nhắn/Thông báo/Tài khoản chỉ trên header. [Quy tắc và kiểm chứng](49_single_header_and_navigation_ownership.md).

## Bố cục theo mẫu Smart Home — 26/11/2026

Workspace bốn role có khoảng cách/card/heading đồng nhất, welcome Tổng quan, điểm nhấn tím nhẹ, icon và BrandMark SVG riêng. Giữ Be Vietnam Pro, màu trạng thái, một header, chat rộng và nghiệp vụ/API hiện hành. [Đối chiếu nguồn, triển khai và kiểm chứng](50_smart_home_visual_reference.md).
# Bổ sung kiểm thử nhập và duyệt ghi danh — 29/11/2026

Kiểm thử phải bao phủ parser CSV/XLSX/DOCX, từ chối định dạng cũ/hỏng/quá giới hạn, Admin-only, đối chiếu email/MSSV chính xác, trùng dòng, tài khoản thiếu/khóa/sai vai trò/đã ghi danh, điều kiện tiên quyết, trùng học phần–học kỳ, thay đổi trạng thái giữa preview và commit, idempotency, audit không chứa nội dung tệp và bố cục desktop/mobile. Ma trận hiện hành tại [60](60_admin_enrollment_three_methods.md).
