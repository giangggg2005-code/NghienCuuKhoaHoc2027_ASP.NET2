# Backend — Project Design API

ASP.NET Core Web API, target net10.0, SDK pin trong [global.json](../global.json). Backend chạy riêng với frontend; hiện là **nền API**, chưa có SQL Server, EF migration, Identity/SSO hoặc endpoint nghiệp vụ.

Từ Git root:

```powershell
npm.cmd run setup:backend
npm.cmd run dev:backend
```

Nếu chưa có SDK đúng phiên bản trên Windows, cài vào .dotnet riêng của repo, không đổi SDK toàn máy:

```powershell
powershell -File scripts/install-dotnet.ps1
```

Script Node ở root ưu tiên SDK cục bộ, sau đó dùng dotnet trên PATH. Với SDK đã cài toàn máy, có thể chạy trực tiếp trong backend:

```powershell
dotnet restore ProjectDesign.slnx
dotnet run --project src/ProjectDesign.Api --launch-profile http
```

| Endpoint hiện có | Kết quả |
|---|---|
| GET http://127.0.0.1:5080/health | HTTP 200 Healthy; chỉ kiểm tra tiến trình, chưa kiểm SQL |
| GET http://127.0.0.1:5080/api/v1/system/status | JSON stage=foundation; authenticationConfigured/databaseConfigured đều false |
| Endpoint chưa triển khai, gồm /api/v1/me | HTTP 404 ProblemDetails, không trả dữ liệu mock |

Features/System giữ endpoint vận hành. Program.cs là composition root; appsettings chỉ chứa cấu hình không nhạy cảm. Business modules và các tầng Domain/Application/Infrastructure sẽ được thêm khi triển khai use case; chưa tạo project rỗng hoặc database giả.

Frontend ở cổng 5173 proxy /api tới cổng 5080. CORS phát triển chỉ cho hai origin localhost/127.0.0.1:5173; cấu hình mặc định ngoài Development không mở origin. Cookie/credentials, CSRF và authorization theo tài nguyên phải được triển khai trước khi thêm dữ liệu thật. Ngoài Development bật HTTPS redirection/HSTS; chạy production cần cấu hình HTTPS, host và proxy theo môi trường được duyệt.

```powershell
npm.cmd run build:backend
npm.cmd run check:backend
```

check:backend build Release, mở một tiến trình riêng trên cổng tạm để kiểm health, contract status, ProblemDetails 404 và CORS allowlist, sau đó dừng tiến trình đó. Không tạo dữ liệu DB.

Nguồn chính thức đã đối chiếu: [SDK .NET 10](https://dotnet.microsoft.com/en-us/download/dotnet/10.0), [controller Web API](https://learn.microsoft.com/en-us/aspnet/core/tutorials/first-web-api?view=aspnetcore-10.0), [CORS](https://learn.microsoft.com/en-us/aspnet/core/security/cors?view=aspnetcore-10.0), [cài SDK riêng](https://learn.microsoft.com/en-us/dotnet/core/tools/dotnet-install-script). Quy tắc nghiệp vụ theo [API contracts](../docs/13_api_and_interface_contracts.md).
