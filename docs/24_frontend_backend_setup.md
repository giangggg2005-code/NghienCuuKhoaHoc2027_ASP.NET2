# 24 — Phân chia frontend, backend và công cụ UI

> **Hiện hành 25/12/2026 — backend là ASP.NET Core .NET 10 ở `backend-dotnet/`** theo [ADR-032](16_architecture_decision_records.md) và [64](64_dotnet_backend_migration.md). Cần .NET SDK 10 và Node.js (frontend, MCP, client kiểm thử). Cấu hình ở `backend-dotnet/.env` (mẫu `.env.example`); các mục Node.js/Express bên dưới là lịch sử.

**Đường dẫn hiện hành 21/11/2026:** Website dùng /project-design/{vai-tro}/{man-chinh}/{man-con}; bốn vai trò có không gian riêng. /lam-viec là hợp đồng nội bộ/alias cũ. [Bản đồ URL, tương thích và kiểm chứng](36_role_based_web_routes.md).

> **Hiện hành 19/11/2026:** Có migrations 001–011, học vụ/điểm/đóng góp, WebRTC/SMTP. db:setup rồi admin:create khi cần admin đầu tiên. SMTP/TURN xem backend/.env.example. Preview Test không tự bật jobs/mailer; không dùng Test credentials làm Dev. Xem [30 — Triển khai theo Word](30_role_workflows_implementation.md) và [31 — Nguồn yêu cầu](31_user_functional_requirements_source.md). Baseline có ngày cũ phía dưới giữ để truy vết lịch sử.

> **Cập nhật 14/11/2026:** Bổ sung DB/auth/nghiệp vụ đã chạy: dùng db:setup và admin:create theo docs/28. Cấu trúc frontend/backend giữ nguyên; các nhận xét foundation-only bên dưới là trạng thái lịch sử trước nâng cấp. [Bản triển khai, API và kiểm chứng](28_enhancement_implementation_and_operations.md).

Cập nhật **06/11/2026**, Asia/Saigon. Stack người dùng chốt: **ReactJS + Node.js**. Nền .NET trước đó đã được thay thế; không cần SDK .NET để chạy dự án hiện tại.

## 1. Các phần độc lập

| Phần | Vị trí | Công nghệ | Cổng local |
|---|---|---|---|
| Frontend | frontend/ | ReactJS / Vite / TypeScript | 127.0.0.1:5173 |
| Backend | backend-dotnet/ | ASP.NET Core .NET 10 / EF Core 10 / C# | 127.0.0.1:5080 |
| MCP phát triển | tools/uef-pd-ui-mcp/ | Node/TypeScript, SDK MCP | stdio; HTTP tùy chọn 127.0.0.1:3333 |

Source UI chỉ nằm trong frontend/. MCP đọc bản kit sinh từ source đó; không tham gia xử lý nghiệp vụ của ứng dụng.

```mermaid
flowchart LR
    Browser["Trình duyệt"] --> Frontend["ReactJS :5173"]
    Frontend -->|"Proxy /api khi phát triển"| Backend["ASP.NET Core :5080"]
    Agent["Agent phát triển"] -->|"stdio"| MCP["MCP UI"]
    Source["frontend/src"] -->|"build đồng bộ"| MCP
```

## 2. Setup và chạy

Dùng Node.js 24, môi trường đã kiểm tra là 24.13.0. .nvmrc ghi nhánh 24; từng package có lockfile riêng. Root chỉ điều phối bằng npm scripts.

Từ Git root:

```powershell
npm.cmd run setup

# Terminal 1
npm.cmd run dev:backend

# Terminal 2
npm.cmd run dev:frontend
```

Có setup:frontend/backend/mcp riêng. npm run dev là alias frontend; start:backend chạy Node không watch, dev:backend có watch.

- Frontend: http://127.0.0.1:5173/
- Backend health: http://127.0.0.1:5080/health
- Proxy frontend → backend: http://127.0.0.1:5173/api/v1/system/status

MCP vẫn dùng config project; mở lại Codex tại Git root sau khi thay cấu trúc/config.

