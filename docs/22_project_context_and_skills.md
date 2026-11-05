# 22 — Bối cảnh dự án và cách chọn skill

Lần đọc lại: **05/11/2026**, Asia/Saigon. Đây là bản nhớ trong repository cho các yêu cầu tiếp theo; không phải phê duyệt nghiệp vụ, kết quả chạy phần mềm hoặc cam kết mọi cuộc trò chuyện đều đã nạp file này.

[AGENTS.md](../AGENTS.md) là hướng dẫn ngắn tại Git root. Khi tiếp tục, dùng bản nhớ này để định hướng rồi kiểm tra code/tài liệu thực tế; yêu cầu mới và dữ liệu mới có thể thay đổi baseline dưới đây.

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

[PROPOSED] Modular monolith; ASP.NET Core MVC trên .NET 10, EF Core 10, SQL Server, ASP.NET Core Identity cookie, Razor Views và Bootstrap 5.3.x. SDK/package/tool patch, SQL production edition, license và hạ tầng còn VERIFY. Không tự đổi sang SPA/microservices, SQL provider khác hoặc AI chỉ vì có skill/ví dụ làm sẵn.

MVP bao phủ FR-001–018: tài khoản/học phần, đề tài/nhóm, kế hoạch/nhiệm vụ, báo cáo/phản hồi, minh chứng, rubric/đóng góp, khảo sát, dashboard và khả năng audit/phục hồi đề xuất. FR-019 export và FR-020 notifications thuộc giai đoạn sau. AI/ML/RAG/training/MLOps không áp dụng cho MVP.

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
3. Ưu tiên bản .agents/skills của chính Git root; không nạp trùng bản trong thư mục cha hoặc skills/skills/.curated. Các bản snapshot vẫn được versioned theo yêu cầu người dùng.
4. Kiểm tra catalog/runtime của phiên. Có file không đồng nghĩa tool, browser, CLI, auth hoặc dịch vụ ngoài đã sẵn sàng. Nếu chưa được liệt kê, kiểm tra hướng dẫn cục bộ và trạng thái nhận diện, không tuyên bố đã kích hoạt.
5. Người dùng nêu tên skill thì đọc và đưa vào cách làm phù hợp. Nếu thiếu file cần thiết, tìm bản tương ứng trước khi báo thiếu.
6. Lưu bằng chứng thực thi riêng: đã đọc, đã áp dụng vào thiết kế, đã chạy script và đã test thành công là các trạng thái khác nhau.

