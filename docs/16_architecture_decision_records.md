# 16. Architecture Decision Records

[PROPOSED] Các quyết định dưới đây là bản thiết kế để review, **chưa được giảng viên/UEF phê duyệt**. Trạng thái dùng `proposed`, `pending`, `accepted`; ADR-013 ghi accepted cho cấu trúc, ADR-014 ghi accepted cho ReactJS/Node.js theo yêu cầu người dùng; ADR-001–012 vẫn là baseline đề xuất/chờ duyệt. Khi chấp thuận phải bổ sung người quyết định, ngày, điều kiện và bằng chứng; thay đổi sau đó tạo ADR mới hoặc ghi supersedes, không xóa lịch sử.

## 1. Sổ quyết định

| ADR | Quyết định | Trạng thái | Phụ trách duyệt đề xuất |
|---|---|---|---|
| ADR-001 | Modular monolith | proposed | Technical Lead |
| ADR-002 | .NET 10 / EF Core 10 / SQL Server | proposed | Technical Lead và vận hành |
| ADR-003 | Identity và phân quyền theo tài nguyên học phần | proposed | Security reviewer và chủ nghiệp vụ |
| ADR-004 | Kho evidence riêng, quarantine và quét | pending | Vận hành và chủ nghiệp vụ |
| ADR-005 | Survey có chế độ định danh/ẩn danh và token một lượt | pending | Giảng viên và người phụ trách dữ liệu |
| ADR-006 | Rubric version, decimal và công bố có thẩm quyền | pending | Giảng viên phụ trách |
| ADR-007 | Nhóm 3–5, membership độc nhất và giao dịch | pending | Giảng viên phụ trách |
| ADR-008 | Razor MVC và JSON actions dùng chung use case | proposed | Technical Lead |
| ADR-009 | ReportPeriods và phiên bản báo cáo bất biến | pending | Giảng viên phụ trách |
| ADR-010 | Release có migration review, backup và restore rehearsal | pending | Vận hành và chủ nhiệm |
| ADR-011 | Không dùng AI cho MVP | proposed | Chủ nhiệm dự án |
| ADR-012 | Hoãn exports và notifications mở rộng | pending | Chủ nghiệp vụ |
| ADR-013 | Tách React frontend, Web API backend và MCP phát triển | accepted (cấu trúc repo) | Theo yêu cầu người dùng 06/11/2026 |
| ADR-014 | ReactJS frontend và Node.js/Express backend | superseded (backend) bởi ADR-032 | Yêu cầu chủ dự án 06/11/2026 |
| ADR-032 | Backend ASP.NET Core/EF Core thay Node.js, AI cục bộ qua Ollama | accepted | Chủ dự án, 12/2026 |

## ADR-001 — Modular monolith

- **Bối cảnh:** Các module nhóm, nhiệm vụ, report, điểm và survey có nhiều giao dịch chung. Quy mô MVP và nhân lực thực tế chưa xác nhận.
- **Quyết định đề xuất:** Một ứng dụng deploy, một SQL Server database, module tách namespace/quyền sở hữu dữ liệu. Web/Application/Domain/Infrastructure theo [04](04_system_architecture.md) và [09](09_codebase_structure.md).
- **Thay thế:** Microservices hoặc một project không ranh giới. Chưa có yêu cầu vận hành độc lập để bù chi phí giao dịch phân tán; một project vẫn có thể dùng cho prototype nhưng dễ trộn policy.
- **Hệ quả:** Triển khai và atomic consistency đơn giản hơn; phải kiểm phụ thuộc để không biến module thành truy cập DB tùy tiện.
- **Điều kiện xem lại:** Nhiều đội phát hành độc lập hoặc module có nhu cầu tải/độ sẵn sàng khác biệt được đo, không chỉ vì số bảng tăng.
- **Liên quan:** FR-001 đến FR-018; M1–M7.

## ADR-002 — Stack .NET và SQL Server

