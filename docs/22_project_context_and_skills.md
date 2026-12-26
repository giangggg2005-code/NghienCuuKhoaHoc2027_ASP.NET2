# 22 — Bối cảnh dự án và cách chọn skill

**Backend ASP.NET Core 25/12/2026:** backend duy nhất là `backend-dotnet/` (.NET 10, EF Core 10, SQL Server) theo ADR-032; frontend ReactJS giữ nguyên; AI mới chạy cục bộ qua Ollama. Skill `aspnet-core` là skill backend mặc định từ mốc này; các câu "dự án dùng Node.js" bên dưới là lịch sử. [Chi tiết](64_dotnet_backend_migration.md).

**Hai cổng đăng nhập 27/11/2026:** Cổng mặc định dành cho sinh viên/giảng viên/chuyên gia; cổng quản trị chỉ nhận admin. Truy cập URL workspace khi chưa có phiên sẽ chuyển đúng cổng theo vai trò và giữ `returnTo` cùng phạm vi. [Hợp đồng, bảo mật và kiểm chứng](58_separate_login_portals.md).

**Nhóm không phân loại 27/11/2026:** Chỉ một mô hình nhóm; tên/mô tả thể hiện mục đích, mọi nhóm có cùng chức năng và luồng mời thành viên, một người có thể tham gia nhiều nhóm. Cột loại cũ chỉ để tương thích và không điều khiển nghiệp vụ. [Quy tắc, API và kiểm chứng](57_untyped_group_model.md).

**Yêu cầu góp ý 27/11/2026:** Danh sách dạng hồ sơ, trang chi tiết hai cột, phản hồi chính thức và biểu mẫu theo từng khối; API trả đủ tên/phạm vi, dữ liệu khởi tạo dùng tình huống Project Design cụ thể. [Bố cục, quyền và kiểm chứng](56_expert_feedback_request_interface.md).

**Phóng to lịch nhiệm vụ 27/11/2026:** Lịch tuần có chế độ toàn cửa sổ, bảy ngày chia đều trên desktop, thẻ nhiệm vụ mật độ cao và khôi phục bằng Escape. [Hành vi và kiểm chứng](55_expanded_task_calendar.md).

**Tạo nhóm 27/11/2026:** Sinh viên và giảng viên có màn hình con riêng để tạo nhóm; mở trực tiếp từ danh sách nhóm hoặc lớp học phần, giữ luồng trưởng nhóm tạm thời và giảng viên xét duyệt. [Luồng và giao diện](54_group_creation_workspace.md).

**Học kỳ và ghi danh 27/11/2026:** Kỳ chính 1/2, kỳ nhỏ A/B và kỳ hè; một suất sinh viên theo học phần–kỳ, điều kiện tiên quyết dựa trên điểm cá nhân đã công bố, schema 023. [Quy tắc, ngoại lệ và kiểm chứng](53_term_prerequisites_and_enrollment_rules.md).

**Mật độ chat 27/11/2026:** Gom tin liên tiếp, menu thao tác nổi, header/toolbar/ô soạn gọn để hiển thị nhiều hội thoại hơn; giữ accessibility và mobile. [Chi tiết](48_wide_group_messenger_layout.md).

**Khung thống kê 26/11/2026:** Tổng quan bốn role dùng cột đều, thẻ cùng hàng cao bằng nhau và khoảng cách gọn; quy tắc chỉ trong workspace-overview. [Bố cục và kiểm chứng](45_overview_statistics_and_dynamic_charts.md).

**Phóng to chat 26/11/2026:** Nút phóng to/thu nhỏ dành cửa sổ web cho cuộc trò chuyện, Escape và trở lại bố cục cũ, giữ nội dung soạn. [Bố cục và kiểm chứng](48_wide_group_messenger_layout.md).

> **Rà soát 26/11/2026:** Đối chiếu 76 mục chức năng Word và yêu cầu bổ sung; khôi phục bàn giao trưởng tạm thời trước khi rời, xử lý lời mời trùng và đồng bộ yêu cầu tham gia. [Ma trận, kiểm thử và các điều kiện chưa nghiệm thu thực tế](52_requirements_and_group_workflow_audit.md). Không suy đạt 100% từ số ca kiểm thử.

