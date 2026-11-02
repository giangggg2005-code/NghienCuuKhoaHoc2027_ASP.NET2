# PROMPT GIAO CHO CODEX — XÂY DỰNG BỘ TÀI LIỆU DỰ ÁN PROJECT DESIGN UEF

Bạn hãy đóng vai **Senior Business Analyst, Software Architect, Technical Lead, Database Architect, QA Lead và Technical Writer**. Nhiệm vụ của bạn là **phân tích yêu cầu và tạo trực tiếp một bộ tài liệu Markdown đầy đủ, nhất quán, có thể dùng làm bản thiết kế để phát triển phần mềm**. **Chưa viết mã nguồn ứng dụng**.

## 1. Đọc nguồn trước khi làm

Trong workspace/repository, hãy tìm và đọc toàn bộ các tài liệu được cung cấp, đặc biệt:
- File master prompt có tên gần giống `Văn bản đã dán (1).txt` (hoặc bản sao đặt trong `references/master_prompt.txt`).
- Ảnh chụp mô tả đề tài Project Design UEF (hoặc bản sao `references/uef_project_design.png`).
- Các tài liệu hiện hữu trong repo nếu có (README, báo cáo, đặc tả, mô hình, code). Không tự động coi code hiện hữu là yêu cầu nghiệp vụ đúng nếu mâu thuẫn với ảnh đề bài.

Nếu file/ảnh không có trong workspace, **không được tuyên bố đã đọc chúng**. Khi đó sử dụng chính phần “Nguồn yêu cầu đã chép lại” bên dưới, ghi giới hạn nguồn trong `docs/00_project_overview.md`, tiếp tục tạo tài liệu trên cơ sở dữ liệu sẵn có; không dừng chỉ để yêu cầu tải lại file.

**Thứ tự ưu tiên khi mâu thuẫn:** (1) nội dung đề bài trong ảnh do người dùng cung cấp; (2) giải thích, thông tin bổ sung từ người dùng; (3) master prompt về cấu trúc/chất lượng tài liệu; (4) đề xuất kỹ thuật của bạn. Phải ghi rõ điểm mâu thuẫn và cách xử lý, không tự ý làm sai đề.

## 2. Nguồn yêu cầu đã chép lại từ ảnh

**Tên đề tài:** “Xây dựng hệ thống hỗ trợ quản lý và đánh giá quá trình thực hiện dự án trong học phần Project Design tại UEF”.

**Loại sản phẩm:** Hệ thống web quản lý quy trình thực hiện dự án học phần, hỗ trợ giảng viên và sinh viên, có giao diện phù hợp các vai trò. Đây **không phải đề tài AI bắt buộc**.

**Luồng nghiệp vụ được mô tả:**
Giảng viên giao đề tài → Sinh viên lập nhóm → Xây dựng kế hoạch → Phân chia công việc → Thực hiện → Báo cáo tiến độ → Khảo sát/thu thập ý kiến → Giảng viên phản hồi → Đánh giá thành viên → Đánh giá nhóm → Tổng hợp kết quả học phần.

**Yêu cầu chức năng thể hiện trong ảnh:**
1. Quản lý đề tài và nhóm.
2. Phân công nhiệm vụ.
3. Theo dõi tiến độ; báo cáo định kỳ.
4. Lưu minh chứng quá trình thực hiện.
5. Đánh giá mức độ đóng góp của từng thành viên.
6. Đánh giá theo rubric.
7. Tạo, quản lý khảo sát; thu thập phản hồi từ sinh viên, giảng viên chuyên môn và đối tượng khảo sát.
8. Dashboard tổng hợp kết quả.
9. Mỗi nhóm có **3–5 thành viên** theo thông tin hiển thị trong ảnh; cần định nghĩa cách xử lý khi nhóm chưa đủ/quá số lượng.

**Lưu ý:** Không được suy diễn rằng ảnh đã quy định chi tiết trọng số chấm điểm, cách tính điểm, hạn nộp, chu kỳ báo cáo, tiêu chuẩn rubric, số vai trò Admin, khả năng ẩn danh, trường dữ liệu, công nghệ hay quy tắc chuyển trạng thái. Các chi tiết này phải được đánh dấu **PROPOSED / NEEDS CONFIRMATION** và đề xuất cấu hình linh hoạt, không trình bày như quy định chính thức của UEF.

## 3. Định hướng công nghệ để tài liệu có tính thực thi

