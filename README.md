# Project Design UEF

> **Backend ASP.NET Core 25/12/2026:** backend chuyển sang .NET 10 + EF Core 10 ở
> `backend-dotnet/`, giữ nguyên API/Socket.IO/SQL Server để frontend React không đổi;
> backend Node cũ bị loại bỏ sau khi bản .NET đạt bộ kiểm thử tích hợp cũ. AI mới dùng
> mô hình cục bộ (Ollama). [Quyết định, cấu trúc và kết quả kiểm chứng](docs/64_dotnet_backend_migration.md).

> **Tái cấu trúc theo Slide Web 03/12/2026:** Đã đọc 15 PDF và toàn bộ code
> MotoShop trong gói tham khảo, chuyển thể pattern MVC/DI/repository/input model,
> validation, middleware, REST/AJAX và layout sang ReactJS + Node.js. Frontend có
> `features/` và `contracts/`; backend tách request context, CORS, task service
> và poll-task assignment; `check:architecture` chặn vòng import. Không đổi
> nghiệp vụ, route, API, SQL Server hoặc quyền. [Đối chiếu và bằng chứng](docs/63_slide_web_reference_and_modular_refactor.md).

> **Giao diện sinh động 30/11/2026:** Bộ lọc tích hợp (Tất cả / Khoảng / Từ khoá), biểu đồ vẽ dần, số đếm tăng, bảng xếp hạng Top-3, đồng hồ đếm ngược hạn, toast và nút lên đầu trang. Mọi chuyển động tôn trọng `prefers-reduced-motion`. [Nguồn tham chiếu, triển khai và kiểm chứng](docs/61_dynamic_ui_and_integrated_filters.md).

> **Ghi danh Admin 29/11/2026:** Trung tâm ghi danh có ba cách: thêm từng tài khoản, nhập/đối chiếu danh sách XLSX–DOCX–CSV–TXT rồi xác nhận, hoặc duyệt yêu cầu từ sinh viên/giảng viên. Tất cả dùng chung quy tắc lớp, học kỳ và tiên quyết. [Luồng, API, ngoại lệ và kiểm chứng](docs/60_admin_enrollment_three_methods.md).

> **Học kỳ và ghi danh 27/11/2026:** Hỗ trợ học kỳ 1/2, các kỳ nhỏ A/B và học kỳ hè; chặn sinh viên học hai lớp cùng học phần trong cùng kỳ, cho phép kỳ khác; admin cấu hình học phần tiên quyết và ngưỡng điểm đã công bố. [Quy tắc, schema 023 và kiểm chứng](docs/53_term_prerequisites_and_enrollment_rules.md).

> **Chat gọn 27/11/2026:** Header, toolbar, cụm tin và ô soạn được thu gọn để hiển thị nhiều tin nhắn hơn; thao tác vẫn truy cập bằng chuột, bàn phím và cảm ứng. [Chi tiết](docs/48_wide_group_messenger_layout.md).

> **Rà soát 26/11/2026:** Đối chiếu 76 mục chức năng Word và yêu cầu bổ sung; khôi phục bàn giao trưởng tạm thời trước khi rời, xử lý lời mời trùng và đồng bộ yêu cầu tham gia. [Ma trận, kiểm thử và các điều kiện chưa nghiệm thu thực tế](docs/52_requirements_and_group_workflow_audit.md). Không suy đạt 100% từ số ca kiểm thử.

> **Phân cấp mới 26/11/2026:** Học phần là danh mục độc lập; mỗi lớp học phần thuộc một học phần và một học kỳ. Ghi danh/nhóm/nhiệm vụ/điểm theo lớp; các ID courses cũ được giữ làm ID lớp. [Mô hình, quyền, schema 022 và API/UI hiện hành](docs/51_subjects_course_classes_and_semesters.md) thay cách gộp học phần và lớp ở nội dung lịch sử phía dưới.