> **Phân cấp mới 26/11/2026:** Học phần là danh mục độc lập; mỗi lớp học phần thuộc một học phần và một học kỳ. Ghi danh/nhóm/nhiệm vụ/điểm theo lớp; các ID courses cũ được giữ làm ID lớp. [Mô hình, quyền, schema 022 và API/UI hiện hành](51_subjects_course_classes_and_semesters.md) thay cách gộp học phần và lớp ở nội dung lịch sử phía dưới.

**Làm rõ phân cấp 26/11/2026:** Học phần có nhóm lớp, ban cán sự, nhóm đề tài; hoạt động thuộc nhóm. Nhóm thống nhất đã triển khai theo lớp học phần; hoạt động tùy cấu hình. [Nguồn và khoảng cách](46_course_group_hierarchy.md).

**Tổng quan 26/11/2026:** Báo cáo ngày, kỳ trước, biểu đồ tương tác, cập nhật và CSV theo quyền bốn vai trò. [Chi tiết](45_overview_statistics_and_dynamic_charts.md).

**Thông báo 26/11/2026:** Chuông xem nhanh, trang danh sách/nội dung, đọc tất cả theo mốc tải và bộ lọc; áp dụng cả bốn vai trò. [Chi tiết](44_notification_inbox_and_preview.md).

**Trang nộp bài 23/11/2026:** Tách bài giảng viên giao và kết quả công việc nhóm, bản soạn lưu SQL, tệp và lịch sử/phản hồi; schema 020. [Chi tiết](43_assignment_submission_workspaces.md).

**Menu ngang và cảnh báo sớm 23/11/2026:** Lối tắt theo vai trò, hồ sơ/tệp cá nhân và đối chiếu tiến độ trước hạn; schema 019. [Chi tiết](42_header_navigation_and_early_progress.md).

**Giao diện vận hành 23/11/2026:** Câu chữ tự nhiên, bỏ nhãn xem thử khỏi luồng làm việc; giữ dữ liệu, quyền và trạng thái thực. [Chi tiết](41_operational_interface_copy.md).

**Tổng quan và checklist AI 21/11/2026:** Menu ngang theo vai trò, trung tâm công việc và checklist riêng cho người được giao; schema 018. [Luồng và hợp đồng](40_work_center_and_horizontal_menu.md).

**Chat và AI bình chọn 21/11/2026:** Giao diện theo ảnh mẫu, hội thoại/bảng tin, bốn loại bình chọn và trợ lý phân loại cục bộ; schema đến 017. [Luồng, quyền, API và kiểm chứng](39_group_chat_and_ai_polls.md).

**Gmail theo dự án mẫu 21/11/2026:** Đã có form cấu hình, verify/gửi thử, HTML, lịch sử và chính sách email mẫu được phép; schema đến 014. Hiện kiểm chứng bằng SMTP cục bộ. [Hướng dẫn hiện hành](38_gmail_from_shopping_reference.md).

**Cập nhật bảo mật/tài khoản 21/11/2026:** Chính sách theo đề tài, 28 tài khoản mẫu theo Word, khôi phục mật khẩu tạm ngẫu nhiên và SMTP thử nghiệm; schema đến 013. [Nguồn, luồng, API và kiểm chứng](37_privacy_accounts_and_password_recovery.md).

**Đường dẫn hiện hành 21/11/2026:** Website dùng /project-design/{vai-tro}/{man-chinh}/{man-con}; bốn vai trò có không gian riêng. /lam-viec là hợp đồng nội bộ/alias cũ. [Bản đồ URL, tương thích và kiểm chứng](36_role_based_web_routes.md).

> **Cập nhật 21/11/2026 — giữ ReactJS/Node.js:** Đã rà và điều chỉnh hộp yêu cầu theo role, kế hoạch chỉ đọc, quyền đề tài, enrollment đã thu hồi và bộ lọc dư. [35 — Rà soát mức phù hợp](35_project_fit_review.md).

