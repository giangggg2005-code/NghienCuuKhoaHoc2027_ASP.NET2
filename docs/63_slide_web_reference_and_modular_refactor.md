# Đối chiếu Slide Web và tái cấu trúc module

Ngày rà soát: **03/12/2026**. Tài liệu này ghi nhận việc đọc gói tham khảo
`Slide Web.zip` và cách chuyển thể các kỹ thuật phù hợp sang dự án Project
Design. Nội dung trong ZIP là nguồn tham khảo, không thay thế yêu cầu nghiệp vụ
hoặc quy tắc trong repository.

## 1. Phạm vi đã đọc

- SHA-256 ZIP:
  `5fce7cdc9d380bc5b64d6d4fef74832ded0a7db213706d34ce8887b4b15276ca`.
- 94 mục nén, 68 tệp thực.
- 15 PDF, tổng cộng 720 trang theo số trang tài liệu.
- 53 tệp code/text: 34 C#, 16 Razor `.cshtml`, 2 snippet và 1 README.
- Mã mẫu MotoShop không kèm giấy phép sử dụng lại và README ghi chưa được tác
  giả biên dịch. Dự án chỉ học pattern, không sao chép nguyên code, logo, ảnh
  hoặc nội dung slide.

Các nhóm nội dung đã kiểm tra: MVC và vòng đời request, model/aggregate/value
object, controller/repository/DI, model binding/validation, middleware pipeline,
REST Web API, AJAX/fetch, authentication/authorization, EF Core, layout/Razor,
Git/GitHub và triển khai Render.

## 2. Bản đồ kỹ thuật tham khảo sang ReactJS/Node.js

| Kỹ thuật trong tài liệu | Cách áp dụng trong Project Design |
|---|---|
| Controller mỏng | Express route parse input, kiểm quyền, gọi service rồi presenter/response |
| Repository + DI | Adapter SQL Server và service theo feature; không dùng singleton in-memory cho dữ liệu thật |
| Input model | Schema Zod/query parser riêng; không chuyển thẳng `req.body` vào SQL |
| ViewModel/DTO | Response model đúng dữ liệu màn hình cần, không trả entity/cột nhạy cảm |
| Aggregate/state machine | Giữ bất biến nhóm, task, poll, report, submission trong service và transaction |
| Filter → sort → count → page | Lọc phía server trước phân trang; giữ query hợp lệ khi đổi trang |
| Middleware có thứ tự | Request context/CORS/body/session/router/not-found/error tách rõ |
| Layout/partial/component | Một AppShell, feature component, UI component dùng chung và một header |
| AJAX/fetch | API adapter, loading/error/empty, debounce nơi cần; CSRF và lỗi tập trung |
| Authentication/authorization | Xác thực + role + enrollment + ownership + trạng thái; ẩn nút không thay backend ACL |
| Unit/integration/browser test | Domain/service, HTTP/SQL/ACL và browser theo vai trò |
| Git/deploy | Secrets ngoài Git, health check, build/check trước push; không tự đổi SQL Server sang PostgreSQL |

## 3. Cấu trúc đã triển khai

```text
frontend/src/
├─ contracts/                 # facade tới shared navigation/presentation/privacy
├─ features/
│  ├─ academics/
│  ├─ accounts/
│  ├─ administration/
│  ├─ auth/                   # LoginPortal
│  ├─ collaboration/
│  ├─ experts/
│  ├─ notifications/
│  ├─ overview/               # OverviewPage
│  └─ surveys/
├─ workspace/                 # composition và compatibility trong giai đoạn tách dần
├─ adapters/
├─ domain/
└─ ui/

backend/src/
├─ middleware/
│  ├─ request-context.js
│  ├─ cors-policy.js
│  └─ problem-details.js
├─ collaboration/
│  ├─ task-service.js
│  ├─ poll-task-assignment.js
│  └─ service.js              # facade tương thích + vòng đời đóng poll
└─ academics/
   └─ poll-tasks.js           # facade tương thích cho import cũ
```

