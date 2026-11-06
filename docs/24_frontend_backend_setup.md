# 24 — Phân chia frontend, backend và công cụ UI

Cập nhật **06/11/2026**, Asia/Saigon, theo yêu cầu tách từng phần rõ ràng.

## 1. Các phần chạy độc lập

| Phần | Vị trí | Công nghệ | Cổng local |
|---|---|---|---|
| Frontend | frontend/ | React/Vite/TypeScript | 127.0.0.1:5173 |
| Backend | backend/ | ASP.NET Core Web API net10.0 | 127.0.0.1:5080 |
| MCP phát triển | tools/uef-pd-ui-mcp/ | Node/TypeScript, SDK MCP | stdio; HTTP tùy chọn 127.0.0.1:3333 |
| Script điều phối | scripts/ | Node và PowerShell | Không có server riêng |

Frontend được chuyển từ UI/uef-pd-ui/kit; MCP được chuyển từ UI/uef-pd-ui/mcp. Không giữ bản source UI thứ hai. Thư mục UI cũ đã được thay bằng cấu trúc này.

```mermaid
flowchart LR
    Browser["Trình duyệt"] --> Frontend["Frontend :5173"]
    Frontend -->|"Proxy /api khi phát triển"| Backend["Backend API :5080"]
    Agent["Agent phát triển"] -->|"stdio"| MCP["MCP UI"]
    Source["frontend/src"] -->|"build đồng bộ"| MCP
```

MCP không tham gia xử lý request nghiệp vụ của ứng dụng.

## 2. Setup và chạy

Node yêu cầu ^20.19.0 hoặc >=22.12.0. .NET SDK được pin trong global.json; máy thực hiện cài SDK 10.0.403 vào .dotnet của project, không thay bản 9 toàn máy. Nếu Windows chưa có SDK tương ứng:

```powershell
powershell -File scripts/install-dotnet.ps1
```

Từ Git root:

```powershell
npm.cmd run setup
```

Mỗi phần vẫn có lệnh setup:frontend, setup:backend, setup:mcp riêng. Root chỉ điều phối, không có dependency ứng dụng riêng. Frontend và MCP giữ lockfile của chúng.

Mở hai terminal tại Git root:

```powershell
# Terminal 1
npm.cmd run dev:backend

# Terminal 2
npm.cmd run dev:frontend
```

GET http://127.0.0.1:5080/health kiểm tra backend. GET http://127.0.0.1:5173/api/v1/system/status kiểm tra đường proxy từ frontend. npm run dev là alias frontend; không âm thầm khởi động thêm server khác.

MCP dùng config project đã cập nhật; cần build rồi mở lại Codex tại Git root để nạp đường dẫn mới.

## 3. Cấu hình và phạm vi hiện tại

frontend/.env.example khai báo mock mặc định, API base /api/v1 và API_PROXY_TARGET=http://127.0.0.1:5080. Có thể chép thành .env.local khi cần. Biến VITE_* được công khai cho browser; không đặt secret trong đó.

Backend có health và system/status. ProblemDetails thống nhất lỗi HTTP và traceId; CORS phát triển có allowlist origin, không bật credentials. Ngoài Development bật HTTPS redirection/HSTS; cấu hình production cần được duyệt riêng.

Backend **chưa có** Identity/SSO, SQL Server/EF, migration hay endpoint nghiệp vụ. /api/v1/me chưa triển khai và trả 404. Frontend vẫn chạy mock; không tự bật HTTP adapter khiến các trang nghiệp vụ trông như đã nối thật. Không có tài khoản/mật khẩu mặc định.

Phân tầng Domain/Application/Infrastructure là hướng phát triển tiếp, chưa tạo các project rỗng. Thực hiện theo [cấu trúc mã](09_codebase_structure.md), [contracts](13_api_and_interface_contracts.md) và [ADR-013](16_architecture_decision_records.md#adr-013--tách-frontend-backend-và-công-cụ-ui).

## 4. Kiểm tra và quản lý source

```powershell
npm.cmd run build
npm.cmd run check
```

- build: build frontend, backend Release, đồng bộ/build MCP.
- check: typecheck frontend, build và smoke HTTP backend trên cổng tạm, smoke/review MCP.
- Kiểm browser sau di chuyển: dashboard desktop/mobile, trang mẫu và request qua proxy.
- Kiểm config MCP: server phải dùng cwd mới và trả tool/resource từ frontend mới.

Chỉ ghi PASS sau khi thực thi. Dependencies, .dotnet, dist, bin/obj, generated MCP kit và output/playwright được Git bỏ qua. Skills đã versioned được giữ nguyên; không đưa config cá nhân hoặc secrets vào commit.

Xem hướng dẫn riêng: [frontend](../frontend/README.md), [backend](../backend/README.md), [MCP](../tools/uef-pd-ui-mcp/README.md).

## 5. Kết quả kiểm chứng 06/11/2026

| Kiểm tra thực thi | Kết quả |
|---|---|
| Build frontend / backend Release / MCP | PASS; backend 0 warning, 0 error |
| Typecheck frontend | PASS |
| Smoke HTTP backend trên cổng tạm | PASS health, JSON status, ProblemDetails 404, không trả mock identity, CORS allowlist |
| MCP smoke và review | PASS 11 tool, 2 prompt, 44 resource; 38 file frontend, 0 error, 0 warning |
| Browser 4 trang ở 1440px và 390px | PASS dashboard sinh viên/giảng viên, kết quả, gallery; không pageerror hoặc tràn ngang |
| Fetch từ browser qua /api proxy | PASS HTTP 200, service ProjectDesign.Api, stage foundation |
| Backend /health trực tiếp | PASS HTTP 200 |
| Codex mcp get không dùng override | PASS enabled=true, cwd=tools/uef-pd-ui-mcp |
| SDK cục bộ | PASS 10.0.403; helper nhận diện bản đã cài, không thay SDK toàn máy |

Các kiểm tra này xác minh phần tách cấu trúc và nền chạy; chưa xác minh tính đúng của nghiệp vụ, DB, auth hoặc production.