> **Cập nhật 21/11/2026 — tất cả vai trò:** Đồng bộ giao diện student/lecturer/expert/admin, các mục học vụ/nhiệm vụ/yêu cầu, bộ lọc và thông báo. [34 — Giao diện tất cả vai trò](34_all_role_interface_consistency.md).

> **Cập nhật 21/11/2026 — danh mục học vụ:** Danh sách/form/chi tiết học kỳ và học phần, bộ lọc cơ bản/nâng cao, phân trang, ràng buộc thời gian/version/xóa và kiểm chứng tại [33 — Quản lý học kỳ/học phần](33_academic_catalog_management.md). Giữ bốn role, schema đến 012 và quyền học thuật hiện hành.

> **Hiện hành 19/11/2026:** Đọc docs/30–31 làm baseline. Giữ React/Node, SQL Dev/Test, local auth, anonymous aggregate-only, nhóm Project Design. MCP đã đồng bộ quy tắc Word; Playwright kiểm UI/media thật. Trạng thái 05–14/11 dưới đây là lịch sử. Xem [30 — Triển khai theo Word](30_role_workflows_implementation.md) và [31 — Nguồn yêu cầu](31_user_functional_requirements_source.md). Baseline có ngày cũ phía dưới giữ để truy vết lịch sử.

> **Cập nhật 14/11/2026:** Nguồn trạng thái mới nhất là docs/28. Các quyết định SQL Server dev/test, local auth, admin cấp expert, anonymous aggregate-only và nhóm Project Design đã được chủ dự án xác nhận. Giữ skill Playwright/MCP cho UI thật, kiểm DB/ACL cho backend. [Bản triển khai, API và kiểm chứng](28_enhancement_implementation_and_operations.md).

**Yêu cầu nâng cấp 14/11/2026:** đã lưu form tại [25](25_enhancement_request.md); hiện trạng và kế hoạch tại [26](26_enhancement_audit_and_implementation_plan.md). Các quyết định đã được xác nhận và các phân hệ đã triển khai/kiểm chứng local; xem docs/28.

Lần đọc lại: **05/11/2026**, Asia/Saigon. Đây là bản nhớ trong repository cho các yêu cầu tiếp theo; không phải phê duyệt nghiệp vụ, kết quả chạy phần mềm hoặc cam kết mọi cuộc trò chuyện đều đã nạp file này.

[AGENTS.md](../AGENTS.md) là hướng dẫn ngắn tại Git root. Khi tiếp tục, dùng bản nhớ này để định hướng rồi kiểm tra code/tài liệu thực tế; yêu cầu mới và dữ liệu mới có thể thay đổi baseline dưới đây.

**Phạm vi GitHub theo yêu cầu mới nhất:** đồng bộ toàn bộ nội dung thư mục dự án trong ảnh, gồm cả .agents/ và skills/; metadata .git giữ cục bộ. Danh mục 39 skill dưới đây là kết quả kiểm kê lúc đọc lại. Sự hiện diện của các snapshot trong bản clone không bảo đảm runtime, công cụ hoặc dịch vụ của từng skill đã sẵn sàng. Khi yêu cầu mới thay đổi phạm vi rõ ràng, thực hiện theo yêu cầu đó thay vì tự áp lại quy tắc của lượt trước.


## Cập nhật triển khai UI — 06/11/2026

**Yêu cầu mới nhất: ReactJS cho frontend và Node.js cho backend.** Frontend React/Vite/TypeScript ở frontend/; backend JavaScript ES Modules/Express ở backend/; MCP phát triển ở tools/uef-pd-ui-mcp/. Nền ASP.NET đã được thay. Ghi nhớ lựa chọn này cho các yêu cầu tiếp theo; không dùng đề xuất .NET cũ để đổi ngược stack. Xem [24 — Setup](24_frontend_backend_setup.md) và ADR-014.