- **Bối cảnh:** Prompt ưu tiên ASP.NET Core MVC/Web API, EF Core và SQL Server nhưng ghi rõ là công nghệ đề xuất.
- **Quyết định đề xuất:** net10.0, EF Core 10 cùng SQL Server provider/Identity EF tương thích; Razor Views và Bootstrap 5.3.x.
- **Kiểm chứng:** Dòng .NET 10 LTS, EF10 yêu cầu .NET10 và Bootstrap MIT đã được tra nguồn chính thức tại [03](03_research_and_references.md). SDK feature band/patch, package patch, công cụ test và server edition **VERIFY** ở M1.
- **Thay thế:** MVC5/.NET Framework khi buộc legacy; Laravel khi đội PHP phù hợp; Node.js khi đội JavaScript có lợi thế thực tế. Không khóa version/thư viện thay thế khi chưa research.
- **Hệ quả:** Cần kỹ năng C#, SQL và quản lý dependency. Developer edition chỉ dev/test; production license phải được duyệt.
- **Điều kiện xem lại:** Hạ tầng/cấp phép hoặc năng lực đội không đáp ứng; ghi đánh giá mới trước khi scaffold.

## ADR-003 — Identity và resource policies

- **Bối cảnh:** Role toàn cục không đủ ngăn truy cập nhóm khác, điểm hoặc file bằng ID.
- **Quyết định đề xuất:** Identity cookie cho web; Admin kỹ thuật tách khỏi Instructor/Student/Reviewer theo Enrollments. Reviewer còn cần ReviewerAssignments đúng nhóm. Trưởng nhóm là GroupMembers.IsLeader.
- **Policy:** Kiểm scope server ở mọi use case, DTO và download; actor/owner lấy từ server. 401 cho JSON chưa login, 403 sai role, 404 tài nguyên ngoài scope; MVC redirect login an toàn. Cookie mutations có antiforgery.
- **Thay thế:** Chỉ role attributes hoặc chỉ ẩn nút UI không đủ bảo vệ tài nguyên; tự viết password store tăng rủi ro.
- **Hệ quả:** Phải kiểm quyền cả list/detail/export/dashboard; Admin không mặc định đọc điểm/nội dung. Quy trình hỗ trợ có quyền tạm thời cần xác nhận.
- **Liên quan:** RULE-14, FR-001/002/010/012/015/016/017 và [14](14_security_privacy_and_responsible_ai.md).

## ADR-004 — Evidence storage và quét

- **Bối cảnh:** Minh chứng là dữ liệu nhóm, có thể chứa thông tin cá nhân hoặc mã độc; DB cần metadata, không có yêu cầu public link.
- **Quyết định đề xuất:** File ngoài app/wwwroot với storage key do server sinh; DB giữ size/hash/MIME/owner và ScanStatus Quarantined/Clean/Rejected. Chỉ Clean được gắn vào bản nộp và tải bằng controller kiểm quyền.
- **Cấu hình đề xuất:** PDF/PNG/JPEG; 20 MiB/file và 100 MiB/nhóm theo [06](06_dataset_and_data_pipeline.md), [NEEDS CONFIRMATION].
- **Thay thế:** File trong wwwroot gây bỏ qua scope; blob trực tiếp SQL tăng nhu cầu backup DB; object storage riêng có thể chọn sau nếu hạ tầng phù hợp.
- **Hệ quả:** Cần scanner và xử lý nhất quán DB/file; scanner lỗi giữ Quarantined. Backup phải gồm cả file và metadata.
- **Điều kiện duyệt:** Người vận hành xác nhận scanner, quota, ACL và retention trước pilot; không giảm bảo vệ để tiếp tục demo.

## ADR-005 — Privacy và một lượt survey

- **Bối cảnh:** Nguồn yêu cầu nhiều loại người trả lời nhưng chưa quy định ẩn danh, định danh, thời hạn hoặc quyền đọc phản hồi.
- **Quyết định đề xuất:** Cấu hình Identified/Anonymous ở Draft; Instructor duyệt Open, đóng băng câu hỏi/chính sách; Draft/Open/Closed/Archived, không reopen.
- **Thiết kế:** Token ngẫu nhiên đủ entropy chỉ lưu hash, expiry/consume server-side. Consume token + insert response/answers cùng transaction. Anonymous response không có FK user/invitation và không lưu mapping trong audit/log; không hứa ẩn danh tuyệt đối.
- **Quyền xem:** Student owner xem aggregate đã bảo vệ nhóm nhỏ; mặc định ngưỡng đề xuất 5, nên 4 phản hồi SAMPLE không công bố aggregate. Reviewer/External không đọc kết quả survey nếu không có cấp quyền riêng.
- **Thay thế:** Link public không giới hạn lượt hoặc lưu user ID rồi chỉ ẩn tên không đáp ứng mục tiêu một lượt và giảm liên kết định danh.
- **Hệ quả:** Quản trị token và chống retry/replay cần transaction/idempotency; không thể cung cấp mapping tìm danh tính cho anonymous response. Timing/nội dung tự tiết lộ vẫn có rủi ro.
- **Cần xác nhận:** Ai được tạo/mở, disclosure/consent notice, ngưỡng aggregate, retention và quyền xem identified/raw responses.
- **Liên quan:** FR-014/015, API-014/015 và [06](06_dataset_and_data_pipeline.md).