Ưu tiên phương án kiến trúc **modular monolith web app**, không dùng microservices cho MVP nếu chưa có lý do. Dùng các công nghệ sau như **phương án đề xuất, chưa phải yêu cầu bắt buộc**:
- Backend: **ASP.NET Core MVC / Web API trên .NET 10**.
- ORM: **Entity Framework Core**, database **Microsoft SQL Server**.
- Authentication/authorization: **ASP.NET Core Identity + role/policy-based access control**.
- Frontend: Razor Views + Bootstrap, JavaScript tối thiểu; chỉ đề xuất SPA nếu chứng minh giá trị.
- Upload minh chứng: lưu file trong khu vực được kiểm soát truy cập; DB lưu metadata.
- Báo cáo: truy vấn tổng hợp và xuất CSV/Excel/PDF nếu được xác nhận là cần thiết; không mặc định tất cả là bắt buộc.
- Diagram: Mermaid; tài liệu: Markdown.

Nêu lựa chọn thay thế (ví dụ ASP.NET MVC 5, Laravel hoặc Node.js) và lý do chọn/không chọn ngắn gọn. **Chỉ chốt phiên bản/thư viện khi đã kiểm chứng từ nguồn chính thức; nếu không duyệt web được, đánh dấu VERIFY, không bịa phiên bản phụ thuộc hay URL.**

Không đưa AI/LLM/ML/RAG vào MVP chỉ để làm theo master prompt. Nếu muốn có đề xuất AI, đặt riêng ở mục **Future Enhancements (optional)**, không tạo yêu cầu training, dataset và MLOps giả. Điểm/rubric phải có quy tắc tính **xác định, giải thích được và do người có thẩm quyền duyệt**.

## 4. Quy tắc biên soạn và mức độ chi tiết

- **DOCUMENTATION FIRST:** Chỉ sinh/sửa các file tài liệu, sơ đồ Mermaid và mẫu cấu hình được ghi rõ là bản thiết kế; **không scaffold, không tạo Controller/Model/Views, không migrations, không cài package, không khởi chạy server**.
- Viết **tiếng Việt rõ ràng**, giữ đúng thuật ngữ tiếng Anh ở các từ khóa kỹ thuật, viết đúng tên đề tài.
- Phân biệt tại chỗ bằng các nhãn **[SOURCE]**, **[PROPOSED]**, **[ASSUMPTION]**, **[NEEDS CONFIRMATION]**, **[NOT APPLICABLE]**. Không viết điều chưa xác minh thành sự thật.
- Chi tiết đến mức một kỹ sư hoặc AI coding assistant có thể xây dựng hệ thống theo từng module mà không phải thiết kế lại từ đầu.
- Gắn mã duy nhất cho các yêu cầu `BR-xx`, `FR-xxx`, `NFR-xx`, quy tắc `RULE-xx`, API `API-xxx`, test `TC-xxx`, quyết định `ADR-xxx`. Có bảng traceability từ yêu cầu → use case → entity/API → test → milestone.
- Mỗi yêu cầu quan trọng phải có **actor, điều kiện trước, luồng chính, luồng thay thế, lỗi/ngoại lệ, hậu điều kiện, tiêu chí nghiệm thu**.
- Trình bày nghiệp vụ, trạng thái, dữ liệu, quyền và xử lý lỗi **nhất quán xuyên suốt tất cả file**.
- Thiết kế cụ thể RBAC; người dùng chỉ được truy cập học phần/nhóm/đề tài/minh chứng/đánh giá thuộc phạm vi được phân quyền. Xem xét chống IDOR, CSRF, XSS, SQL injection, upload mã độc, lộ điểm, lộ phản hồi và thông tin sinh viên.
- Trường/ràng buộc quan trọng như giới hạn thành viên, người chốt điểm, trọng số rubric, ẩn danh khảo sát, quy tắc chỉnh sửa báo cáo sau khi nộp, hạn nộp, quyền hủy nhóm phải có **quyết định đề xuất + tình trạng cần xác nhận**.
- Kèm ví dụ dựa trên dự án: 1 học phần, 1 giảng viên, nhóm 4 sinh viên, đề tài được giao, 5 nhiệm vụ, 1 báo cáo, 2 minh chứng, 1 rubric, 1 khảo sát; dữ liệu **SAMPLE**, không phải dữ liệu UEF thực tế.
- Đừng để file nào chỉ có tiêu đề/placeholder; nếu chưa đủ bằng chứng, viết hướng tiếp cận, phương án đề xuất, rủi ro và câu hỏi chờ xác nhận.
- Lập checklist, test case, bảng quyết định, ví dụ JSON và sơ đồ Mermaid **hợp lệ**. Kiểm tra internal links và chính tả.
- Nếu repository đã có tài liệu, đọc và **giữ lại những nội dung hợp lệ**, tránh phá hủy/sửa code ngoài phạm vi. Có thể bổ sung/hoàn thiện các file theo danh mục bên dưới.