`Workspace.tsx` giảm từ 784 xuống 552 dòng. Cổng đăng nhập và trang tổng quan
đã tách thành feature riêng. Các màn hình nghiệp vụ được gom qua feature facade
để composition root không phụ thuộc trực tiếp vào hàng loạt file phẳng.

`task-service.js` chứa schema, quyền, phạm vi, idempotency và transaction tạo
nhiệm vụ. `poll-task-assignment.js` chứa use case chuyển kết quả bình chọn Work
thành quyết định/nhiệm vụ. Cách tách này loại vòng import
`collaboration/service → academics/poll-tasks → collaboration/service`.

`scripts/check-architecture.mjs` quét đệ quy source React/Node, chặn vòng import
và chặn workspace thật nhập gallery mock. Lệnh này nằm trong `npm run check`.

## 4. Điều chỉnh UI

Slide dùng tiêu đề rõ, bảng đều cột, khoảng cách thoáng, panel hai cột, trạng thái
và cảnh báo có phân cấp. Dự án đã có hệ thống UI mạnh hơn mẫu qua AppShell,
PageHeader, Card, StatusChip, FilterPanel, ChartPanel, Banner, Toast và token
`--pd-*`. Lần tái cấu trúc này giữ nguyên ngôn ngữ UEF, một header, sidebar
nghiệp vụ, responsive và reduced motion; không thay bằng Razor/Bootstrap hoặc
chép màu/asset từ ZIP.

Để thể hiện rõ nguyên tắc tiêu đề phân cấp của tài liệu tham khảo mà vẫn giữ design
system hiện tại, dự án bổ sung component dùng chung `SectionHeading`. Khu vực báo cáo
tổng quan dùng component này với kicker, tiêu đề, mô tả, hành động và đường nhấn đỏ UEF;
các card thống kê, biểu đồ và phần chi tiết tiếp tục giữ chiều cao đồng đều và responsive.

Các nguyên tắc tiếp tục áp dụng khi tách các file lớn:

- page chỉ điều phối; component trình bày nhận props rõ ràng;
- form có schema/input type và lỗi gần trường;
- detail dùng fact group/definition list nhất quán;
- bảng có caption, empty state và vùng cuộn có nhãn;
- filter nâng cao ẩn khi không dùng, nhưng giá trị/query không bị mất;
- hành động chỉ hiện khi state cho phép, backend luôn kiểm lại.

## 5. Phần không áp dụng nguyên trạng

- Không đổi ReactJS/Node.js sang ASP.NET Core, Razor, EF Core hoặc Identity.
- Không đổi SQL Server sang PostgreSQL theo ví dụ Render.
- Không dùng ViewBag/ViewData/TempData, Tag Helper hoặc middleware C#.
- Không tự chạy migration/seed khi server khởi động.
- Không lưu file học thuật vào thư mục public và không kiểm file chỉ bằng đuôi.
- Không lấy dữ liệu MotoShop, luật kho/đơn hàng hay giới hạn upload của bài lab
  làm quy tắc Project Design.
- Không coi slide hoặc code chưa build là bằng chứng hệ thống đã đạt production.

## 6. Kiểm chứng tại thời điểm cập nhật

- Frontend TypeScript: đạt.
- Frontend unit test: **48/48** đạt.
- Backend syntax + unit test: **42/42** đạt.
- Architecture check: **197 source files**, không còn vòng import.
- Build production đầy đủ: frontend **186 module**, backend syntax và MCP
  sync/TypeScript đều đạt.
- SQL Server integration: **156/156** kiểm thử đạt trên database Test.
- MCP smoke: **11 tool, 2 prompt, 151 resource**; MCP review: **139 file, 0 lỗi,
  0 cảnh báo**.
- Browser QA chỉ đọc: trang đăng nhập và tổng quan sinh viên đạt ở **1600×900** và
  **390×844**, không tràn ngang. Các API sau đăng nhập trả 200; phản hồi 401 của
  `/auth/me` trước đăng nhập là đúng thiết kế.

Ảnh kiểm tra được lưu tạm trong `output/playwright/` và không được đưa vào commit.