## ADR-006 — Rubric và công bố điểm

- **Bối cảnh:** Không có trọng số chính thức hoặc công thức điểm tổng kết UEF trong nguồn.
- **Quyết định đề xuất:** Rubric version với trọng số tổng đúng 1, max score >0. Engine dùng decimal, S=10×Σ(weight×score/max), làm tròn một lần 2 số theo AwayFromZero.
- **Quy trình:** Evaluation Draft → Finalized → Published; chỉ Instructor đúng học phần chốt/công bố. Đính chính bằng revision; bản Published cũ chỉ chuyển Superseded khi publish bản thay thế atomically.
- **Tổng hợp:** G, I, C hiển thị riêng theo quyền. F và FinalResultSnapshots mặc định disabled cho tới khi công thức được người có thẩm quyền duyệt. Peer reviews là đầu vào; Instructor duyệt C, không tự động nhân điểm nhóm bằng hệ số đóng góp.
- **Thay thế:** Trọng số hard-code, sửa rubric đã dùng hoặc AI sinh điểm không đáp ứng truy vết/giải thích.
- **Hệ quả:** Lưu snapshot rubric, thành viên và engine version; cần test oracle tính tay, midpoint và bản thay thế.
- **Cần xác nhận:** Thang/tiêu chí, G/I/C, làm tròn, người duyệt, số round và công thức chính thức. SAMPLE 40/35/25 và 7.90 không phải chính sách UEF.
- **Liên quan:** RULE-20, FR-011/012/013, [05](05_ai_model_design.md).

## ADR-007 — Nhóm 3–5 và cạnh tranh

- **Bối cảnh:** [SOURCE] Nhóm 3–5 từ bản chép ảnh; cách xử lý Draft/thiếu người/quá người chưa có.
- **Quyết định đề xuất:** Draft 1–5, Active 3–5, Archived chỉ Instructor. Người tạo là leader; invitation Pending không giữ chỗ; không cho member tham gia hai nhóm chưa Archived trong một offering kể cả Draft.
- **Thiết kế:** Unique active membership, khóa nhóm và count trong accept/activate transaction; rowversion cho conflict chỉnh sửa. Group archive không cascade lịch sử; leader không tự hủy nhóm.
- **Đề tài:** Một nhóm có một đề tài hiện hành; Topics.MaxGroups mặc định đề xuất 1, cấu hình khác phải được Instructor duyệt, kiểm quota atomically.
- **Thay thế:** Chỉ validate UI/count trước transaction có thể tạo người thứ 6; giới hạn Draft tối thiểu 3 sẽ khiến không thể bắt đầu nhóm.
- **Hệ quả:** Cần quy trình xử lý Draft bỏ dở, thay leader và member rời làm Active dưới 3; không tự xóa membership đã ảnh hưởng điểm.
- **Cần xác nhận:** Quyền rời/thay thành viên, thời điểm khóa nhóm và MaxGroups. Chi tiết ở [01](01_requirements.md), [06](06_dataset_and_data_pipeline.md).

## ADR-008 — Razor MVC và JSON contracts

- **Bối cảnh:** Web theo vai trò, form CRUD, bảng tiến độ và chấm điểm; chưa có nhu cầu client độc lập.
- **Quyết định đề xuất:** Razor Views + Bootstrap, JS tối thiểu; JSON actions cho thao tác cần thiết và hợp đồng thiết kế API-001…API-020 dùng chung Application use cases.
- **Thay thế:** SPA/API tách deploy tăng build/state/auth cần quản lý. MVC thuần vẫn khả thi nhưng cần contract rõ cho integration tests và future client.
- **Hệ quả:** Cookie/CSRF thống nhất; request DTO khác entity. API-018 là operations contract không HTTP; FR/API-019/020 future chưa cung cấp route MVP.
- **Điều kiện xem lại:** Có app mobile/client độc lập hoặc tương tác client phức tạp được chứng minh; không chuyển vì sở thích.
- **Liên quan:** [13](13_api_and_interface_contracts.md).

