# 03. Nghiên cứu giải pháp và tài liệu tham khảo

**Stack hiện hành 06/11/2026: ReactJS + Node.js/Express theo yêu cầu người dùng và ADR-014.** Các ví dụ/công nghệ/lệnh .NET, EF, Identity, Razor hoặc IIS trong baseline bên dưới là lịch sử, không dùng làm hướng dẫn chạy hiện tại. Xem [09 — Source](09_codebase_structure.md), [24 — Setup](24_frontend_backend_setup.md). Quy tắc nghiệp vụ/bảo mật độc lập framework vẫn phải giữ.

[PROPOSED] Tài liệu này giải thích lựa chọn công nghệ cho “Xây dựng hệ thống hỗ trợ quản lý và đánh giá quá trình thực hiện dự án trong học phần Project Design tại UEF”. Công nghệ không phải quy định chính thức của UEF.

## 1. Phạm vi kiểm chứng

[SOURCE] Đã tra cứu các trang chính thức dưới đây trong phiên biên soạn ngày **2026-11-02**, theo ngày phía người dùng (Asia/Saigon). Không có thử nghiệm phần mềm hoặc kiểm tra tương thích trên máy. Chỉ chốt dòng phiên bản; bản vá SDK, NuGet, công cụ và cấu hình máy chủ phải **VERIFY** lại khi bắt đầu triển khai. Không suy ra phiên bản máy cục bộ từ tài liệu web.

| Thành phần | Kết luận có nguồn | Quyết định thiết kế |
|---|---|---|
| .NET / ASP.NET Core | .NET 10 là dòng LTS đã phát hành; chính sách bao gồm runtime, SDK, ASP.NET Core và EF Core | [PROPOSED] net10.0; SDK feature band và patch VERIFY tại M1 |
| EF Core | EF Core 10 yêu cầu SDK/runtime .NET 10 | [PROPOSED] EF Core 10 cùng provider SQL Server và Identity EF cùng dòng; patch đồng bộ sau kiểm tra |
| SQL Server | Có provider Microsoft chính thức; Developer được cấp phép cho dev/test | [NEEDS CONFIRMATION] Edition/version production theo hạ tầng và quyền sử dụng; không mặc định Developer cho production |
| Frontend | Bootstrap có nhánh tài liệu 5.3 và giấy phép MIT | [PROPOSED] Razor Views + Bootstrap 5.3.x; x = VERIFY, tự phục vụ static assets |
| Sơ đồ | Mermaid hỗ trợ flowchart, sequence, ERD, state | [PROPOSED] Cú pháp phổ thông, không phụ thuộc diagram beta; renderer version VERIFY |

