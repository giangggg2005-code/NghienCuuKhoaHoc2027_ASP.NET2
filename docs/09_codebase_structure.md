# 09. Cấu trúc codebase

> **Hiện hành 03/12/2026:** Frontend bắt đầu chuyển sang feature-first qua
> `src/features/` và contract facade `src/contracts/`; `workspace/` còn là
> composition/compatibility trong quá trình tách dần. Backend giữ modular
> monolith theo nghiệp vụ, đồng thời tách middleware và task/poll assignment.
> `npm run check:architecture` kiểm vòng import. Xem
> [63 — Đối chiếu Slide Web và tái cấu trúc module](63_slide_web_reference_and_modular_refactor.md).

> **Phân cấp mới 26/11/2026:** Học phần là danh mục độc lập; mỗi lớp học phần thuộc một học phần và một học kỳ. Ghi danh/nhóm/nhiệm vụ/điểm theo lớp; các ID courses cũ được giữ làm ID lớp. [Mô hình, quyền, schema 022 và API/UI hiện hành](51_subjects_course_classes_and_semesters.md) thay cách gộp học phần và lớp ở nội dung lịch sử phía dưới.

> Cập nhật 23/11/2026: [43 — giao diện nộp bài, bản soạn, lịch sử và quyền](43_assignment_submission_workspaces.md) là bổ sung hiện hành cho bài giảng viên và nhiệm vụ nhóm.

**Đường dẫn hiện hành 21/11/2026:** Website dùng /project-design/{vai-tro}/{man-chinh}/{man-con}; bốn vai trò có không gian riêng. /lam-viec là hợp đồng nội bộ/alias cũ. [Bản đồ URL, tương thích và kiểm chứng](36_role_based_web_routes.md).

> **Hiện hành 19/11/2026:** Tách frontend/, backend/, tools/. Học vụ ở backend/src/academics và frontend/src/workspace/academic*.tsx; video ở experts/video.js và workspace/video.tsx; mail/deadline ở backend/src/notifications. Xem [30 — Triển khai theo Word](30_role_workflows_implementation.md) và [31 — Nguồn yêu cầu](31_user_functional_requirements_source.md). Baseline có ngày cũ phía dưới giữ để truy vết lịch sử.

> **Cập nhật 14/11/2026:** Cấu trúc thực tế frontend/, backend/, tools/; module nâng cấp và migration xem docs/28. Không scaffold solution .NET theo cây lịch sử. [Bản triển khai, API và kiểm chứng](28_enhancement_implementation_and_operations.md).

Cập nhật **06/11/2026**: người dùng chốt **ReactJS cho frontend và Node.js cho backend**. Nền backend ASP.NET đã được thay bằng Node.js/Express; source React hiện có được giữ nguyên. Xem ADR-014 trong [sổ quyết định](16_architecture_decision_records.md).

## 1. Cây hiện tại

```text
NghienCuuKhoaHoc2027/
  frontend/                         ReactJS / Vite / TypeScript
    src/
      screens/
      ui/
      styles/
      adapters/                     Mock / HTTP DataAdapter
      domain/
      hooks/
    .env.example
    package.json
    package-lock.json
    vite.config.ts
  backend/                          Node.js / Express / JavaScript
    src/
      app.js                        App factory, middleware và route
      server.js                     Khởi chạy/dừng server
      config.js                     Cấu hình môi trường
      routes/
      middleware/
    test/                           node:test với HTTP thật trên cổng tạm
    scripts/                        Kiểm cú pháp
    .env.example
    package.json
    package-lock.json
  tools/
    uef-pd-ui-mcp/                   Công cụ phát triển UI, không phải API nghiệp vụ
      src/
      scripts/
      examples/
      kit/                          Bản sinh, Git bỏ qua
  docs/
  .agents/ và skills/
  .codex/config.toml
  .nvmrc                            Nhánh Node 24
  package.json                      Lệnh điều phối từng phần
```

Frontend vẫn dùng TSX trong React; ReactJS không yêu cầu đổi toàn bộ source UI sang JavaScript. Backend hiện viết JavaScript ES Modules. Không scaffold lại .NET hoặc tạo frontend trùng.

## 2. Ranh giới

| Phần | Trách nhiệm |
|---|---|
| frontend | Render, tương tác và gọi adapter; không giữ secret hoặc quyền đáng tin |
| backend | API, middleware và nơi sẽ triển khai auth/use case/persistence |
| tools/uef-pd-ui-mcp | Blueprint/token/component và review source cho agent |
| docs | Yêu cầu, thiết kế và bằng chứng; phần .NET cũ chỉ là lịch sử |

frontend/src là nguồn UI chuẩn; MCP kit sinh khi build. Backend không dùng fixture mock của frontend. /health và /api/v1/system/status đã có; auth, DB và nghiệp vụ chưa có.

## 3. Khi phát triển thêm

[PROPOSED] Giữ modular monolith Node.js, chia module theo use case; route/controller mỏng, service điều phối, domain giữ invariants, tầng persistence giữ driver/transaction. Chỉ tạo các phần cần cho use case thật, không tạo project/thư mục rỗng.

Các module dự kiến: Access/Courses (FR-001/002), Projects (FR-003/004/005), WorkTracking (FR-006/007), Reporting/Evidence (FR-008/009/010), Assessment (FR-011/012/013), Surveys (FR-014/015), Insights/Operations (FR-016/017/018). Export và notifications vẫn là giai đoạn sau.

Database/ORM/auth provider chưa được hiện thực; lựa chọn Node.js không tự chuyển đề xuất SQL Server sang MongoDB hoặc thêm JWT.

- Kiểm role + enrollment + ownership/assignment + state trên server.
- DTO tách persistence model; không tin actor, role, tổng điểm hoặc storage path từ client.
- Giữ tính điểm decimal theo thiết kế; không dùng phép tính JavaScript Number thay cho độ chính xác yêu cầu.
- Giữ report version, khảo sát ẩn danh, transaction nhóm và published evaluations theo [yêu cầu](01_requirements.md), [dữ liệu](06_dataset_and_data_pipeline.md), [contracts](13_api_and_interface_contracts.md), [bảo mật](14_security_privacy_and_responsible_ai.md).
- Kiểm SQL constraint/concurrency trên database phù hợp khi triển khai; kiểm frontend không thay kiểm backend.

## 4. Chạy và kiểm tra

Lệnh chung ở [README](../README.md); hướng dẫn riêng: [frontend](../frontend/README.md), [backend](../backend/README.md), [MCP](../tools/uef-pd-ui-mcp/README.md). Xem [24 — Setup từng phần](24_frontend_backend_setup.md).