## ADR-009 — ReportPeriod và phiên bản bất biến

- **Bối cảnh:** Nguồn cần báo cáo định kỳ và minh chứng nhưng không quy định chu kỳ/hạn hoặc sửa sau nộp.
- **Quyết định đề xuất:** Instructor cấu hình ReportPeriods, deadline/AllowLate; mỗi group/period một ProgressReport, ReportVersions nhiều phiên bản, ReportEvidences gắn phiên bản cụ thể.
- **Quy trình:** Draft → Submitted → Reviewed → RevisionRequested hoặc Approved. Chỉ khi RevisionRequested mới tạo Draft revision; SubmittedAt đóng băng nội dung/attachments cũ. Feedback append-only.
- **Thay thế:** Ghi đè một report duy nhất gây mất lịch sử và sai minh chứng khi đánh giá; tự đặt báo cáo tuần là chính sách chính thức không có nguồn.
- **Hệ quả:** Có thêm bảng version và điều hướng lịch sử; cần concurrency và kiểm file Clean trước submit.
- **Cần xác nhận:** Chu kỳ, deadline, nộp trễ, grace window và cách xử lý khi đóng học phần. Không tự trừ điểm vì IsLate.
- **Liên quan:** FR-008/009/010; [04](04_system_architecture.md), [06](06_dataset_and_data_pipeline.md).

## ADR-010 — Deployment, backup và restore

- **Bối cảnh:** DB chứa metadata còn file ở kho riêng; deploy/migration không được làm mất minh chứng hoặc khóa đọc dữ liệu.
- **Quyết định đề xuất:** Artifact bất biến, staging trước production, migration review bằng principal riêng, backup DB/file/keys với manifest và restore rehearsal.
- **Thay thế:** Auto-migrate runtime hoặc chỉ backup DB không chứng minh khả năng phục hồi toàn bộ hệ thống.
- **Hệ quả:** Cần người chịu trách nhiệm, lịch backup và diễn tập; rollback app chỉ khi schema tương thích. Restore không là thao tác HTTP tùy ý.
- **Cần xác nhận:** Host, SQL edition, license, RPO/RTO/retention và cửa sổ bảo trì; số tham khảo ở [12](12_deployment_and_mlops.md) không phải SLA.
- **Liên quan:** FR-018, API-018, M7.

## ADR-011 — AI ngoài MVP

- **Bối cảnh:** Nguồn là hệ thống quản lý quy trình; tên mẫu tài liệu có AI không tạo thêm yêu cầu model.
- **Quyết định đề xuất:** Không training, LLM, ML, RAG, dataset pipeline hoặc MLOps trong MVP. Điểm do rule engine xác định và người có quyền duyệt.
- **Thay thế:** AI tự chấm hoặc sinh hệ số đóng góp thêm rủi ro giải thích và dữ liệu mà không có yêu cầu nguồn.
- **Hệ quả:** Các file mẫu AI vẫn giữ nhưng ghi NOT APPLICABLE và chuyển thành thiết kế scoring/data/operations phù hợp.
- **Điều kiện xem lại:** Có nhu cầu được chấp thuận, đánh giá lợi ích, privacy, consent và test riêng. AI tương lai không tự thay quyền công bố hoặc quyết định điểm.
- **Liên quan:** [05](05_ai_model_design.md), [14](14_security_privacy_and_responsible_ai.md).

## ADR-012 — Hoãn tính năng mở rộng

- **Bối cảnh:** Dashboard và quản lý quá trình là nguồn; exports/notifications/backup/audit là bổ sung thiết kế.
- **Quyết định đề xuất:** Audit tối thiểu và backup vận hành vào MVP vì bảo vệ thay đổi nhạy cảm/phục hồi. Export CSV/Excel/PDF và thông báo email/push ở giai đoạn sau, chưa cài thư viện hoặc tích hợp nhà cung cấp.
- **Thay thế:** Xây toàn bộ định dạng/thông báo ngay làm tăng phạm vi và đường lộ dữ liệu khi chưa xác nhận nhu cầu.
- **Hệ quả:** MVP hiển thị dashboard trên web; link khảo sát không mặc định được hệ thống gửi email. Quyền export phải được thiết kế cùng scope khi mở tính năng.
- **Cần xác nhận:** Định dạng cần thiết, đối tượng nhận, trigger, lưu dữ liệu, quota và license thư viện.
- **Liên quan:** FR-017/018 MVP đề xuất; FR-019/020 future; [10](10_implementation_roadmap.md).