Khi sửa UI, ưu tiên MCP uef-pd-ui: lấy guidelines, màn mẫu gần nhất, business rules và component; chạy review_code trước bàn giao. Giữ mock/http adapter và nhãn demo; không suy quyền thật từ persona demo. Backend đã có nền health/system status; SQL Server, Identity/SSO và endpoint nghiệp vụ/production vẫn chưa được triển khai. Không tự đổi UI này thành Razor chỉ dựa trên đề xuất lịch sử.

Dependencies, dist, MCP mirror và ảnh/log QA là sản phẩm sinh cục bộ được Git bỏ qua. Source UI, lockfile, script, config project và các bộ skills đã versioned vẫn được giữ. Xem [23 — Thiết lập và kiểm tra UI](23_ui_setup_and_validation.md).


## 1. Những gì đã đọc và xác minh

Đã đọc lại README, prompt nguồn, toàn bộ **18 tài liệu 00–17** và hai tài liệu bổ trợ **20/21**. Đã kiểm kê metadata của **39 skill trực tiếp** trong .agents/skills, đọc kỹ các workflow liên quan đến ASP.NET, UI/browser, PDF, GitHub, bảo mật và hosting. Các bản skills lồng và script công cụ không được xem như mã ứng dụng hoặc kết quả đã chạy.

- Đề tài: **“Xây dựng hệ thống hỗ trợ quản lý và đánh giá quá trình thực hiện dự án trong học phần Project Design tại UEF”**.
- Tại đầu đợt đọc lại, nhánh main ở commit e0aa47c; origin là repository NghienCuuKhoaHoc2027 của giangggg2005-code trên GitHub. Đây là mốc lịch sử trước cập nhật bản nhớ, không phải giá trị HEAD cố định cho tương lai.
- Repository đã chuyển vị trí; không còn ở đường dẫn cũ trong lịch sử chat. Dùng Git root và đường dẫn tương đối để tiếp tục.
- Chưa có .sln/.slnx, .csproj, C#/Razor ứng dụng, package.json hoặc global.json của ứng dụng ngoài các cây skills.
- Chưa tạo DB/migration, chạy ứng dụng/server, kiểm thử phần mềm, benchmark, restore hoặc deploy. **56 TC là thiết kế**.
- Nguồn nghiệp vụ là bản chép trong [prompt](Codex_Prompt_Tai_Lieu_Project_Design_UEF.md); thiếu ảnh/master riêng. Q-01–Q-15 ở [20](20_open_questions.md) vẫn cần xác nhận.
- Các nghiên cứu công nghệ ở [03](03_research_and_references.md) có ngày tra cứu 02/11/2026. Không gọi chúng là kiểm chứng phiên bản hoặc hạ tầng thực tế của hôm nay.

Nguồn thứ tự đọc: [README](../README.md) → [00](00_project_overview.md), [01](01_requirements.md), [20](20_open_questions.md); kỹ thuật → [04](04_system_architecture.md), [05](05_ai_model_design.md), [06](06_dataset_and_data_pipeline.md), [13](13_api_and_interface_contracts.md), [14](14_security_privacy_and_responsible_ai.md), [16](16_architecture_decision_records.md).

## 2. Baseline cần nhớ

**Stack hiện hành: ReactJS + Node.js/Express**, modular monolith backend. .NET/EF/Identity/Razor trong baseline 05/11 chỉ là lịch sử. Database, driver/ORM và auth/session chưa triển khai; không tự chọn MongoDB/JWT hoặc đổi schema nghiệp vụ chỉ vì backend dùng Node.

MVP bao phủ FR-001–018: tài khoản/học phần, đề tài/nhóm, kế hoạch/nhiệm vụ, báo cáo/phản hồi, minh chứng, rubric/đóng góp, khảo sát, dashboard và khả năng audit/phục hồi đề xuất. FR-019 export và FR-020 notifications thuộc giai đoạn sau. Baseline cũ không có AI. Yêu cầu mới 21/11/2026 bổ sung mô hình phân loại bình chọn cục bộ theo docs/39; RAG/LLM/MLOps và AI chấm điểm không áp dụng.