## 5. Phạm vi nghiệp vụ phải đặc tả

**Vai trò đề xuất:** Quản trị viên (Admin), giảng viên phụ trách học phần, sinh viên, giảng viên chuyên môn/người phản biện (nếu tham gia đánh giá), đối tượng khảo sát bên ngoài (chỉ tương tác với khảo sát được mời). Phân biệt vai trò **bắt buộc từ nguồn** với vai trò **đề xuất để vận hành**. Thiết kế ma trận quyền từng màn hình và từng thao tác, đặc biệt truy cập chéo nhóm.

**Phân hệ:**
A. Tài khoản, học phần/lớp học phần và phân quyền; quản lý danh sách tham gia học phần (đề xuất phần quản trị).
B. Danh sách đề tài, giao/đăng ký đề tài, duyệt đề tài, quy tắc mỗi nhóm–đề tài cần xác nhận.
C. Tạo nhóm, mời/chấp thuận thành viên, ràng buộc 3–5, vai trò trưởng nhóm, xử lý trùng nhóm.
D. Kế hoạch dự án, mốc tiến độ, nhiệm vụ, người phụ trách, hạn xử lý, trạng thái, % hoàn thành; ai được thay đổi trạng thái.
E. Báo cáo định kỳ, nhận xét/duyệt/yêu cầu sửa, lịch sử phiên bản và minh chứng đính kèm.
F. Kho minh chứng, metadata, giới hạn định dạng/dung lượng, kiểm tra quyền tải xuống.
G. Rubric tiêu chí, thang điểm, trọng số cấu hình, chấm nhóm/chấm cá nhân, tổng hợp và quy trình khóa/công bố điểm; **không tự bịa trọng số chính thức**.
H. Đánh giá đóng góp thành viên, tự đánh giá/đồng đẳng hoặc đánh giá của giảng viên là phương án cần xác nhận, chống tự chấm và chấm nhiều lần ngoài quy tắc.
I. Khảo sát: mẫu câu hỏi, loại câu hỏi, chiến dịch khảo sát, đối tượng được mời, xác thực một lượt phản hồi, ẩn danh/không ẩn danh theo cấu hình, tổng hợp nhưng không tiết lộ dữ liệu cá nhân trái quyền.
J. Dashboard theo vai trò: tiến độ từng nhóm, tỷ lệ hoàn thành, quá hạn, lượt nộp báo cáo, phản hồi khảo sát, điểm rubric/đóng góp khi được phép, bộ lọc theo học phần/đề tài/nhóm/thời gian.
K. Thông báo, nhật ký thao tác, xuất báo cáo và sao lưu là các tính năng **đề xuất**; phân loại rõ MVP hay giai đoạn sau.

Phải chỉ rõ luồng hoàn chỉnh giảng viên → sinh viên → giảng viên → tổng hợp kết quả, và mô tả trạng thái ví dụ `Draft / Submitted / Reviewed / RevisionRequested / Approved` cho báo cáo, đánh dấu là đề xuất nếu đề không quy định.

## 6. Tạo đầy đủ bộ file dưới đây, bằng cách ghi file thực tế vào workspace

Tạo `README.md` ở root và thư mục `docs/` với **đúng 18 file** theo mẫu gốc (00–17). Thích nghi các mục AI không áp dụng với hệ thống web, **không bỏ file**:

1. `docs/00_project_overview.md` — bối cảnh, mô tả đề tài, phạm vi, actor, mục tiêu, MVP/out of scope, giả định, thành công và phần đối chiếu nội dung ảnh.
2. `docs/01_requirements.md` — BRD + SRS, use cases, user stories, FR/NFR, rule 3–5 người, phân quyền, workflow, acceptance criteria, requirement–test traceability.
3. `docs/02_feasibility_study.md` — khả thi nghiệp vụ, nhân lực, kỹ thuật, dữ liệu, chi phí, rủi ro, MVP, điều kiện go/no-go; không bịa ngân sách/phần cứng.
4. `docs/03_research_and_references.md` — công nghệ, tài liệu chính thức, nghiên cứu giải pháp quản lý dự án/học tập, so sánh phương án, license và nguồn có thật; nêu ngày truy cập nếu thực sự tra cứu.
5. `docs/04_system_architecture.md` — modular monolith, component diagram, context diagram, data flow, sequence diagrams theo quy trình chính, các boundaries, lỗi, retry, logging, backup.
6. `docs/05_ai_model_design.md` — **NOT APPLICABLE cho MVP**, nêu lý do không cần ML; đặc tả engine tính điểm theo rubric/rule-based và ranh giới công bố kết quả; AI tùy chọn chỉ ở tương lai.
7. `docs/06_dataset_and_data_pipeline.md` — thay nội dung dataset training thành **database design & data lifecycle**: danh mục entity, ERD Mermaid, field/type/PK/FK/unique/index/check, nguồn dữ liệu, seed mẫu, import/export, validation, retention, migration. AI train/val/test = NOT APPLICABLE.
8. `docs/07_experiment_and_evaluation.md` — chuyển thành kế hoạch **product validation & performance evaluation**: baseline nghiệp vụ (thao tác thủ công), usability, latency, concurrency, accuracy của tính điểm theo ví dụ có thể tính tay, không ghi kết quả đo giả.
9. `docs/08_environment_and_setup.md` — hướng dẫn setup dự kiến cho Windows (PowerShell), .NET, IDE, SQL Server, EF Core, cấu hình secrets, connection string ví dụ không có mật khẩu thật, lệnh kiểm tra/kiểm thử dự kiến; Linux/macOS nếu có phương án thích hợp. Phân biệt lệnh đã chạy và chưa chạy.
10. `docs/09_codebase_structure.md` — cây solution và cấu trúc dự kiến `Web/`, `Application/`, `Domain/`, `Infrastructure/`, `Tests/` hoặc kiến trúc đơn giản hợp quy mô, nhiệm vụ mỗi tầng, phụ thuộc và naming conventions.
11. `docs/10_implementation_roadmap.md` — milestone từ chốt yêu cầu → database/auth → nhóm & đề tài → nhiệm vụ/báo cáo → rubric/khảo sát → dashboard → testing/deployment; DoD, phụ thuộc, test và ước lượng tương đối.
12. `docs/11_testing_strategy.md` — unit/integration/E2E/security/performance/UAT, boundary 3–5, RBAC/IDOR, rubric rounding, duplicate survey, file upload, state transitions, concurrency, test data, test case chi tiết.
13. `docs/12_deployment_and_mlops.md` — **deployment & operations** cho web app; CI/CD, staging/production, migration, backup/restore, rollback, monitoring, audit, secrets; **MLOps = NOT APPLICABLE**.
14. `docs/13_api_and_interface_contracts.md` — màn hình theo vai trò, navigation, field validation, error/empty/loading/success; API contracts đề xuất cho các phân hệ hoặc MVC action contracts nếu chọn MVC thuần; request/response JSON ví dụ và status/error codes.
15. `docs/14_security_privacy_and_responsible_ai.md` — RBAC, ownership, dữ liệu sinh viên, phân quyền điểm và khảo sát, CSRF/XSS/IDOR, bảo vệ file, audit, chống lộ thông tin; **Responsible AI = NOT APPLICABLE** trong MVP.
16. `docs/15_troubleshooting_and_operations.md` — lỗi dự kiến trong login, migration, SQL Server, upload, survey, dashboard, đánh giá rubric, deploy; nguyên nhân/kiểm tra/khắc phục/xác minh; không nhận là lỗi đã xảy ra.
17. `docs/16_architecture_decision_records.md` — các ADR: công nghệ, modular monolith, Identity/RBAC, storage minh chứng, khảo sát ẩn danh, rubric config, xử lý nhóm, API vs MVC; trạng thái proposed/accepted/pending.
18. `docs/17_project_readiness_checklist.md` — checklist theo giai đoạn với trạng thái `NOT STARTED / IN PROGRESS / BLOCKED / DONE / NOT APPLICABLE`; không đánh dấu DONE nếu không có chứng cứ.

Tạo thêm **tài liệu phụ trợ nếu thực sự có giá trị**, ví dụ `docs/18_ui_screen_inventory.md`, `docs/19_glossary.md`, `docs/20_open_questions.md` hay `docs/21_cross_document_review.md`, nhưng không thay thế 18 file bắt buộc. `README.md` phải có link tương đối tới tất cả tài liệu chính.