## ADR-013 — Tách frontend, backend và công cụ UI

**Cập nhật:** lựa chọn backend ASP.NET trong quyết định này đã được thay bởi ADR-014. Ranh giới thư mục và vai trò MCP vẫn giữ.

- **Trạng thái:** accepted cho cấu trúc repository, ngày 06/11/2026; căn cứ yêu cầu người dùng giữ UI kit đã cung cấp rồi tách frontend/backend rõ ràng.
- **Quyết định:** frontend/ giữ React/Vite/TypeScript; backend/ là ASP.NET Core Web API net10.0; tools/uef-pd-ui-mcp/ là công cụ phát triển. Root package.json điều phối, từng phần có config và README riêng.
- **Ranh giới:** Không scaffold UI Razor trùng. MCP không xử lý nghiệp vụ người dùng. Frontend/src là nguồn UI duy nhất; MCP kit là bản sinh.
- **Kết nối local:** Vite proxy /api tới backend 5080; backend chỉ có health và system/status, chưa có Identity/SSO/SQL/endpoint học phần. Mock vẫn là mặc định UI.
- **Hệ quả:** Thay lựa chọn UI Razor trong ADR-008 cho triển khai hiện tại; nguyên tắc một nguồn use case backend vẫn giữ. Các quyết định quyền, dữ liệu, scoring và triển khai production của ADR khác chưa được tự động phê duyệt.
- **Bằng chứng:** [Cấu trúc hiện tại](09_codebase_structure.md), [hướng dẫn setup](24_frontend_backend_setup.md), source frontend/backend và kiểm tra build/HTTP/MCP.

## ADR-014 — ReactJS và Node.js theo lựa chọn người dùng