Codex dùng AGENTS.md làm hướng dẫn dự án lâu dài; local skills thường được tìm trong .agents/skills và chỉ được nạp đầy đủ khi được chọn. Khi đổi thư mục dự án, cần mở đúng Git root cho phiên tiếp theo. Căn cứ: [OpenAI Docs — AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md), [OpenAI Docs — skills](https://learn.chatgpt.com/docs/build-skills).

### Skill ưu tiên cho Project Design

| Skill và nguồn cục bộ | Áp dụng khi | Ranh giới |
|---|---|---|
| [aspnet-core](../.agents/skills/aspnet-core/SKILL.md) | Thiết kế/viết/review MVC, C#, API, EF, Identity, config, middleware, test, vận hành .NET | Skill chính. stack-selection trước; ui-mvc cho MVC; thêm data/security/testing refs đúng việc. Program.cs cần program-and-pipeline. Không tự đổi app model |
| [playwright](../.agents/skills/playwright/SKILL.md) | Có web app và cần tự động thao tác browser, kiểm tra luồng/UI | Kiểm tra CLI/runtime thực tế. Không nhận E2E đã chạy khi chỉ có Markdown |
| [playwright-interactive](../.agents/skills/playwright-interactive/SKILL.md) | Debug browser/Electron nhiều lượt cần giữ phiên | Cần js_repl và điều kiện quyền/sandbox của skill. Không tự tắt sandbox hoặc sửa cấu hình để ép dùng; chọn phương án được phép nếu thiếu điều kiện |
| [pdf](../.agents/skills/pdf/SKILL.md) | Đọc/xuất/review PDF, báo cáo có yêu cầu bố cục | Render và xem ảnh các trang liên quan; không chỉ xác nhận file tồn tại |
| [screenshot](../.agents/skills/screenshot/SKILL.md) | Người dùng yêu cầu ảnh desktop/window/region hoặc cần fallback phù hợp | Chỉ chụp đúng phạm vi; ưu tiên khả năng chụp của công cụ chuyên dụng khi có |
| [openai-docs](../.agents/skills/openai-docs/SKILL.md) | Codex/skills/config hoặc OpenAI API/product | Dùng bản hướng dẫn hiện hành được cấp trong phiên và nguồn OpenAI chính thức. Không đưa OpenAI/AI vào MVP chỉ để áp skill |

### Thiết kế Figma — chỉ khi yêu cầu có liên quan

| Skill | Tác vụ |
|---|---|
| [figma](../.agents/skills/figma/SKILL.md) | Đọc URL/node, design context/screenshot/assets và triển khai về stack dự án |
| [figma-use](../.agents/skills/figma-use/SKILL.md) | Đọc trước mỗi use_figma khi cần API chương trình trong file; không gọi công cụ trước bước này |
| [figma-implement-design](../.agents/skills/figma-implement-design/SKILL.md) | Chuyển thiết kế Figma thành code có độ khớp; không tự chuyển Razor sang React |
| [figma-generate-design](../.agents/skills/figma-generate-design/SKILL.md) | Tạo/cập nhật screen hoặc page trong Figma; dùng cùng figma-use |
| [figma-generate-library](../.agents/skills/figma-generate-library/SKILL.md) | Tạo/cập nhật tokens, variables và component library; cùng figma-use |
| [figma-create-design-system-rules](../.agents/skills/figma-create-design-system-rules/SKILL.md) | Người dùng muốn quy tắc design system theo codebase |
| [figma-code-connect-components](../.agents/skills/figma-code-connect-components/SKILL.md) | Liên kết component Figma với component code qua Code Connect |
| [figma-create-new-file](../.agents/skills/figma-create-new-file/SKILL.md) | Tạo file Figma/FigJam mới theo yêu cầu |

### GitHub và bảo mật

| Skill | Áp dụng khi | Lưu ý |
|---|---|---|
| [gh-address-comments](../.agents/skills/gh-address-comments/SKILL.md) | Xử lý review comments của PR được giao | Kiểm tra gh auth và phạm vi comment đã được chọn/ủy quyền |
| [gh-fix-ci](../.agents/skills/gh-fix-ci/SKILL.md) | Debug/sửa PR checks của GitHub Actions | Skill yêu cầu lập kế hoạch và chỉ implement sau explicit approval; kiểm tra ủy quyền hiện có trước khi hỏi lại. Provider khác chỉ báo URL theo skill |
| [yeet](../.agents/skills/yeet/SKILL.md) | Được yêu cầu cả stage+commit+push+mở PR trong một luồng | Yêu cầu commit/push riêng dùng Git; không tự mở PR |
| [security-best-practices](../.agents/skills/security-best-practices/SKILL.md) | Yêu cầu bảo mật rõ ràng cho Python, JS/TS hoặc Go | Không dùng như authority cho backend C#. Với C# dùng aspnet-core/Microsoft/OWASP; phần JS riêng có thể phù hợp |
| [security-threat-model](../.agents/skills/security-threat-model/SKILL.md) | Yêu cầu threat model, abuse paths hoặc AppSec modeling | Dựa bằng chứng, nêu giả định; tách thiết kế khỏi kiểm soát đã triển khai, theo các bước xác nhận của skill |
| [security-ownership-map](../.agents/skills/security-ownership-map/SKILL.md) | Yêu cầu ownership/bus factor bảo mật từ Git history | Không dùng cho review code chung; loại skills/vendor khỏi scope mã ứng dụng khi phân tích |

### Hosting — dùng nhà cung cấp người dùng yêu cầu

| Skill | Phạm vi |
|---|---|
| [cloudflare-deploy](../.agents/skills/cloudflare-deploy/SKILL.md) | Cloudflare Workers/Pages/Containers phù hợp đầu ra; kiểm khả năng chạy .NET/SQL trước |
| [netlify-deploy](../.agents/skills/netlify-deploy/SKILL.md) | Netlify; xác định đúng artifact, không coi ASP.NET server là npm/static mặc định |
| [render-deploy](../.agents/skills/render-deploy/SKILL.md) | Render/Blueprint/Docker; giữ yêu cầu SQL Server/private storage, không tự đổi DB theo ví dụ |
| [vercel-deploy](../.agents/skills/vercel-deploy/SKILL.md) | Vercel preview/deploy theo yêu cầu; kiểm runtime .NET, không tự publish production ngoài phạm vi |

Đường triển khai ASP.NET/IIS hoặc host .NET trong [12](12_deployment_and_mlops.md) vẫn là baseline đề xuất. Không chọn hosting hoặc viết dữ liệu sang dịch vụ ngoài chỉ vì đã có skill tương ứng.

### Các skill còn lại — không mặc định thuộc MVP

| Skill | Chỉ dùng cho yêu cầu tương ứng |
|---|---|
| [cli-creator](../.agents/skills/cli-creator/SKILL.md) | Tạo CLI composable cho API/script/admin tool |
| [define-goal](../.agents/skills/define-goal/SKILL.md) | Định nghĩa/chỉnh goal và tiêu chí đo khi người dùng muốn; không tự tạo goal từ mọi tác vụ |
| [chatgpt-apps](../.agents/skills/chatgpt-apps/SKILL.md) | ChatGPT App có MCP server/widget; đây là phạm vi sản phẩm mới |
| [winui-app](../.agents/skills/winui-app/SKILL.md) | Ứng dụng desktop WinUI; không thay web MVC mặc định |
| [jupyter-notebook](../.agents/skills/jupyter-notebook/SKILL.md) | Notebook nghiên cứu/experiment được yêu cầu, không tạo pipeline ML giả cho đề tài |
| [hatch-pet](../.agents/skills/hatch-pet/SKILL.md) | Pet/mascot animated cho Codex được yêu cầu, cùng imagegen khi cần |
| [speech](../.agents/skills/speech/SKILL.md) | Tạo giọng đọc/TTS theo yêu cầu, kiểm credential đúng cơ chế |
| [transcribe](../.agents/skills/transcribe/SKILL.md) | Chép lời audio/video được cung cấp hoặc được phép xử lý |
| [linear](../.agents/skills/linear/SKILL.md) | Công việc/ticket Linear được yêu cầu và có kết nối |
| [sentry](../.agents/skills/sentry/SKILL.md) | Đọc lỗi/sự kiện production Sentry, không giả định hệ thống đã có Sentry |
| [notion-knowledge-capture](../.agents/skills/notion-knowledge-capture/SKILL.md) | Ghi kiến thức/quyết định vào Notion được yêu cầu |
| [notion-meeting-intelligence](../.agents/skills/notion-meeting-intelligence/SKILL.md) | Chuẩn bị họp với dữ liệu Notion được phép |
| [notion-research-documentation](../.agents/skills/notion-research-documentation/SKILL.md) | Tổng hợp nghiên cứu từ Notion được yêu cầu |
| [notion-spec-to-implementation](../.agents/skills/notion-spec-to-implementation/SKILL.md) | Chuyển spec Notion thành kế hoạch/task theo phạm vi được giao |
| [migrate-to-codex](../.agents/skills/migrate-to-codex/SKILL.md) | Di chuyển instruction/skills/agent/MCP config khi người dùng yêu cầu; không tự làm chỉ vì repo có hai bản skills |

Skill hệ thống/plugin khác, như imagegen, skill-creator hoặc skill-installer, được chọn theo catalog của phiên khi có tác vụ tương ứng. Chưa cài/nối công cụ không phải lý do để tự cấp quyền, nhập secrets hoặc gửi dữ liệu dự án sang dịch vụ khác.

## 5. Cách tiếp tục yêu cầu sau

- **“Sửa tài liệu/thiết kế”**: đối chiếu nguồn và Q còn mở; cập nhật nhất quán ID/rule/DB/API/test/ADR; kiểm file/link/JSON/Mermaid ở mức thật sự có công cụ.
- **“Bắt đầu viết ứng dụng”**: dùng aspnet-core, xác minh SDK/SQL/solution; triển khai theo module/M0–M7 và phạm vi mới. Không copy scripts của skills thành sản phẩm UEF.
- **“Kiểm thử”**: đọc [11](11_testing_strategy.md); phân biệt test thiết kế và test thực thi; concurrency/constraints cần SQL Server phù hợp. Browser test cần app chạy được và Playwright/tool được phép.
- **“Đưa lên GitHub”**: giữ hai cây skills theo yêu cầu đã có; stage phần thuộc tác vụ, kiểm secrets/diff/remote. Không force-push/reset hoặc thêm .git metadata. Không tự tạo PR nếu chỉ yêu cầu push.
- **“Deploy”**: xác minh môi trường, TLS/secrets, schema/file/keys/backup/rollback theo12; chọn đúng skill của host nếu phù hợp, không cam kết production trước evidence.
- **“Áp dụng tất cả skill”**: chọn các workflow phù hợp yêu cầu; giải thích phần không liên quan, không chạy đồng loạt scripts hoặc gọi mọi dịch vụ.

Khi có quyết định nghiệp vụ hoặc code mới, cập nhật bản nhớ và các tài liệu authoritative liên quan. Không thay “NEEDS CONFIRMATION” bằng “đã xác nhận” nếu chưa có bằng chứng; không đánh DONE/PASS dựa vào việc file hoặc skill tồn tại.