## 3. Cấu hình

frontend/.env.example có mock mặc định, API base /api/v1 và proxy target cổng 5080. Chép thành .env.local khi cần; biến VITE_* được công khai cho browser, không chứa secret.

backend/.env.example có HOST, PORT, NODE_ENV và CORS_ALLOWED_ORIGINS. Chép thành .env khi cần; lệnh Node tải file nếu tồn tại. Mặc định chỉ listen loopback. Development cho hai origin localhost/127.0.0.1:5173; production mặc định đóng CORS, không bật credentials.

Backend giữ contract /health và system/status; stage=foundation, auth/DB=false. /api/v1/me và các use case chưa triển khai, trả 404 ProblemDetails. Frontend vẫn dùng demo; chuyển sang HTTP adapter chưa đủ để dùng các màn nghiệp vụ.

Chưa chọn/triển khai driver, ORM, auth/session hoặc database thực tế. Đề xuất schema và các invariants nghiệp vụ vẫn phải đối chiếu khi làm tiếp; không tự thêm MongoDB/JWT vì đổi sang Node.

## 4. Kiểm tra

```powershell
npm.cmd run build
npm.cmd run check
```

build tạo bundle frontend, kiểm cú pháp backend JavaScript và build MCP. check chạy typecheck frontend, kiểm cú pháp/HTTP test Node bằng node:test và smoke/review MCP.

Backend tests dùng cổng tạm và đóng server sau kiểm tra. Kiểm contract health/status, lỗi 404, JSON sai/quá lớn không lộ nội dung, CORS allowlist và cấu hình production mặc định. Browser QA kiểm giao diện và fetch /api qua proxy.

node_modules, dist, MCP mirror, env cục bộ và artifact QA không đưa vào Git. Các source skills đã versioned vẫn giữ nguyên. Hướng dẫn: [frontend](../frontend/README.md), [backend](../backend/README.md), [MCP](../tools/uef-pd-ui-mcp/README.md).

Kết quả .NET build/SDK của lần tách trước là lịch sử, không phải kiểm chứng backend Node hiện tại. Chỉ ghi PASS Node sau khi thực thi.

## 5. Kết quả kiểm tra backend Node.js — 06/11/2026

| Kiểm tra đã chạy | Kết quả |
|---|---|
| npm run build từ Git root | PASS frontend bundle, cú pháp backend JavaScript, build MCP |
| npm run check từ Git root | PASS typecheck React, 8/8 HTTP/config tests Node, MCP smoke/review |
| MCP smoke/review | 11 tool, 2 prompt, 44 resource; 38 file frontend, 0 error, 0 warning |
| Browser 4 trang ở 1440px và 390px | PASS render; không pageerror/tràn ngang |
| Fetch trong browser qua /api proxy | HTTP 200, đúng payload foundation từ backend Node cổng 5080 |
| node --version | v24.13.0 |

Kiểm tra này không chứng minh auth, DB, nghiệp vụ hoặc môi trường production đã hoàn thiện.

## Chạy frontend và backend cùng nhau — 26/11/2026

Sau khi đã cài dependencies và cấu hình/migrate SQL Server, tại Git root chạy `npm run dev`. scripts/dev.mjs mở Vite 5173 và API .NET 5080 (`dotnet watch run`); Vite chuyển /api và /socket.io sang API. Ctrl+C dừng cả hai cây tiến trình do lệnh tạo. Có thể chạy riêng `npm run dev:backend` / `npm run dev:frontend` để chẩn đoán. Cổng đang bận thì giải quyết tiến trình đang chạy trước, không mở thêm bản trùng.

Web: http://127.0.0.1:5173/project-design/cong-khai/dang-nhap. Kiểm tra liên kết: http://127.0.0.1:5173/api/v1/system/status; tính năng dữ liệu cần DB_ENABLED và database đã migrate trong backend-dotnet/.env, không dùng Go Live cho ứng dụng React có API. Cấu hình bí mật ở máy, không đưa .env vào Git. Luồng nhóm mới dùng schema 021 và API ở [46](46_course_group_hierarchy.md).
