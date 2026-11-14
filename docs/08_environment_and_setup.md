# 08. Môi trường và hướng dẫn setup dự kiến

> **Cập nhật 14/11/2026:** Dùng npm run setup, db:setup, admin:create và hai dev server theo docs/28; lệnh .NET dưới đây thuộc baseline lịch sử. [Bản triển khai, API và kiểm chứng](28_enhancement_implementation_and_operations.md).

**Stack hiện hành 06/11/2026: ReactJS + Node.js/Express theo yêu cầu người dùng và ADR-014.** Các ví dụ/công nghệ/lệnh .NET, EF, Identity, Razor hoặc IIS trong baseline bên dưới là lịch sử, không dùng làm hướng dẫn chạy hiện tại. Xem [09 — Source](09_codebase_structure.md), [24 — Setup](24_frontend_backend_setup.md). Quy tắc nghiệp vụ/bảo mật độc lập framework vẫn phải giữ.

**Hướng dẫn chạy hiện tại 06/11/2026:** dùng root README và [24 — Frontend/backend](24_frontend_backend_setup.md). Frontend React/Vite và nền API Node.js đã chạy riêng; các lệnh MVC/EF/SQL dưới đây là phương án tích hợp tương lai, chưa phải các thành phần đã cài.

[PROPOSED] Hướng dẫn cho giai đoạn triển khai sau khi duyệt tài liệu. Repository hiện là hồ sơ thiết kế; các project, solution, tool manifest và migration trong ví dụ **chưa tồn tại**. Không chạy lần lượt các lệnh bên dưới ở trạng thái hiện tại.

## 1. Trạng thái thực tế

| Việc | Trạng thái tại phiên biên soạn |
|---|---|
| Đọc prompt, liệt kê repository, tra nguồn chính thức | Đã thực hiện để lập tài liệu |
| Ghi và kiểm tra tài liệu Markdown | Là công việc của đợt hiện tại; xem [21](21_cross_document_review.md) |
| Kiểm kê .NET, SQL Server, IDE hoặc dung lượng máy | CHƯA CHẠY; không biết máy đã cài gì |
| Scaffold app, restore/install package, migration, server | CHƯA CHẠY; ngoài phạm vi |
| Build, unit/integration/E2E, deploy, benchmark | CHƯA CHẠY; chưa có mã ứng dụng |

Không suy ra tình trạng cài đặt từ hệ điều hành trong IDE. Không coi cú pháp lệnh dự kiến là chứng cứ môi trường hoạt động.

## 2. Baseline đề xuất và điều kiện

| Hạng mục | Đề xuất | Kiểm tra trước khi khóa |
|---|---|---|
| OS phát triển | Windows còn được nhà cung cấp hỗ trợ, PowerShell | Đối chiếu ma trận hỗ trợ .NET/SQL theo OS và kiến trúc CPU |
| SDK | .NET 10, target net10.0 | SDK feature band/patch VERIFY từ Microsoft, ghi trong global.json tương lai |
| IDE | VS Code + C# Dev Kit hoặc Visual Studio hỗ trợ SDK đã chọn | Version, license và workload thực tế VERIFY |
| ORM | EF Core 10, SQL Server provider, Identity EF cùng dòng | Pin patch đã kiểm tra, tool dotnet-ef tương thích |
| Database dev | SQL Server Developer cho dev/test; LocalDB có thể dùng trên Windows | Version/instance/certificate; không dùng Developer cho production |
| Database production | SQL Server edition phù hợp được đơn vị phê duyệt | License, backup, dung lượng, giới hạn và bảo trì |
| UI | Razor Views + Bootstrap 5.3.x | Patch VERIFY, license notice, static assets cục bộ |
| Test | Bộ unit/integration/E2E phù hợp .NET 10 | Framework/browser runner version và license VERIFY |
| File | Kho riêng ngoài source/deploy tree, không execute | ACL cho service account; quét malware; quota đã duyệt |

Nguồn kiểm chứng phiên bản chính và hướng dẫn: [03](03_research_and_references.md). Không yêu cầu GPU. Cấu hình RAM/CPU/SSD chưa được chốt do chưa có workload thực đo và ngân sách.