> **Đã thay phần backend bởi [ADR-032](#adr-032--backend-aspnet-core-thay-nodejs).** Frontend ReactJS vẫn giữ.

- **Trạng thái:** accepted ngày 06/11/2026; người quyết định: chủ dự án qua yêu cầu “sử dụng reactjs và notejs”, được hiểu là ReactJS và Node.js.
- **Quyết định:** frontend giữ React/Vite/TypeScript; backend dùng Node.js 24, JavaScript ES Modules và Express 5. Mỗi phần có package/lockfile và lệnh chạy riêng.
- **Thay thế:** Thay nền ASP.NET trong ADR-013 và lựa chọn .NET/EF/Identity của baseline ADR-002/003/008 về mặt công nghệ. Không cần solution, global.json hoặc helper SDK .NET.
- **Tương thích:** Giữ cổng backend 5080, /health và /api/v1/system/status cùng payload hiện có; frontend vẫn proxy /api và dùng mock cho nghiệp vụ.
- **Giới hạn:** Không tự đổi schema/SQL Server sang MongoDB, thêm JWT hoặc coi auth/DB đã có. Các invariant về quyền, điểm, nhóm, báo cáo và khảo sát không thay đổi.
- **Bằng chứng:** [Backend Node](../backend/README.md), [cấu trúc](09_codebase_structure.md), [setup](24_frontend_backend_setup.md); kiểm HTTP bằng node:test và browser proxy.
- **Ghi nhớ:** Yêu cầu này là stack mặc định cho những lần phát triển tiếp; nội dung ASP.NET trong tài liệu cũ chỉ là lịch sử kỹ thuật.

## 2. Cách duy trì ADR

Khi phê duyệt một ADR: ghi ngày theo timezone dự án, người duyệt, phạm vi áp dụng và link biên bản. Khi thay đổi: xác định requirement/rule/schema/API/test/milestone bị ảnh hưởng; cập nhật [bảng rà soát](21_cross_document_review.md). Không dùng trạng thái accepted để biểu thị “đã viết xong tài liệu”.
## ADR-015 — SQL Server riêng Dev/Test cho nâng cấp

**Accepted by project owner — 14/11/2026.** Tái sử dụng SQL Server đang chạy, tạo ProjectDesign2027_Dev và ProjectDesign2027_Test, giữ các DB khác. Node.js dùng mssql/msnodesqlv8 với Windows integrated local; migration SQL có checksum/lock, không tự reset hoặc chạy khi server start. Không đổi ReactJS + Node.js đã chốt ở ADR-014.

## ADR-016 — Local auth và vai trò chuyên gia do admin cấp

**Accepted by project owner — 14/11/2026.** Giai đoạn này email/password cục bộ; đăng ký chỉ student, một user nhiều role. Scrypt + SQL session/cookie/CSRF. Admin cấp expert/lecturer. Expert góp ý khác người chấm rubric, không tự có quyền chấm/công bố điểm. SSO UEF chưa nối; không tạo password/account mẫu Dev.

## ADR-017 — Anonymous aggregate-only

**Accepted by project owner — 14/11/2026.** Student owner chỉ đọc/xuất thống kê tổng hợp của survey anonymous. Không có respondent FK hoặc liên kết dedupe/receipt với response. Chặn raw endpoint/CSV; ngưỡng bucket/trend nhỏ 5 là lựa chọn kỹ thuật của bản local, không nhận là quy định UEF.

## ADR-018 — Cộng tác dùng nhóm Project Design

**Accepted by project owner — 14/11/2026.** Chat, poll, decision và task dùng cùng project_group. Draft 1–5 để hình thành nhóm; Active 3–5 do lecturer đúng course duyệt. Membership/enrollment và role được kiểm server. Poll snapshot khi đóng, tie cần bình chọn mới; leader chốt sole winner + tạo tasks atomic, assignee nộp và leader duyệt.

Socket.IO, SQL LIKE search (Full-Text chưa cài), worker deadline trong process và private storage/Defender là chi tiết triển khai của phương án đã chốt; multi-instance/hosting/SSO chưa thực thi. [28 — Triển khai và kiểm chứng](28_enhancement_implementation_and_operations.md).

## ADR-019 — Word chức năng 19/11/2026 là baseline hiện hành

- **Trạng thái:** Accepted theo yêu cầu triển khai của chủ dự án 19/11/2026.
- **Nguồn:** [31](31_user_functional_requirements_source.md), triển khai/kiểm chứng tại [30](30_role_workflows_implementation.md).
- **Quyết định:** React/Node/SQL; bốn role + leader contextual. Duyệt nhóm sau bầu/trước Topic. Admin rubric; group score fixed-point theo cấu hình; điểm cá nhân nhập thủ công, đóng góp tham khảo. Giữ report/contribution/grade revisions và cohort cuối kỳ; SMTP outbox, WebRTC/MediaRecorder, Drive share thủ công.
- **Tương thích:** 001–004 không sửa; thêm 005–011, không reset Dev. Học phần legacy cần cấu hình trước chấm. Gallery giữ nhãn demo; ASP.NET/ReviewerAssignments không đại diện runtime mới.
- **Kiểm chứng:** local SQL/HTTP/Socket/browser; Gmail/TURN/Drive cần cấu hình và chứng cứ riêng.

## ADR-020 — Bộ lọc và biểu đồ dùng chung, nhóm quản lý tài khoản

Ngày 21/11/2026; accepted theo yêu cầu chủ dự án. Dùng FilterPanel/ChartPanel trong React UI kit, API Node.js lọc trước phân trang; giữ schema đến 012, bốn role hiện có. Nhân sự là nhóm tài khoản admin, Giảng viên & Chuyên gia hợp chung theo người. Không nhập stack/nghiệp vụ cửa hàng từ ZIP; biểu đồ không mở rộng quyền dữ liệu. [Chi tiết](32_ui_refinement_from_shopping_reference.md).

## ADR-021 — Danh mục học vụ theo bố cục quản lý sản phẩm

Ngày 21/11/2026; accepted theo yêu cầu chủ dự án. React tách danh sách/chi tiết/form; FilterPanel thêm điều kiện nâng cao và số lượng. Node lọc và tổng hợp trước paging, mutation có khóa transaction + version, giữ lịch sử khi xóa học phần và chặn xóa học kỳ đã dùng. GET không phân trang cho ô chọn vẫn tương thích. Không đổi schema, role hoặc điểm đã lưu. [33 — Quản lý học kỳ/học phần](33_academic_catalog_management.md).

## ADR-022 — Các phần giao diện dùng chung cho bốn vai trò

21/11/2026, triển khai theo yêu cầu chủ dự án. ModuleSections lưu mục trên URL, mount theo nhu cầu và giữ form sau khi mở; LocalCollection chỉ dùng với mảng đầy đủ trong scope API. Danh sách server paging tiếp tục lọc trên server, bao gồm thông báo. Không thay role, schema hoặc quyền dữ liệu. [34 — Giao diện tất cả vai trò](34_all_role_interface_consistency.md).

## ADR-023 — URL theo website/vai trò/màn hình và ngữ cảnh role

21/11/2026, triển khai theo yêu cầu chủ dự án. React Router Navigator chuyển đổi URL canonical /project-design/{vai-tro}/{man-chinh}/{man-con} với hợp đồng nội bộ /lam-viec. Mapping JS thuần ở shared/ được dùng bởi frontend và Node để link thông báo/email nhất quán. Mục màn nằm trong path, bộ lọc giữ query; alias cũ vẫn nhận. Một phiên đa role chọn một không gian, HTTP/Socket chỉ thu hẹp quyền đã cấp; auth/me giữ đầy đủ danh tính. Không thay schema, endpoint API hoặc cấp thêm quyền qua URL. [Chi tiết và kiểm chứng](36_role_based_web_routes.md).

## ADR-024 — Chính sách chung, mật khẩu tạm và khôi phục có xác minh

21/11/2026, theo yêu cầu chủ dự án và hai Word mẫu. React hiển thị policy/version chung trong shared; API ghi consent khi đăng ký. Token xác minh một lần/hết hạn; mật khẩu tạm ngẫu nhiên từng lần và phải đổi. Credential generation chống phiên cũ tiếp tục ghi; thu hồi Socket. Outbox payload khôi phục mã hóa, chỉ hash token ở bảng xác minh. Danh sách 28 tài khoản vẫn là mẫu, không tự gửi Internet tới email chỉ vì có hậu tố thật; dùng SMTP capture theo lựa chọn đã xác nhận. Thêm migration 013, giữ 001–012. [37](37_privacy_accounts_and_password_recovery.md).

## ADR-025 — Cấu hình Gmail quản trị và chẩn đoán gửi thư

21/11/2026, theo yêu cầu áp dụng ý tưởng gửi Gmail từ Shopping. React quản trị form/verify/test/history; Node/Nodemailer Gmail STARTTLS 587, settings SQL mã hóa và version, runtime worker giữ outbox. Không nhập nghiệp vụ cửa hàng, không đọc lại password trong UI, không nhận SMTP receipt là inbox; giữ allowlist mẫu. Thêm migration 014, giữ 001–013. [38](38_gmail_from_shopping_reference.md).

## ADR-026 — Chat học phần và trợ lý phân loại bình chọn cục bộ

**Accepted, 21/11/2026**, theo yêu cầu chủ dự án. Dùng nhóm Project Design hiện có, ReactJS/Node.js/SQL Server; thêm General để không suy mọi quyết định thành giao việc. Naive Bayes chạy cục bộ, từ/cặp từ từ 76 câu cố định, có điểm/ngưỡng từ chối và người duyệt. Không gọi dịch vụ AI hoặc gửi lịch sử chat ra ngoài; không đưa AI vào chấm điểm. Form hai cột theo ảnh, responsive, API kiểm scope/state độc lập AI; khóa bầu/giao việc atomic, replay an toàn và lịch sử chỉ đọc cuối kỳ. Chi tiết và kiểm chứng ở [39](39_group_chat_and_ai_polls.md).

## ADR-027 — Checklist cá nhân và tổng quan công việc

Accepted, 21/11/2026, theo ảnh chủ dự án. Checklist tách khỏi workflow/điểm nhiệm vụ, riêng từng assignee và có version/idempotency. Naive Bayes cục bộ gợi ý bộ bước mẫu theo loại công việc; người dùng xác nhận trước ghi. Menu ngang dùng chung danh mục quyền; dashboard tính/lọc từ SQL, không dùng dữ liệu mẫu gắn cứng. Xem [40](40_work_center_and_horizontal_menu.md).


## ADR-028 — Đối chiếu tiến độ trước hạn và điều hướng ngang

Chấp nhận ngày 23/11/2026 theo yêu cầu chủ dự án. Dùng baseline thời gian tuyến tính có giải thích thay vì tuyên bố mô hình dự báo đã huấn luyện khi chưa có lịch sử nhãn được kiểm chứng. Tách mốc kế hoạch, tiến độ tự báo và điểm học thuật; cảnh báo hỗ trợ rà soát, không điều khiển điểm hoặc command tự động. State/ACL kiểm cả API và job, receipt + outbox chung transaction. Header mở lối truy cập mới qua cùng mapping theo vai trò, tệp chỉ owner và hồ sơ nhóm dùng ACL cũ. Chi tiết tại [42](42_header_navigation_and_early_progress.md).


## ADR-029 — Hồ sơ nộp bài riêng, bản soạn và lịch sử bất biến

Chấp nhận 23/11/2026 theo ảnh tham khảo LMS. Tách trang nộp bài giảng viên (milestone/report của nhóm) và task của từng người; dùng draft owner-only có version để lưu trước khi nộp. Task submission có snapshot/file riêng; report_versions giữ quy tắc không sửa đè, sửa bằng revision mới theo phản hồi. UI chỉ loại bỏ bản soạn và chặn ghi tiến độ sau nộp, không mô phỏng chức năng rút bài đã nộp trái baseline. Schema 020, chi tiết và quyền tại [43](43_assignment_submission_workspaces.md).

## ADR-030 — Nhóm thống nhất và duyệt thành lập trước bầu cử

Accepted 26/11/2026 theo yêu cầu chủ dự án. Mở rộng project_groups/group_members bằng loại, cấu hình hoạt động/sĩ số, project_seat, approval_state và leader_state; giữ một model thay vì thêm hệ thống chat rời học phần. Dùng unique suất sinh viên Project, không unique mọi membership; Class/Council suy thành viên từ ghi danh và trưởng Project. Duyệt đủ điều kiện trước, trưởng hiện tại được giữ nếu không mở bầu; kết quả duy nhất hợp lệ mới chuyển quyền. Transaction và version giữ đồng thời; Socket kiểm lại người nhận để không rò rỉ sau đổi trưởng. Tách thành viên giảng viên khỏi suất/điểm sinh viên, không mở chat riêng qua quyền giảng viên học phần. Tám cờ hoạt động kiểm UI/API/service, chat Draft là ngoại lệ gom nhóm. Schema 021, migration cũ bất biến. [Hợp đồng và kiểm chứng](46_course_group_hierarchy.md).

## ADR-031 — Học phần độc lập với lớp mở theo học kỳ

Accepted 26/11/2026 theo xác nhận chủ dự án. academic_subjects lưu danh mục; courses cũ tiếp tục là identity lớp để giữ nguyên toàn bộ FK và lịch sử. Lớp bắt buộc subject_id và semester_id, quyền học thuật theo enrollment của lớp. Admin có danh mục học phần và lớp riêng; student/lecturer chọn học phần rồi chọn lớp/học kỳ. Không chuyển parent/học kỳ của lớp đã có hồ sơ; không xóa học phần đã dùng. Endpoint classes mới rõ nghĩa, courses giữ alias tương thích; expert chỉ có ngữ cảnh yêu cầu được giao. Schema 022 và [hợp đồng chi tiết](51_subjects_course_classes_and_semesters.md).

## ADR-032 — Backend ASP.NET Core thay Node.js

- **Trạng thái:** accepted, 12/2026; người quyết định: chủ dự án (đổi cấu trúc backend sang ASP.NET Core + Entity Framework Core, giữ nguyên frontend, xoá backend Node khi bản .NET đạt kiểm thử, AI dùng mô hình cục bộ Ollama, làm .NET trước AI).
- **Quyết định:** `backend-dotnet/` là backend duy nhất: .NET 10, ASP.NET Core Minimal API, EF Core 10 (SqlServer provider quản lý kết nối/transaction SERIALIZABLE), SQL viết tay giữ nguyên văn từ bản Node, Socket.IO v4 cài bằng C#. Migrations 001–024 chuyển sang `backend-dotnet/migrations`, nội dung không đổi.
- **Tương thích:** giữ URL, payload, mã lỗi, cookie `pd.sid`, CSRF, hash scrypt, Socket.IO và cổng 5080 để frontend không phải sửa. Các invariant quyền, điểm, nhóm, báo cáo và khảo sát ẩn danh giữ nguyên.
- **Kiểm chứng:** 17 tệp kiểm thử tích hợp cũ chạy hộp đen với tiến trình .NET; xUnit cho thuật toán. Chi tiết và kết quả tại [64](64_dotnet_backend_migration.md).
- **AI:** chức năng AI mới chạy qua Ollama cục bộ, chỉ gợi ý, cần người dùng xác nhận, theo phạm vi vai trò; không gửi dữ liệu ra dịch vụ ngoài. Naive Bayes/baseline cục bộ hiện có vẫn giữ.
- **Hệ quả:** cần .NET SDK 10 để build/chạy; Node.js chỉ còn cho frontend, MCP và client kiểm thử tích hợp.

