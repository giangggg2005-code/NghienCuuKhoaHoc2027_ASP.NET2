# 09. Cấu trúc codebase

Cập nhật **06/11/2026** theo yêu cầu tách frontend và backend. React UI hiện có được giữ nguyên; backend ASP.NET Core Web API đã có nền chạy riêng. SQL Server, Identity/SSO và nghiệp vụ vẫn chưa triển khai.

## 1. Cây hiện tại

```text
NghienCuuKhoaHoc2027/
  frontend/                       React / Vite / TypeScript
    src/
      screens/                    Trang theo vai trò
      ui/                         Component dùng chung
      styles/                     Token và CSS
      adapters/                   Mock / HTTP DataAdapter
      domain/                     Kiểu và quy tắc hiển thị
      hooks/                      Trạng thái tải dữ liệu
    .env.example
    package.json
    package-lock.json
    vite.config.ts
  backend/                        ASP.NET Core Web API
    ProjectDesign.slnx
    src/
      ProjectDesign.Api/
        Features/System/          Trạng thái nền API
        Properties/               Launch profile local
        Program.cs                Composition root và HTTP pipeline
        appsettings*.json         Cấu hình không nhạy cảm
  tools/
    uef-pd-ui-mcp/                 Công cụ phát triển UI
      src/
      scripts/
      examples/
      kit/                        Sinh từ frontend, Git bỏ qua
  scripts/                        Lệnh SDK và kiểm tra backend
  docs/                           Yêu cầu, thiết kế, hướng dẫn và chứng cứ
  .agents/ và skills/             Công cụ hỗ trợ phát triển
  .codex/config.toml              Kết nối MCP theo project
  global.json                     SDK .NET được pin
  package.json                    Lệnh điều phối từng phần
```

Dependencies và output (node_modules, dist, bin, obj, .dotnet, ảnh/log QA) là file cục bộ được Git bỏ qua. Không duy trì bản UI trùng trong thư mục UI cũ.

## 2. Ranh giới trách nhiệm

| Phần | Trách nhiệm | Ranh giới |
|---|---|---|
| frontend | Render, tương tác, trạng thái UI và gọi DataAdapter | Không chứa connection string, secret hoặc quyền học thuật đáng tin |
| backend | HTTP API, cấu hình, health; nơi sẽ triển khai use case và authorization | Chưa có dữ liệu thật, database, tài khoản hoặc đăng nhập |
| tools/uef-pd-ui-mcp | Cung cấp token/component/blueprint và review source cho agent | Không phải backend nghiệp vụ và không phục vụ người dùng ứng dụng |
| scripts | Điều phối SDK/build/check; không chứa nghiệp vụ | Không cài SDK toàn máy hoặc đưa artifact vào Git |

frontend/src là nguồn UI chuẩn. MCP build sao chép phần source cần thiết vào kit/; không sửa kit/ sinh. Các endpoint nghiệp vụ trong HTTP adapter chưa được hiện thực bởi nền backend này.

## 3. Backend khi phát triển thêm

[PROPOSED] Giữ modular monolith. Nền hiện tại chỉ cần một project API. Khi triển khai nghiệp vụ thật, bổ sung các tầng theo use case, không tạo hàng loạt project rỗng:

| Tầng tương lai | Trách nhiệm | Dependency |
|---|---|---|
| ProjectDesign.Api | Route/controller, mapping request/response, auth boundary, DI | Application; Infrastructure chỉ tại composition root |
| ProjectDesign.Application | Use case, scope/ownership, DTO, transaction và port | Domain |
| ProjectDesign.Domain | Invariants, state transitions và tính điểm decimal xác định | Không tham chiếu EF, ASP.NET hoặc UI |
| ProjectDesign.Infrastructure | EF/SQL Server, Identity store, private file storage và audit | Application, Domain |

API dùng ControllerBase và [ApiController]. Không scaffold Razor UI thứ hai: nguồn giao diện hiện tại là React theo yêu cầu mới. Xem [ADR-013](16_architecture_decision_records.md#adr-013--tách-frontend-backend-và-công-cụ-ui).

Các module dự kiến: Access/Courses (FR-001/002), Projects (FR-003/004/005), WorkTracking (FR-006/007), Reporting/Evidence (FR-008/009/010), Assessment (FR-011/012/013), Surveys (FR-014/015), Insights/Operations (FR-016/017/018). Export và notifications vẫn là giai đoạn sau.

## 4. Quy tắc triển khai tiếp

- Policy phải kiểm role, enrollment, ownership/assignment và state trên server; persona demo không cấp quyền.
- Request/response DTO tách entity; không nhận actor, role, tổng điểm hoặc storage path đáng tin từ client.
- Decimal cho điểm; server UTC; rowversion/ETag cho cập nhật có cạnh tranh theo [contracts](13_api_and_interface_contracts.md).
- Nhóm, report version, survey anonymous và published evaluations phải giữ invariants trong [yêu cầu](01_requirements.md), [dữ liệu](06_dataset_and_data_pipeline.md) và [bảo mật](14_security_privacy_and_responsible_ai.md).
- Thêm test có ý nghĩa theo behavior; SQL constraint/concurrency cần SQL Server thật, không suy từ frontend hoặc EF in-memory.

## 5. Chạy và kiểm tra

Lệnh chung và cổng ở [README](../README.md); hướng dẫn riêng ở [frontend](../frontend/README.md), [backend](../backend/README.md), [MCP](../tools/uef-pd-ui-mcp/README.md). Phần thay đổi cấu trúc được ghi trong [24 — Phân chia frontend/backend](24_frontend_backend_setup.md).