Lộ trình ở [10](10_implementation_roadmap.md): M0 xác nhận → M1 database/auth → M2 nhóm/đề tài → M3 kế hoạch/task/report/file → M4 rubric/contribution/survey → M5 dashboard/audit → M6 security/performance/UAT → M7 deployment/restore.

Yêu cầu documentation trong prompt là phạm vi công việc ban đầu. Nếu người dùng yêu cầu viết code rõ ràng, đó là phạm vi mới cần thực hiện; không bắt họ xác nhận lại từng file. Nếu chỉ hỏi/đọc/tạo tài liệu, không tự triển khai app hoặc tích hợp ngoài phạm vi.

## 3. Các bất biến nghiệp vụ và bảo mật

Các cơ chế dưới đây là thiết kế đề xuất, trừ giới hạn nhóm 3–5 được chép từ nguồn; xem nhãn và quyết định chi tiết trong từng tài liệu.

| Phần | Quy tắc phải đối chiếu khi thay đổi |
|---|---|
| Nhóm | Draft1–5; Instructor duyệt Active3–5; một membership hiện hành/học phần/SV kể cả Draft; accept invitation/capacity và gán topic phải atomic |
| Quyền | Role + enrollment + offering/group + ownership/ReviewerAssignments + trạng thái; Admin không mặc nhiên xem dữ liệu học thuật; Reviewer chỉ read/Comment nhóm được giao, mặc định không xem rubric/grade/contribution/dashboard |
| Task | Leader sửa details/assignment; assignee cập nhật own progress. Todo0, InProgress/Blocked0..99, Done100; Blocked về InProgress trướcDone; reopenDone/cancel cần leader/Instructor và lý do |
| Report | ProgressReports.Status ở aggregate; ReportVersions nội dung/SubmittedAt bất biến sau nộp. RevisionRequested tạo version mới, không mở khóa bản cũ |
| File | Kho private ngoài wwwroot/deploy tree; PDF/PNG/JPEG; Quarantined→Clean/Rejected; chỉ Clean được tải/gắn report; đề xuất20MiB/file,100MiB/nhóm cần xác nhận |
| Rubric/điểm | Active/version/snapshot bất biến; chỉ Instructor finalize/publish. Published cũ còn hiển thị đến khi revision mới thay thế atomic |
| Công thức | Decimal; raw chuẩn hóa9 số AwayFromZero; display2 từ raw. Không round từng thành phần về2 số. G/I/C riêng, F tắt đến khi công thức được duyệt |
| Khảo sát | Leader tạoDraft, InstructorOpen/issueinvite; Identified/Anonymous; Authorization SurveyToken; token hash một lượt, consume+response atomic |
| Anonymous | Response không FK user/invitation; IdempotencyRecords.ResourceId=NULL, metadata/receipt khôngresponseId/rawanswers; HMAC request digest. Không hứa ẩn danh tuyệt đối trước timing/DBA/nội dung tự tiết lộ |
| Tổng hợp | Student/leader aggregate dưới ngưỡng đề xuất5 bị che; Instructor chỉ quyền count trong scope; raw-response policy cần duyệt |
| Concurrency/audit | UTC server, UI Asia/Ho_Chi_Minh; rowversion/ETag; audit nhạy cảm cùng transaction và redacted. Replay idempotency kiểm quyền hiện hành; token expired/revoked410 kể cả retry |
| Lỗi API | 401 chưa xác thực;403 sai role/CSRF adapter;404 ngoài scope;409 conflict/state;422 validation;428 thiếuIf-Match;503 storage/scanner unavailable |

API-002 đã bao gồm ReviewerAssignments; API-008 có ReportPeriods. Rubric Active công khai tiêu chí cho Student cùng học phần, còn Reviewer mặc định deny. Các chi tiết này đã được rà chéo trước đó, không quay lại phiên bản thiết kế cũ chỉ dựa vào lịch sử chat.