## 3. Kiểm kê ban đầu trên Windows — CHƯA CHẠY

Các lệnh chỉ đọc sau dự kiến được chạy ở M1 và lưu đầu ra đã che thông tin máy nếu cần chia sẻ:

```powershell
Get-Command dotnet -ErrorAction SilentlyContinue
dotnet --info
dotnet --list-sdks
dotnet --list-runtimes
Get-Service -Name 'MSSQL*' -ErrorAction SilentlyContinue
```

Kỳ vọng: có SDK 10 tương thích OS/CPU; instance SQL được quản trị viên xác định. Tên service trống không chứng minh SQL Server không tồn tại vì có thể dùng server từ xa hoặc LocalDB. Nếu dotnet chưa có, cài SDK chính thức theo [Microsoft Windows installation](https://learn.microsoft.com/en-us/dotnet/core/install/windows); không tải installer không rõ nguồn.

Sau khi cài, mở terminal mới và kiểm tra lại PATH. Chỉ chọn một instance dev cho toàn đội; ghi tên instance và database trong hướng dẫn nội bộ, không commit credentials.

## 4. Cấu hình mẫu — DESIGN ONLY

[PROPOSED] JSON dưới đây là mẫu nằm trong tài liệu, chưa tạo appsettings hoặc database:

```json
{
  "ConnectionStrings": {
    "DefaultConnection": "Server=(localdb)\\MSSQLLocalDB;Database=ProjectDesignDev;Integrated Security=True;Encrypt=True;TrustServerCertificate=True"
  },
  "Evidence": {
    "StorageRoot": "D:\\ProjectDesignData\\evidence-dev",
    "UploadMaxBytes": 20971520,
    "GroupQuotaBytes": 104857600,
    "AllowedExtensions": [".pdf", ".png", ".jpg", ".jpeg"]
  },
  "Time": {
    "DisplayTimeZone": "Asia/Ho_Chi_Minh"
  }
}
```

[NEEDS CONFIRMATION] 20 MiB/file, 100 MiB/nhóm và danh sách định dạng là mặc định đề xuất, không phải quy định UEF. Chính sách authoritative ở [14](14_security_privacy_and_responsible_ai.md) và schema/contract. Root storage phải là đường dẫn tuyệt đối, tách deploy tree và không phục vụ bằng static middleware. TrustServerCertificate=True chỉ cho LocalDB/dev dùng chứng chỉ chưa tin cậy; production yêu cầu Encrypt=True và xác thực chứng chỉ đúng.

Mẫu production không có mật khẩu:

```text
Server=SQL_HOST_APPROVED;Database=ProjectDesign;Integrated Security=True;Encrypt=True;TrustServerCertificate=False
```

SQL_HOST_APPROVED là placeholder cần thay bằng máy chủ đã duyệt, không phải DNS đã xác minh. Integrated Security trên Windows cần service account được cấp đúng quyền. Nếu hạ tầng yêu cầu SQL authentication, cung cấp connection string qua secret store bên ngoài repo; không ghi user/password vào mẫu này.

[PROPOSED] Cấu hình nhóm mặc định 3–5 từ nguồn; các chính sách deadline, AllowLate, rubric, peer review, anonymity và retention lưu theo học phần/version trong DB, tránh trộn vào cấu hình toàn server. Thiếu công thức tổng kết đã phê duyệt thì khóa tính F, vẫn có G/I/C theo quyền.

## 5. Secrets và quyền truy cập

User Secrets chỉ cho dev và không mã hóa. Production dùng kho secrets do đơn vị vận hành kiểm soát, identity ứng dụng có quyền tối thiểu; biến môi trường là một cơ chế cấp cấu hình, không tự là kho mã hóa. Căn cứ: [Microsoft App Secrets](https://learn.microsoft.com/en-us/aspnet/core/security/app-secrets?view=aspnetcore-10.0).

Sau khi project tương lai tồn tại, lệnh dưới đây mới có thể chạy; hiện **CHƯA CHẠY**:

```powershell
dotnet user-secrets init --project .\src\ProjectDesign.Web\ProjectDesign.Web.csproj
dotnet user-secrets set 'ConnectionStrings:DefaultConnection' 'Server=(localdb)\MSSQLLocalDB;Database=ProjectDesignDev;Integrated Security=True;Encrypt=True;TrustServerCertificate=True' --project .\src\ProjectDesign.Web\ProjectDesign.Web.csproj
```

Không in toàn bộ secrets để chẩn đoán. Data Protection keys lưu bền vững ngoài deploy tree, bảo vệ ACL/mã hóa phù hợp host và cùng backup cần thiết; không gửi khóa trong báo cáo lỗi. Không tạo admin mặc định hoặc password mẫu để tiện demo. Các mã SAMPLE trong docs là fixture thiết kế, không phải tài khoản đăng nhập đã tạo.

## 6. Build, EF và kiểm thử tương lai — CHƯA CHẠY

Sau M0 phê duyệt, M1 mới tạo cấu trúc theo [09](09_codebase_structure.md), pin version và commit tool manifest. Khi đó:

```powershell
dotnet tool restore
dotnet restore .\ProjectDesign.sln
dotnet build .\ProjectDesign.sln --no-restore
dotnet test .\ProjectDesign.sln --no-build
```

Điều kiện: solution đã được tạo với tên này; tool manifest có dotnet-ef đã khóa version; mọi project test được cấu hình. Chưa có các điều kiện này trong repo hiện tại. Không tải package phiên bản trôi nổi.

Kiểm tra và cập nhật **database dev** sau khi migration được tạo/review, không chạy cho production:

```powershell
dotnet ef migrations list --project .\src\ProjectDesign.Infrastructure\ProjectDesign.Infrastructure.csproj --startup-project .\src\ProjectDesign.Web\ProjectDesign.Web.csproj
dotnet ef database update --project .\src\ProjectDesign.Infrastructure\ProjectDesign.Infrastructure.csproj --startup-project .\src\ProjectDesign.Web\ProjectDesign.Web.csproj
```

Trước update phải xác nhận environment và connection target. Production áp script/bundle đã review bằng identity triển khai riêng, không migrate tự động khi app startup; xem [12](12_deployment_and_mlops.md). Không có lệnh start server trong đợt tài liệu này.

## 7. Linux/macOS và triển khai

[PROPOSED] .NET CLI có thể dùng trên OS được hỗ trợ sau kiểm chứng ma trận. VS Code là lựa chọn editor. LocalDB không phải lựa chọn chung nhiều nền tảng; dùng SQL Server từ xa hoặc môi trường SQL container được hỗ trợ, cần kiểm chứng OS/CPU, license và kết nối TLS trước. Không mặc định SQL container hỗ trợ mọi máy ARM.

Đường dẫn evidence phải cấu hình theo host; timezone hiển thị được ánh xạ và kiểm thử trên Windows/Linux. DB lưu UTC; deadline hiển thị theo Asia/Ho_Chi_Minh và request gửi thời điểm UTC ISO-8601 có Z theo [13](13_api_and_interface_contracts.md). Môi trường staging/production tách DB, file, secrets và domain, theo [12](12_deployment_and_mlops.md).

## 8. Checklist bàn giao môi trường

- [ ] Ghi bằng chứng SDK/OS/SQL và version pins.
- [ ] Xác minh dev connection đúng DB, không dùng production credentials.
- [ ] Tạo SQL runtime principal quyền tối thiểu, migration principal tách biệt.
- [ ] ACL kho file, quét malware, không execute và không tải file Quarantined.
- [ ] HTTPS, cookie/CSRF, Data Protection keys hoạt động trong môi trường thử.
- [ ] Restore/build/tests có artifact thực tế trước đánh dấu sẵn sàng.
- [ ] Khôi phục backup thử, kiểm tra file và DB cùng manifest.
- [ ] Tất cả ô trên hiện là việc tương lai; trạng thái chính thức ở [17](17_project_readiness_checklist.md).
