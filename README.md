# Project Design UEF

**Xây dựng hệ thống hỗ trợ quản lý và đánh giá quá trình thực hiện dự án trong học phần Project Design tại UEF**

Bản thiết kế ngày **02/11/2026**, trạng thái **[PROPOSED] / [NEEDS CONFIRMATION]**. Bộ hồ sơ thiết kế là baseline để phát triển. Source hiện tách frontend/, backend/ và tools/; backend mới ở mức nền API, chưa có database/migration, auth hoặc triển khai production.

Nguồn nghiệp vụ hiện có là phần chép lại đề bài trong [file hướng dẫn gốc](docs/Codex_Prompt_Tai_Lieu_Project_Design_UEF.md). Không có ảnh gốc và master prompt riêng trong workspace. Các quy định vận hành, công thức điểm, công nghệ và chỉ tiêu chất lượng dưới đây là đề xuất, chưa phải quy định chính thức của UEF.

## Cấu trúc và chạy từng phần

| Phần | Vị trí | Chạy riêng từ Git root |
|---|---|---|
| [Frontend](frontend/README.md) | frontend/ — React/Vite/TypeScript | npm.cmd run dev:frontend |
| [Backend](backend/README.md) | backend/ — ASP.NET Core Web API | npm.cmd run dev:backend |
| [MCP phát triển UI](tools/uef-pd-ui-mcp/README.md) | tools/uef-pd-ui-mcp/ — công cụ cho agent | npm.cmd run --silent mcp |
| Tài liệu | docs/ | Yêu cầu, thiết kế và bằng chứng kiểm tra |
| Công cụ/skill | .agents/, skills/, scripts/ | Hỗ trợ phát triển và kiểm tra |

Node yêu cầu ^20.19.0 hoặc >=22.12.0; SDK .NET pin trong global.json. Nếu Windows chưa có SDK phù hợp, chạy powershell -File scripts/install-dotnet.ps1 để cài riêng vào .dotnet (Git bỏ qua).

```powershell
# Cài dependency từng package và restore backend
npm.cmd run setup

# Terminal 1
npm.cmd run dev:backend

# Terminal 2
npm.cmd run dev:frontend
```

Frontend: http://127.0.0.1:5173/; thư viện màn mẫu ở /thu-vien-giao-dien. Backend: http://127.0.0.1:5080/health. Khi hai phần cùng chạy, http://127.0.0.1:5173/api/v1/system/status kiểm tra proxy frontend → backend.

Frontend giữ giao diện UI kit và nhãn **Dữ liệu demo**. Backend mới có nền API với health/system status; SQL Server, Identity/SSO và endpoint nghiệp vụ chưa triển khai. MCP là công cụ phát triển riêng, không phải backend. Cần mở lại Codex tại Git root sau khi đổi cấu trúc để nạp config MCP mới.

```powershell
npm.cmd run build
npm.cmd run check
```

Có các lệnh setup:frontend/backend/mcp, build:frontend/backend/mcp và check:frontend/backend/mcp để chạy độc lập. Hướng dẫn: [24 — Frontend/backend](docs/24_frontend_backend_setup.md); bằng chứng UI: [23 — UI/MCP](docs/23_ui_setup_and_validation.md).

## Danh mục 18 tài liệu bắt buộc

| Tài liệu | Nội dung chính |
|---|---|
| [00 — Tổng quan](docs/00_project_overview.md) | Nguồn, mục tiêu, phạm vi, actor, đối chiếu đề bài |
| [01 — Yêu cầu](docs/01_requirements.md) | BR/FR/NFR, use cases, rules, RBAC và traceability |
| [02 — Khả thi](docs/02_feasibility_study.md) | Năng lực, chi phí cần xác minh, rủi ro và go/no-go |
| [03 — Nghiên cứu, tham khảo](docs/03_research_and_references.md) | Nguồn chính thức, công nghệ, giải pháp và license |
| [04 — Kiến trúc](docs/04_system_architecture.md) | Modular monolith, boundaries, luồng dữ liệu, sequence |
| [05 — Engine đánh giá](docs/05_ai_model_design.md) | AI không áp dụng; rubric và cách tính điểm xác định |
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

[PROPOSED] Backend modular monolith trên ASP.NET Core/.NET 10, EF Core 10, SQL Server và ASP.NET Core Identity. UI hiện thực tế dùng React/Vite theo yêu cầu mới; phương án Razor/Bootstrap là baseline thiết kế cũ, xem ADR-013. Phiên bản patch/package và license môi trường production phải chốt theo 03, 08 và 16.

MVP bao phủ tài khoản/học phần, đề tài/nhóm, kế hoạch/nhiệm vụ, báo cáo/phản hồi, minh chứng riêng tư, rubric/đóng góp, khảo sát và dashboard. Audit và khả năng phục hồi là đề xuất nền tảng để vận hành MVP. Thông báo tự động và xuất CSV/Excel/PDF là giai đoạn sau; AI không thuộc MVP.

Các nhãn được dùng tại chỗ: **[SOURCE]** = nội dung đã được chép trong nguồn hiện có; **[PROPOSED]** = phương án thiết kế; **[ASSUMPTION]** = giả định lập hồ sơ; **[NEEDS CONFIRMATION]** = phải xác nhận với người có thẩm quyền; **[NOT APPLICABLE]** = không áp dụng. Dữ liệu gắn **SAMPLE** là giả lập.

## Công cụ hỗ trợ phát triển

Theo yêu cầu đồng bộ toàn bộ thư mục dự án, repository bao gồm hồ sơ, hướng dẫn và các bản công cụ trong .agents/ và skills/. Metadata .git được giữ cục bộ. Hướng dẫn làm việc nằm trong [AGENTS.md](AGENTS.md); bảng chọn skill nằm trong tài liệu bối cảnh dự án. Các bộ skills là công cụ hỗ trợ, không phải mã ứng dụng Project Design.