> **Cập nhật 26/11/2026:** Nhóm thống nhất trong học phần, nhiều tư cách thành viên; giảng viên duyệt thành lập trước, bầu trưởng nhóm tùy chọn sau. Cấu hình sĩ số/hoạt động theo loại nhóm, riêng Project giữ 3–5 suất sinh viên và một suất hiệu lực mỗi học phần. [Yêu cầu, trạng thái, quyền, schema 021 và API hiện hành](docs/46_course_group_hierarchy.md) thay các quy tắc bầu trước duyệt/một nhóm cho mọi loại ở baseline cũ phía dưới.

**Tổng quan 26/11/2026:** Báo cáo ngày, kỳ trước, biểu đồ tương tác, cập nhật và CSV theo quyền bốn vai trò. [Chi tiết](docs/45_overview_statistics_and_dynamic_charts.md).

**Thông báo 26/11/2026:** Chuông xem nhanh, trang danh sách/nội dung, đọc tất cả theo mốc tải và bộ lọc; áp dụng cả bốn vai trò. [Chi tiết](docs/44_notification_inbox_and_preview.md).

**Trang nộp bài 23/11/2026:** Tách bài giảng viên giao và kết quả công việc nhóm, bản soạn lưu SQL, tệp và lịch sử/phản hồi; schema 020. [Chi tiết](docs/43_assignment_submission_workspaces.md).

**Menu ngang và cảnh báo sớm 23/11/2026:** Lối tắt theo vai trò, hồ sơ/tệp cá nhân và đối chiếu tiến độ trước hạn; schema 019. [Chi tiết](docs/42_header_navigation_and_early_progress.md).

**Giao diện vận hành 23/11/2026:** Câu chữ tự nhiên, bỏ nhãn xem thử khỏi luồng làm việc; giữ dữ liệu, quyền và trạng thái thực. [Chi tiết](docs/41_operational_interface_copy.md).

**Tổng quan công việc & AI checklist:** menu ngang theo role, nhắc việc, biểu đồ, ghim và checklist cá nhân. Schema 018. [Hướng dẫn](docs/40_work_center_and_horizontal_menu.md).

**Chat và AI bình chọn:** Hội thoại/bảng tin, form hai cột theo mẫu, bầu trưởng nhóm/chọn đề tài/giao việc/quyết định chung; AI cục bộ, không cần API key. [Hướng dẫn](docs/39_group_chat_and_ai_polls.md). Schema hiện hành 017.

**Gmail theo mẫu Shopping 21/11/2026:** Mục quản trị Gửi thư có cấu hình Gmail, kiểm tra kết nối, gửi thử và lịch sử. [Hướng dẫn](docs/38_gmail_from_shopping_reference.md).

**Bảo mật và tài khoản 21/11/2026:** Đã bổ sung chính sách, tài khoản mẫu theo Word, quên/đổi/đặt lại mật khẩu và SMTP local theo lựa chọn của chủ dự án. [Hướng dẫn](docs/37_privacy_accounts_and_password_recovery.md).

**Đường dẫn theo vai trò 21/11/2026:** /project-design/{vai-tro}/{man-chinh}/{man-con}. Menu, mục con, thông báo và chia sẻ đã dùng cùng cấu trúc. [Bản đồ và kiểm chứng](docs/36_role_based_web_routes.md).

**Rà soát phù hợp 21/11/2026:** giữ ReactJS/Node.js; điều chỉnh hộp yêu cầu theo vai trò, trạng thái chỉ đọc và thao tác đề tài, bỏ bộ lọc/lượt tải dư. [Chi tiết và kiểm chứng](docs/35_project_fit_review.md).

**Giao diện tất cả vai trò 21/11/2026:** đồng bộ các phần học vụ, nhiệm vụ, chuyên gia, quản trị và thông báo cho sinh viên, giảng viên, chuyên gia và admin. [Hướng dẫn và kiểm chứng](docs/34_all_role_interface_consistency.md).

**Cập nhật danh mục học vụ 21/11/2026:** đã tách danh sách, chi tiết và form học kỳ/học phần, bổ sung bộ lọc cơ bản/nâng cao và kiểm tra ngoại lệ. [Hướng dẫn và kiểm chứng](docs/33_academic_catalog_management.md).