## 7. Phải tạo các sơ đồ/bảng thực tế sau

- Use Case tổng quan và Use Case theo actor (Mermaid flowchart nếu use-case UML không hỗ trợ trực tiếp).
- ERD Mermaid với quan hệ và khóa chủ chốt. Các bảng đề xuất cần cân nhắc: Users/Identity, CourseOfferings, Enrollments, Topics, ProjectGroups, GroupMembers, ProjectPlans, Milestones, Tasks, TaskAssignments, ProgressReports, Evidences, Feedback, Rubrics, RubricCriteria, Evaluations, CriterionScores, ContributionReviews, Surveys, SurveyQuestions, SurveyInvitations, SurveyResponses, SurveyAnswers, Notifications, AuditLogs. **Chỉ giữ bảng có nghiệp vụ rõ ràng; không nhồi bảng vô nghĩa.**
- State diagrams cho Task, ProgressReport, Survey và Evaluation (nếu cần).
- Sequence: tạo nhóm và nhận đề tài; nộp báo cáo và phản hồi; tạo khảo sát và gửi phản hồi; chấm rubric và công bố.
- Ma trận CRUD/RBAC theo role và ownership.
- Danh sách UI cho Admin, giảng viên, sinh viên, người làm khảo sát.
- Bộ tiêu chí nghiệm thu: mỗi chức năng một số test case thực tế, có dữ liệu đầu vào, kết quả mong đợi, điều kiện pass/fail.
- Bảng **Requirement → Entity → UI → API/Action → Test case → Milestone**.
- Danh sách câu hỏi cần người dùng/giảng viên xác nhận, xếp theo mức độ ảnh hưởng, kèm phương án mặc định an toàn.

## 8. Kiểm tra chất lượng trước khi kết thúc

Sau khi ghi file:
1. In cây thư mục, xác minh đủ `README.md` và 18 file docs bắt buộc, không file rỗng.
2. Kiểm tra Markdown links tương đối dẫn tới file tồn tại; Mermaid được viết đúng cú pháp ở mức có thể kiểm tra.
3. Kiểm tra các thuật ngữ, ID requirement, entity, role, permission, trạng thái, API và test cases có nhất quán không.
4. Lập bảng rà soát chéo các file, vấn đề phát hiện, mức độ nghiêm trọng và hướng xử lý; sửa ngay các lỗi có thể sửa.
5. Không ghi đã chạy hệ thống, unit tests, deployment hay benchmark khi chưa làm; ghi rõ chỉ là **kế hoạch/documentation**.
6. Không vô tình tạo mật khẩu, tài khoản admin, token thật hay thông tin sinh viên thật.
7. Không đánh đồng tính năng đề xuất với yêu cầu nguồn; hiển thị khoảng trống quyết định trong bảng `NEEDS CONFIRMATION`.

## 9. Cách làm việc và đầu ra Codex

**Hãy thực sự tạo/chỉnh sửa file trong workspace**, không chỉ xuất câu trả lời chat hoặc dàn ý. Làm theo thứ tự: kiểm tra workspace → đọc nguồn → trích yêu cầu → dựng ma trận yêu cầu → kiến trúc và database → tất cả tài liệu → kiểm tra chéo → báo cáo.

Nếu thiếu thông tin, tự đưa ra giả định hợp lý kèm nhãn và tiếp tục. Chỉ hỏi nếu có quyết định mà thiếu nó sẽ khiến tài liệu không thể lập; tối đa 5 câu. Không chờ xác nhận từng file. Nếu quyền ghi file bị chặn, báo chính xác giới hạn và xuất nội dung theo từng file thay vì tuyên bố đã tạo.

**Trong phản hồi kết thúc**, tóm tắt:
- File thực tế đã tạo/cập nhật và vị trí.
- Kiến trúc và công nghệ đề xuất.
- Danh sách phân hệ MVP và giai đoạn sau.
- Các giả định/rủi ro/chỗ cần xác nhận quan trọng nhất.
- Các phép kiểm tra tài liệu đã thực hiện và kết quả thực tế.
- Thứ tự triển khai code sau khi tài liệu được duyệt.

**BẮT ĐẦU NGAY: Hãy đọc các tài liệu nguồn có sẵn, sau đó tạo bộ hồ sơ hoàn chỉnh theo yêu cầu trên. TUYỆT ĐỐI CHƯA VIẾT CODE ỨNG DỤNG.**
