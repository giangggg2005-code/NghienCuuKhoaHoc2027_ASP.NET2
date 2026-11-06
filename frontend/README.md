# Frontend — Project Design

React/Vite/TypeScript; đây là nguồn UI duy nhất được chuyển từ UI kit người dùng cung cấp. Giữ token, component và các màn mẫu hiện có.

Từ Git root:

```powershell
npm.cmd run setup:frontend
npm.cmd run dev:frontend
npm.cmd run build:frontend
npm.cmd run check:frontend
```

Mở http://127.0.0.1:5173/; thư viện màn mẫu ở /thu-vien-giao-dien. Có thể chạy riêng trong thư mục này bằng npm ci và npm run dev. Node yêu cầu ^20.19.0 hoặc >=22.12.0.

| Thư mục | Trách nhiệm |
|---|---|
| src/screens | Các trang theo vai trò |
| src/ui và src/styles | Component, design token và bố cục |
| src/adapters | Ranh giới truy cập dữ liệu; mock và HTTP |
| src/domain | Kiểu và quy tắc hiển thị; không thay thế kiểm tra backend |
| src/hooks | Trạng thái tải dữ liệu/người dùng |

Mặc định dùng mock có nhãn **Dữ liệu demo**. File [.env.example](.env.example) là mẫu cấu hình; nếu cần tùy chỉnh, chép thành .env.local (Git bỏ qua). Không đưa secret vào biến VITE_* vì các biến này được đóng gói cho trình duyệt.

Proxy phát triển chuyển /api/* tới backend http://127.0.0.1:5080; có thể kiểm tra GET /api/v1/system/status khi backend chạy. Proxy này không cấu hình production. Backend Node.js/Express hiện chỉ có nền API; VITE_DATA_SOURCE=http chưa đủ để chạy các trang nghiệp vụ hoặc đăng nhập thật.

MCP nằm riêng trong [tools/uef-pd-ui-mcp](../tools/uef-pd-ui-mcp/README.md). Sau khi đổi UI, chạy npm run build:mcp từ root để cập nhật bản kit sinh cho MCP. Hướng dẫn chung: [README dự án](../README.md).