**Cập nhật 21/11/2026:** đã hoàn thiện bố cục theo từng phần, bộ lọc thu gọn, biểu đồ theo vai trò và ba nhóm quản lý tài khoản. [Thiết kế và kiểm chứng](docs/32_ui_refinement_from_shopping_reference.md).

**Cập nhật 19/11/2026:** đã triển khai học kỳ/học phần, ghi danh, bầu/duyệt nhóm, đề tài, milestone/task, báo cáo phiên bản, đóng góp, rubric/điểm, chuyên gia và video ghi hình theo Word. Xem [triển khai và kiểm chứng](docs/30_role_workflows_implementation.md) và [nguồn yêu cầu](docs/31_user_functional_requirements_source.md). Luồng thật dùng URL theo vai trò tại /project-design; gallery cũ vẫn là demo. Gmail được cấu hình trong mục quản trị Gửi thư; môi trường hiện dùng SMTP cục bộ, chưa xác minh inbox thật.

**Xây dựng hệ thống hỗ trợ quản lý và đánh giá quá trình thực hiện dự án trong học phần Project Design tại UEF**

Bản thiết kế ngày **02/11/2026**, trạng thái **[PROPOSED] / [NEEDS CONFIRMATION]**. Bộ hồ sơ thiết kế là baseline để phát triển. Source tách React frontend/, Node.js backend/ và tools/. Bản nâng cấp 14/11/2026 đã có SQL Server dev/test, auth cục bộ, survey, chuyên gia và cộng tác nhóm; chưa triển khai production.

Nguồn nghiệp vụ hiện có là phần chép lại đề bài trong [file hướng dẫn gốc](docs/Codex_Prompt_Tai_Lieu_Project_Design_UEF.md). Không có ảnh gốc và master prompt riêng trong workspace. Các quy định vận hành, công thức điểm, công nghệ và chỉ tiêu chất lượng dưới đây là đề xuất, chưa phải quy định chính thức của UEF.

## Cấu trúc và chạy từng phần

| Phần | Vị trí | Chạy riêng từ Git root |
|---|---|---|
| [Frontend](frontend/README.md) | frontend/ — React/Vite/TypeScript | npm.cmd run dev:frontend |
| Backend | backend-dotnet/ — ASP.NET Core .NET 10 / EF Core 10 | npm.cmd run dev:backend |
| [MCP phát triển UI](tools/uef-pd-ui-mcp/README.md) | tools/uef-pd-ui-mcp/ — công cụ cho agent | npm.cmd run --silent mcp |
| Tài liệu | docs/ | Yêu cầu, thiết kế và bằng chứng kiểm tra |
| Công cụ/skill | .agents/, skills/, tools/ | Hỗ trợ phát triển và kiểm tra |

**Stack hiện hành: ReactJS + ASP.NET Core (ADR-032).** Cần .NET SDK 10 cho backend và Node.js cho frontend, MCP và client kiểm thử tích hợp. Cấu hình backend ở backend-dotnet/.env (mẫu .env.example).

Các lệnh npm tự chọn SDK tương thích từ môi trường hiện hành hoặc `~/.dotnet`;
không đổi PATH hệ thống. Build/kiểm tra backend dùng cấu hình Release để tránh
file Debug bị server phát triển đang chạy khóa trên Windows. Kiểm thử tích hợp
dùng DLL Release và thêm thư mục `FFMPEG_PATH` đã cấu hình vào PATH của tiến
trình kiểm thử để tạo âm thanh thử; database vẫn là `ProjectDesign2027_Test`.

```powershell
# Cài dependency theo lockfile của từng phần
npm.cmd run setup

# SQL Server trên máy; tạo .env, migrate đúng DB Dev/Test
npm.cmd run db:setup

# Nhập tên/email/mật khẩu thật để tạo admin đầu tiên
npm.cmd run admin:create

# Chạy đồng thời frontend React và backend ASP.NET Core
npm.cmd run dev

# Khi cần chạy riêng: dev:backend hoặc dev:frontend
```