SAMPLE để tính tay: rubric40/35/25%, max10, score8/7/9 → **7.90**; năm task100/100/50/0/Cancelled → **62.50%** tiến độ. Không task hợp lệ → null. F0.7G+0.3C chỉ là ví dụ. Mục tiêu50nhóm/250SV/30phiên, p95 thao tác2s/dashboard3s là **đề xuất chưa đo**, không phải kết quả.

## 4. Cách chọn và tìm skill

1. Xác định đầu ra của yêu cầu: tài liệu, code, browser test, PDF, thiết kế, GitHub hay deploy.
2. Ưu tiên skill cụ thể phù hợp. Đọc SKILL.md thật trước khi làm, rồi reference cần thiết; không chạy script chỉ vì file tồn tại.
3. Ưu tiên bản .agents/skills của chính Git root; không nạp trùng bản trong thư mục cha hoặc skills/skills/.curated. Các bản công cụ này được đưa vào lần đồng bộ đầy đủ theo yêu cầu mới nhất; không tự thay đổi phạm vi đó khi chưa có yêu cầu mới.
4. Kiểm tra catalog/runtime của phiên. Có file không đồng nghĩa tool, browser, CLI, auth hoặc dịch vụ ngoài đã sẵn sàng. Nếu chưa được liệt kê, kiểm tra hướng dẫn cục bộ và trạng thái nhận diện, không tuyên bố đã kích hoạt.
5. Người dùng nêu tên skill thì đọc và đưa vào cách làm phù hợp. Nếu thiếu file cần thiết, tìm bản tương ứng trước khi báo thiếu.
6. Lưu bằng chứng thực thi riêng: đã đọc, đã áp dụng vào thiết kế, đã chạy script và đã test thành công là các trạng thái khác nhau.