Căn cứ cho dòng .NET và EF lần lượt là [chính sách hỗ trợ .NET](https://dotnet.microsoft.com/en-us/platform/support/policy) và [EF Core 10](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-10.0/whatsnew). Provider có hướng dẫn riêng tại [Microsoft SQL Server provider](https://learn.microsoft.com/en-us/ef/core/providers/sql-server/).

## 2. Nghiên cứu giải pháp có sẵn

| Phương án | Chức năng được tài liệu chính thức mô tả | Suy luận cho dự án, cần kiểm chứng bằng pilot |
|---|---|---|
| Moodle Assignment/Rubrics | Nộp bài cá nhân/nhóm, nhận xét và chấm bằng rubric | [PROPOSED] Tham khảo lịch sử nộp và biểu mẫu rubric; khảo sát khả năng tùy biến trước khi quyết định xây mới |
| GitHub Projects | Bảng, board, roadmap, trường tùy chỉnh, liên kết issue và pull request | [PROPOSED] Tham khảo điều hướng nhiệm vụ và lọc tiến độ; cần thiết kế thêm quyền điểm, dữ liệu sinh viên, khảo sát và tổng hợp học phần |
| Web chuyên biệt trong thiết kế này | Chưa có ứng dụng chạy để đối chứng | [PROPOSED] Tập trung quy trình học phần và truy vết minh chứng–đánh giá; đổi lại phải tự vận hành và kiểm thử bảo mật |
| Quy trình bảng tính và thư mục dùng chung | [ASSUMPTION] Là baseline nghiên cứu, chưa xác nhận đang được UEF sử dụng | Đo thời gian tổng hợp, lỗi bỏ sót và truy vết trước/sau; chưa kết luận hiệu quả |

Nguồn sản phẩm: [Moodle Assignment](https://docs.moodle.org/en/Assignment_activity), [Moodle Rubrics](https://docs.moodle.org/en/Rubrics), [GitHub Projects](https://docs.github.com/en/issues/planning-and-tracking-with-projects/learning-about-projects/about-projects). Các dòng đánh giá phù hợp là suy luận thiết kế, không phải kết quả benchmark hoặc tuyên bố rằng sản phẩm khác thiếu một tính năng chưa khảo sát.

[NEEDS CONFIRMATION] Nếu đơn vị đã có LMS đáp ứng quy trình và cho phép mở rộng, phải so sánh tổng chi phí tùy biến với xây mới tại M0; không tạo tích hợp LMS/SSO khi chưa có quyền và hợp đồng dữ liệu.

## 3. So sánh stack và kiến trúc

| Lựa chọn | Lợi ích dự kiến | Hạn chế / điều kiện | Kết luận |
|---|---|---|---|
| ASP.NET Core MVC + .NET 10 + EF Core + SQL Server | Cùng hệ sinh thái C#, Identity, giao dịch và Razor; phù hợp định hướng trong prompt | Cần năng lực C#, quản trị SQL và lưu file riêng | [PROPOSED] Ưu tiên cho MVP |
| ASP.NET MVC 5 trên .NET Framework | Có thể phù hợp đội ngũ/hệ thống cũ | Không cùng nền tảng EF Core 10; ràng buộc hệ sinh thái Framework/Windows | [PROPOSED] Chỉ chọn khi có ràng buộc legacy được chứng minh |
| Laravel | Có thể phù hợp đội ngũ PHP, web MVC | Chuyển stack, cần đánh giá auth, DB và kỹ năng thực tế | [PROPOSED] Phương án thay thế, chưa khóa phiên bản hoặc package |
| Node.js | Có thể dùng chung JavaScript ở nhiều tầng | Cần chọn framework, xác thực, ORM và duy trì chuỗi dependency | [PROPOSED] Chỉ ưu tiên nếu năng lực đội rõ ràng hơn C# |
| SPA + API riêng | Hữu ích khi có tương tác client phức tạp hoặc nhiều loại client | Thêm build, state client và mô hình bảo mật | [PROPOSED] Chưa có lý do cho MVP |
| Microservices | Có thể tách vận hành khi quy mô và tổ chức yêu cầu | Giao dịch phân tán, deploy và quan sát phức tạp | [PROPOSED] Không chọn cho MVP |

Đây là phân tích trade-off cho dự án, không khẳng định hiệu năng hoặc chi phí cụ thể khi chưa đo. ADR chi tiết ở [16](16_architecture_decision_records.md).

## 4. Nguồn kỹ thuật và cách áp dụng

| Mã nguồn | Tài liệu chính thức đã truy cập | Áp dụng |
|---|---|---|
| REF-01 | [.NET support policy](https://dotnet.microsoft.com/en-us/platform/support/policy) | Vòng đời và dòng .NET 10 |
| REF-02 | [EF Core 10](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-10.0/whatsnew) | Tương thích .NET/EF |
| REF-03 | [Identity](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/identity?view=aspnetcore-10.0) | Tài khoản, cookie, role và claim |
| REF-04 | [Resource-based authorization](https://learn.microsoft.com/en-us/aspnet/core/security/authorization/resource-based?view=aspnetcore-10.0) | Kiểm tra học phần/nhóm/tài nguyên bên server |
| REF-05 | [EF concurrency](https://learn.microsoft.com/en-us/ef/core/saving/concurrency) | rowversion và xử lý xung đột |
| REF-06 | [ASP.NET Core file uploads](https://learn.microsoft.com/en-us/aspnet/core/mvc/models/file-uploads?view=aspnetcore-10.0) | Không dùng tên file client làm đường dẫn; khu vực file tách khỏi cây app |
| REF-07 | [OWASP File Upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) | Allowlist, giới hạn, kiểm tra nội dung, chống mã độc |
| REF-08 | [Applying migrations](https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/applying) | Review SQL và tách quyền migration khỏi runtime |
| REF-09 | [Install .NET on Windows](https://learn.microsoft.com/en-us/dotnet/core/install/windows) | Phân biệt SDK/runtime và kiểm tra máy trước setup |
| REF-10 | [Development secrets](https://learn.microsoft.com/en-us/aspnet/core/security/app-secrets?view=aspnetcore-10.0) | User Secrets dành cho dev, không mã hóa và không thay secret store production |
| REF-11 | [IIS hosting](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/iis/?view=aspnetcore-10.0) | Hosting Bundle và chuẩn bị vận hành IIS; OS cụ thể phải VERIFY |
| REF-12 | [Mermaid flowcharts](https://mermaid.js.org/syntax/flowchart.html) | Cú pháp flowchart; áp dụng subset ổn định trong bộ docs |

[ASSUMPTION] Trang tài liệu có thể thay đổi nội dung hoặc chuyển phiên bản. Khi triển khai cần lưu URL, ngày kiểm tra lại, SDK thực tế và package lock; không dùng bảng này thay chứng cứ build.

## 5. License và quyền sử dụng

| Thành phần | Nguồn license | Hành động trước phát hành |
|---|---|---|
| .NET runtime | [MIT](https://github.com/dotnet/runtime/blob/main/LICENSE.TXT) | Giữ thông báo license và kiểm tra third-party notices của bản phân phối |
| ASP.NET Core / Identity | [MIT](https://github.com/dotnet/aspnetcore/blob/main/LICENSE.txt) | Lưu notice theo artifact thực tế |
| EF Core | [MIT](https://github.com/dotnet/efcore/blob/main/LICENSE.txt) | Kiểm tra license cả provider và dependency |
| Bootstrap | [MIT và điều kiện giữ notice](https://getbootstrap.com/docs/5.3/about/license/) | Giữ copyright/license trong static assets |
| Mermaid | [MIT](https://github.com/mermaid-js/mermaid/blob/develop/LICENSE) | Nếu phân phối renderer thì giữ notice |
| SQL Server | [Edition và phạm vi sử dụng](https://learn.microsoft.com/en-us/sql/sql-server/editions-and-components-of-sql-server-2022?view=sql-server-ver17) | Developer chỉ dev/test; chốt edition production và điều khoản hiện hành |
| Moodle, chỉ tham khảo | [Moodle license](https://moodledev.io/general/license) | Không sao chép mã nguồn vào dự án; nếu tích hợp/phân phối mã cần đánh giá license cụ thể |
| GitHub Projects, chỉ tham khảo | [Tài liệu chức năng](https://docs.github.com/en/issues/planning-and-tracking-with-projects/learning-about-projects/about-projects) | Điều khoản dịch vụ/quota phải khảo sát nếu quyết định dùng dịch vụ; chưa tích hợp |

[NEEDS CONFIRMATION] License của chính dự án, logo UEF, tài liệu học phần và quyền xử lý minh chứng phải do chủ sở hữu quyết định. Không suy ra quyền sử dụng dữ liệu/logo từ việc tên đề tài nhắc UEF.

## 6. Việc còn phải xác minh

- Chốt năng lực đội, hệ điều hành máy chủ, edition SQL Server và giới hạn dữ liệu thực tế.
- Chốt SDK patch, EF/Identity/provider patch, Bootstrap patch và công cụ test từ nguồn chính thức ở M1.
- Kiểm tra vulnerability và license của toàn bộ dependency được chọn, thay vì chỉ thư viện trực tiếp.
- So sánh LMS hiện có bằng kịch bản [đánh giá sản phẩm](07_experiment_and_evaluation.md).
- [NOT APPLICABLE] Không có nghiên cứu training dataset, lựa chọn LLM hoặc GPU cho MVP.