Frontend: http://127.0.0.1:5173/project-design; thư viện màn mẫu ở /project-design/cong-khai/thu-vien. Backend: http://127.0.0.1:5080/health. Khi hai phần cùng chạy, http://127.0.0.1:5173/api/v1/system/status kiểm tra proxy frontend → backend.

Workspace thật ở **/project-design/{vai-tro}/tong-quan**, mặc định mở từ /. Đăng nhập ở /project-design/cong-khai/dang-nhap; khảo sát công khai ở /project-design/cong-khai/khao-sat/:slug. /lam-viec chỉ còn hợp đồng nội bộ/alias tương thích. Gallery và route UI kit cũ giữ nhãn **Dữ liệu demo**. Backend có auth cục bộ, SQL Server, survey, chuyên gia, chat/poll/task, file private và notification; SSO chưa nối. MCP là công cụ phát triển riêng. [28 — Triển khai và vận hành nâng cấp](docs/28_enhancement_implementation_and_operations.md) có API/RBAC, setup và bằng chứng kiểm tra.

```powershell
npm.cmd run build
npm.cmd run check
# Cần SQL Test đã migrate; không ghi vào Dev
npm.cmd run test:integration
```

Có các lệnh setup:frontend/backend/mcp, build:frontend/backend/mcp và check:frontend/backend/mcp để chạy độc lập. Hướng dẫn: [24 — Frontend/backend](docs/24_frontend_backend_setup.md); bằng chứng UI: [23 — UI/MCP](docs/23_ui_setup_and_validation.md).

## Xem thử đầy đủ với dữ liệu mẫu