Codex dùng AGENTS.md làm hướng dẫn dự án lâu dài; local skills thường được tìm trong .agents/skills và chỉ được nạp đầy đủ khi được chọn. Khi đổi thư mục dự án, cần mở đúng Git root cho phiên tiếp theo. Căn cứ: [OpenAI Docs — AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md), [OpenAI Docs — skills](https://learn.chatgpt.com/docs/build-skills).

### Skill ưu tiên cho Project Design

| Skill và nguồn cục bộ | Áp dụng khi | Ranh giới |
|---|---|---|
| aspnet-core | Mọi việc ở backend-dotnet/ (ADR-032) | Skill backend mặc định; giữ hợp đồng API/Socket.IO mà frontend đang dùng |
| playwright | Có web app và cần tự động thao tác browser, kiểm tra luồng/UI | Kiểm tra CLI/runtime thực tế. Không nhận E2E đã chạy khi chỉ có Markdown |
| playwright-interactive | Debug browser/Electron nhiều lượt cần giữ phiên | Cần js_repl và điều kiện quyền/sandbox của skill. Không tự tắt sandbox hoặc sửa cấu hình để ép dùng; chọn phương án được phép nếu thiếu điều kiện |
| pdf | Đọc/xuất/review PDF, báo cáo có yêu cầu bố cục | Render và xem ảnh các trang liên quan; không chỉ xác nhận file tồn tại |
| screenshot | Người dùng yêu cầu ảnh desktop/window/region hoặc cần fallback phù hợp | Chỉ chụp đúng phạm vi; ưu tiên khả năng chụp của công cụ chuyên dụng khi có |
| openai-docs | Codex/skills/config hoặc OpenAI API/product | Dùng bản hướng dẫn hiện hành được cấp trong phiên và nguồn OpenAI chính thức. Không đưa OpenAI/AI vào MVP chỉ để áp skill |

### Thiết kế Figma — chỉ khi yêu cầu có liên quan

| Skill | Tác vụ |
|---|---|
| figma | Đọc URL/node, design context/screenshot/assets và triển khai về stack dự án |
| figma-use | Đọc trước mỗi use_figma khi cần API chương trình trong file; không gọi công cụ trước bước này |
| figma-implement-design | Chuyển thiết kế Figma thành code có độ khớp; không tự chuyển Razor sang React |
| figma-generate-design | Tạo/cập nhật screen hoặc page trong Figma; dùng cùng figma-use |
| figma-generate-library | Tạo/cập nhật tokens, variables và component library; cùng figma-use |
| figma-create-design-system-rules | Người dùng muốn quy tắc design system theo codebase |
| figma-code-connect-components | Liên kết component Figma với component code qua Code Connect |
| figma-create-new-file | Tạo file Figma/FigJam mới theo yêu cầu |

### GitHub và bảo mật

| Skill | Áp dụng khi | Lưu ý |
|---|---|---|
| gh-address-comments | Xử lý review comments của PR được giao | Kiểm tra gh auth và phạm vi comment đã được chọn/ủy quyền |
| gh-fix-ci | Debug/sửa PR checks của GitHub Actions | Skill yêu cầu lập kế hoạch và chỉ implement sau explicit approval; kiểm tra ủy quyền hiện có trước khi hỏi lại. Provider khác chỉ báo URL theo skill |
| yeet | Được yêu cầu cả stage+commit+push+mở PR trong một luồng | Yêu cầu commit/push riêng dùng Git; không tự mở PR |
| security-best-practices | Yêu cầu bảo mật rõ ràng cho Python, JS/TS hoặc Go | Không dùng như authority cho backend C#. Với C# dùng aspnet-core/Microsoft/OWASP; phần JS riêng có thể phù hợp |
| security-threat-model | Yêu cầu threat model, abuse paths hoặc AppSec modeling | Dựa bằng chứng, nêu giả định; tách thiết kế khỏi kiểm soát đã triển khai, theo các bước xác nhận của skill |
| security-ownership-map | Yêu cầu ownership/bus factor bảo mật từ Git history | Không dùng cho review code chung; loại skills/vendor khỏi scope mã ứng dụng khi phân tích |

### Hosting — dùng nhà cung cấp người dùng yêu cầu

| Skill | Phạm vi |
|---|---|
| cloudflare-deploy | Cloudflare Workers/Pages/Containers phù hợp đầu ra; kiểm runtime Node.js và database được chọn trước |
| netlify-deploy | Netlify; xác định đúng artifact, phân biệt frontend static và backend Node |
| render-deploy | Render/Blueprint/Docker; giữ yêu cầu SQL Server/private storage, không tự đổi DB theo ví dụ |
| vercel-deploy | Vercel preview/deploy theo yêu cầu; kiểm runtime Node.js, không tự publish production ngoài phạm vi |

Kế hoạch triển khai trong [12](12_deployment_and_mlops.md) cần được cập nhật cho Node.js/reverse proxy trước deploy; chưa có deployment production. Không chọn hosting hoặc viết dữ liệu sang dịch vụ ngoài chỉ vì đã có skill tương ứng.

### Các skill còn lại — không mặc định thuộc MVP

| Skill | Chỉ dùng cho yêu cầu tương ứng |
|---|---|
| cli-creator | Tạo CLI composable cho API/script/admin tool |
| define-goal | Định nghĩa/chỉnh goal và tiêu chí đo khi người dùng muốn; không tự tạo goal từ mọi tác vụ |
| chatgpt-apps | ChatGPT App có MCP server/widget; đây là phạm vi sản phẩm mới |
| winui-app | Ứng dụng desktop WinUI; không thay web MVC mặc định |
| jupyter-notebook | Notebook nghiên cứu/experiment được yêu cầu, không tạo pipeline ML giả cho đề tài |
| hatch-pet | Pet/mascot animated cho Codex được yêu cầu, cùng imagegen khi cần |
| speech | Tạo giọng đọc/TTS theo yêu cầu, kiểm credential đúng cơ chế |
| transcribe | Chép lời audio/video được cung cấp hoặc được phép xử lý |
| linear | Công việc/ticket Linear được yêu cầu và có kết nối |
| sentry | Đọc lỗi/sự kiện production Sentry, không giả định hệ thống đã có Sentry |
| notion-knowledge-capture | Ghi kiến thức/quyết định vào Notion được yêu cầu |
| notion-meeting-intelligence | Chuẩn bị họp với dữ liệu Notion được phép |
| notion-research-documentation | Tổng hợp nghiên cứu từ Notion được yêu cầu |
| notion-spec-to-implementation | Chuyển spec Notion thành kế hoạch/task theo phạm vi được giao |
| migrate-to-codex | Di chuyển instruction/skills/agent/MCP config khi người dùng yêu cầu; không tự làm chỉ vì repo có hai bản skills |

Skill hệ thống/plugin khác, như imagegen, skill-creator hoặc skill-installer, được chọn theo catalog của phiên khi có tác vụ tương ứng. Chưa cài/nối công cụ không phải lý do để tự cấp quyền, nhập secrets hoặc gửi dữ liệu dự án sang dịch vụ khác.

## 5. Cách tiếp tục yêu cầu sau

- **“Sửa tài liệu/thiết kế”**: đối chiếu nguồn và Q còn mở; cập nhật nhất quán ID/rule/DB/API/test/ADR; kiểm file/link/JSON/Mermaid ở mức thật sự có công cụ.
- **“Bắt đầu viết ứng dụng”**: giữ ReactJS/Node.js hiện có, kiểm module/API/schema và phạm vi mới; không scaffold lại .NET. Không copy scripts của skills thành sản phẩm UEF.
- **“Kiểm thử”**: đọc [11](11_testing_strategy.md); phân biệt test thiết kế và test thực thi; concurrency/constraints cần SQL Server phù hợp. Browser test cần app chạy được và Playwright/tool được phép.
- **“Đưa lên GitHub”**: làm theo phạm vi mới nhất người dùng chỉ rõ. Yêu cầu hiện tại bao gồm toàn bộ nội dung thư mục trong ảnh, kể cả .agents/ và skills/. Kiểm secrets/diff/remote; không force-push/reset hoặc thêm .git metadata. Không tự tạo PR nếu chỉ yêu cầu push.
- **“Deploy”**: xác minh môi trường, TLS/secrets, schema/file/keys/backup/rollback theo12; chọn đúng skill của host nếu phù hợp, không cam kết production trước evidence.
- **“Áp dụng tất cả skill”**: chọn các workflow phù hợp yêu cầu; giải thích phần không liên quan, không chạy đồng loạt scripts hoặc gọi mọi dịch vụ.

Khi có quyết định nghiệp vụ hoặc code mới, cập nhật bản nhớ và các tài liệu authoritative liên quan. Không thay “NEEDS CONFIRMATION” bằng “đã xác nhận” nếu chưa có bằng chứng; không đánh DONE/PASS dựa vào việc file hoặc skill tồn tại.

## Bổ sung chat và tài khoản xem thử

Chat được đưa ra menu /lam-viec/tin-nhan, vẫn gắn nhóm Project Design. Chủ dự án đã yêu cầu tài khoản xem thử và xác nhận tạo nhóm Dev riêng với tài khoản sinh viên thứ hai. Không tự cấp admin, không lưu credentials vào source và không biến bootstrap này thành seed tự chạy. Nhóm xem thử 2 người ở Draft, Active vẫn 3–5.

## Đặc tả chức năng theo role — 17/11/2026

Xem [29 — Yêu cầu theo từng vai trò](29_functional_requirements_by_role.md) để lấy danh mục chức năng, scope, ma trận quyền và tiêu chí nghiệm thu. Backend có 4 role student/lecturer/expert/admin; trưởng nhóm là quyền membership. Reviewer và các module chấm điểm học phần vẫn là thiết kế. Bố cục Khảo sát hai chức năng con là yêu cầu còn phải gom trên UI, dù các luồng khảo sát/chuyên gia riêng đã có.

## Hoàn thiện giao diện — 21/11/2026

[IMPLEMENTED] Bộ lọc thu gọn, biểu đồ theo dữ liệu/phân quyền, quản lý tài khoản theo ba nhóm; Nhân sự là admin hiện có. Hợp đồng API, quyền riêng tư, ngoại lệ và bằng chứng thực thi: [32 — Hoàn thiện giao diện và tham khảo Shopping](32_ui_refinement_from_shopping_reference.md).