Bộ mẫu local có tài khoản sinh viên/trưởng nhóm/giảng viên/chuyên gia/admin, nhiệm vụ theo lịch, chat/bình chọn, khảo sát có phản hồi, hồ sơ chuyên gia, báo cáo, đóng góp và điểm. [Tài khoản và hướng dẫn](docs/30_role_workflows_implementation.md#dữ-liệu-mẫu-để-xem-đầy-đủ-chức-năng--20112026).

~~~powershell
npm.cmd run demo:seed -- --database ProjectDesign2027_Dev --allow-dev --with-files --credentials-file storage/demo-accounts.json
~~~

CLI in mật khẩu khi tạo mới; tệp cục bộ backend-dotnet/storage/demo-accounts.json đã ignore. Chạy lại giữ nguyên dữ liệu/mật khẩu, không tự seed khi mở server.

## Danh mục 18 tài liệu bắt buộc

| Tài liệu | Nội dung chính |
|---|---|
| [00 — Tổng quan](docs/00_project_overview.md) | Nguồn, mục tiêu, phạm vi, actor, đối chiếu đề bài |
| [01 — Yêu cầu](docs/01_requirements.md) | BR/FR/NFR, use cases, rules, RBAC và traceability |
| [02 — Khả thi](docs/02_feasibility_study.md) | Năng lực, chi phí cần xác minh, rủi ro và go/no-go |
| [03 — Nghiên cứu, tham khảo](docs/03_research_and_references.md) | Nguồn chính thức, công nghệ, giải pháp và license |
| [04 — Kiến trúc](docs/04_system_architecture.md) | Modular monolith, boundaries, luồng dữ liệu, sequence |
| [05 — Engine đánh giá](docs/05_ai_model_design.md) | Rubric xác định; AI chỉ phân loại mục đích bình chọn trong chat |
| [06 — Cơ sở dữ liệu](docs/06_dataset_and_data_pipeline.md) | ERD, từ điển dữ liệu, constraints, vòng đời và SAMPLE |
| [07 — Đánh giá sản phẩm](docs/07_experiment_and_evaluation.md) | Baseline thủ công, usability, performance và độ chính xác |
| [08 — Môi trường](docs/08_environment_and_setup.md) | Setup dự kiến, cấu hình, secrets, lệnh chưa thực thi |
| [09 — Cấu trúc mã dự kiến](docs/09_codebase_structure.md) | Solution, tầng, module, naming và dependencies |
| [10 — Lộ trình](docs/10_implementation_roadmap.md) | M0–M7, phụ thuộc, DoD và ước lượng tương đối |
| [11 — Kiểm thử](docs/11_testing_strategy.md) | Test case, dữ liệu, bảo mật, concurrency, UAT |
| [12 — Triển khai, vận hành](docs/12_deployment_and_mlops.md) | CI/CD, migration, backup, rollback; MLOps không áp dụng |
| [13 — Giao diện và hợp đồng](docs/13_api_and_interface_contracts.md) | UI theo vai trò, API/action, validation và JSON |
| [14 — Bảo mật, quyền riêng tư](docs/14_security_privacy_and_responsible_ai.md) | Ownership, điểm, khảo sát, file và dữ liệu sinh viên |
| [15 — Xử lý sự cố](docs/15_troubleshooting_and_operations.md) | Tình huống dự kiến, kiểm tra, khắc phục và xác minh |
| [16 — ADR](docs/16_architecture_decision_records.md) | Quyết định thiết kế và phần cần phê duyệt |
| [17 — Readiness](docs/17_project_readiness_checklist.md) | Checklist có trạng thái và chứng cứ |

Tài liệu bổ trợ: [câu hỏi cần xác nhận](docs/20_open_questions.md), [rà soát chéo và kiểm tra hồ sơ](docs/21_cross_document_review.md), [bối cảnh dự án và cách chọn skill](docs/22_project_context_and_skills.md). File hướng dẫn gốc được giữ nguyên; “18 file” là bộ chính 00–17, không tính hướng dẫn và tài liệu bổ trợ.

## Cách dùng hồ sơ

1. Đọc 00, 01 và 20 để xác nhận phạm vi, quy tắc nhóm 3–5 người và chính sách học phần.
2. Duyệt các phương án ở 16; chốt công thức, quyền công bố điểm, khảo sát và retention trước khi đưa dữ liệu thật vào.
3. Dùng 04, 05, 06, 13 làm hợp đồng triển khai; đối chiếu từng FR với TC và milestone ở 01.
4. Triển khai theo 10; chỉ ghi hoàn thành kiểm thử hoặc vận hành khi có bằng chứng theo 11, 12, 17.

## Phương án kỹ thuật và phạm vi

Backend hiện dùng modular monolith ASP.NET Core .NET 10/EF Core 10 (ADR-032, thay Node.js/Express của ADR-014) và frontend ReactJS. Identity/Razor của tài liệu baseline vẫn là lịch sử; SQL Server và auth cục bộ đã triển khai trong bản nâng cấp; các module chấm điểm học phần đã triển khai theo docs/30–31. Phiên bản patch/package và license môi trường production phải chốt theo 03, 08 và 16.

MVP bao phủ tài khoản/học phần, đề tài/nhóm, kế hoạch/nhiệm vụ, báo cáo/phản hồi, minh chứng riêng tư, rubric/đóng góp, khảo sát và dashboard. Audit và khả năng phục hồi là đề xuất nền tảng để vận hành MVP. Thông báo trong ứng dụng và CSV khảo sát đã triển khai theo form nâng cấp; email SMTP outbox đã có, Gmail thật cần cấu hình và kiểm chứng riêng; SMS, Excel/PDF chưa triển khai; AI phân loại bình chọn cục bộ đã có theo yêu cầu mới.

Các nhãn được dùng tại chỗ: **[SOURCE]** = nội dung đã được chép trong nguồn hiện có; **[PROPOSED]** = phương án thiết kế; **[ASSUMPTION]** = giả định lập hồ sơ; **[NEEDS CONFIRMATION]** = phải xác nhận với người có thẩm quyền; **[NOT APPLICABLE]** = không áp dụng. Dữ liệu gắn **SAMPLE** là giả lập.

## Công cụ hỗ trợ phát triển

Theo yêu cầu đồng bộ toàn bộ thư mục dự án, repository bao gồm hồ sơ, hướng dẫn và các bản công cụ trong .agents/ và skills/. Metadata .git được giữ cục bộ. Hướng dẫn làm việc nằm trong [AGENTS.md](AGENTS.md); bảng chọn skill nằm trong tài liệu bối cảnh dự án. Các bộ skills là công cụ hỗ trợ, không phải mã ứng dụng Project Design.

## Nâng cấp khảo sát và cộng tác — 14/11/2026

Đã triển khai theo [25 — Form](docs/25_enhancement_request.md), [26 — Audit](docs/26_enhancement_audit_and_implementation_plan.md), [27 — Thiết kế](docs/27_enhancement_business_and_data_design.md) và [28 — Triển khai và vận hành nâng cấp](docs/28_enhancement_implementation_and_operations.md). Build/typecheck, 8 test foundation, 31 test SQL/HTTP/Socket/validation và MCP review 51 file (0 lỗi/0 cảnh báo) đạt. Browser kiểm tra survey, chuyên gia, hai user chat realtime, poll → task và admin; có desktop/mobile. Không tự seed Dev khi setup; dữ liệu xem thử chỉ tạo theo yêu cầu riêng.

Chat sinh viên mở từ menu **Tin nhắn nhóm** hoặc trực tiếp http://127.0.0.1:5173/project-design/sinh-vien/tin-nhan. Có danh sách nhóm, xem trước tin mới, số chưa đọc và liên kết Bình chọn/Nhiệm vụ.

## Yêu cầu chức năng theo vai trò

[29 — Đặc tả theo từng role](docs/29_functional_requirements_by_role.md) tổng hợp chức năng, phạm vi dữ liệu, ma trận quyền và tiêu chí nghiệm thu cho sinh viên, trưởng nhóm, giảng viên, chuyên gia, admin, người trả lời khảo sát và reviewer. Tài liệu phân biệt chức năng local đã có với phần còn ở thiết kế; được soạn ngày 17/11/2026.

## Hoàn thiện giao diện 21/11/2026

Xem [bố cục, bộ lọc, biểu đồ và quản lý tài khoản](docs/32_ui_refinement_from_shopping_reference.md). Nhân sự là nhóm admin, không phải role mới; vẫn giữ ReactJS/Node.js, privacy của khảo sát và scope học thuật. Dùng FilterPanel/ChartPanel thay vì tạo bộ lọc/biểu đồ riêng không nhất quán.

## Việc của tôi theo học phần — 26/11/2026

Danh sách dưới lịch mặc định học phần ghi danh mới nhất, đổi bằng dropdown; courseId áp dụng trước paging và cả thống kê. GET /my-tasks/courses trả danh mục/defaultCourseId, GET /my-tasks nhận courseId UUID tùy chọn. Lịch và consumer không truyền courseId giữ hợp đồng trước. Không seed Dev hoặc đổi schema. [Yêu cầu, API, quyền và kiểm chứng](docs/47_my_tasks_course_filter.md).

## Khung chat rộng — 26/11/2026

Trang tin nhắn tràn chiều rộng phần nội dung; danh sách hội thoại co giãn, panel thông tin/tìm kiếm nằm cạnh hoặc nổi theo container 1100px. Sidebar thu gọn và mobile không che ô soạn tin. Không thay API/quyền hoặc loại nhóm. [Bố cục và kiểm chứng](docs/48_wide_group_messenger_layout.md).

## Điều hướng một hàng — 26/11/2026

Workspace chỉ một header trên cùng: tìm kiếm, tin nhắn, chuông và menu tài khoản/đổi role. Thanh dọc chứa nghiệp vụ; không render lại Danh mục/Tổng quan/Học phần hay thanh vai trò thứ hai. Cảnh báo/Báo cáo về sidebar, Tin nhắn/Thông báo/Tài khoản chỉ trên header. [Quy tắc và kiểm chứng](docs/49_single_header_and_navigation_ownership.md).

## Bố cục theo mẫu Smart Home — 26/11/2026

Workspace bốn role có khoảng cách/card/heading đồng nhất, welcome Tổng quan, điểm nhấn tím nhẹ, icon và BrandMark SVG riêng. Giữ Be Vietnam Pro, màu trạng thái, một header, chat rộng và nghiệp vụ/API hiện hành. [Đối chiếu nguồn, triển khai và kiểm chứng](docs/50_smart_home_visual_reference.md).
