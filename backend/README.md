# Backend — Node.js / Express

**Stack theo yêu cầu người dùng: Node.js**, JavaScript ES Modules và Express 5. Frontend giữ ReactJS. Backend hiện là nền API, chưa có database, auth/SSO hoặc endpoint nghiệp vụ.

Dùng Node.js 24 (môi trường đã kiểm tra: 24.13.0). Backend có package.json và package-lock.json riêng.

Từ Git root:

```powershell
npm.cmd run setup:backend
npm.cmd run dev:backend
```

Hoặc chạy độc lập trong backend/:

```powershell
npm.cmd ci
npm.cmd run dev
```

dev dùng Node watch để tự khởi động lại khi source đổi. npm start chạy không watch. File [.env.example](.env.example) là mẫu; có thể chép thành .env (Git bỏ qua). Mặc định chỉ lắng nghe 127.0.0.1:5080.

| Thành phần | Trách nhiệm |
|---|---|
| src/server.js | Khởi chạy server và dừng tiến trình |
| src/app.js | Ghép middleware và route; factory dùng được trong HTTP test |
| src/config.js | Đọc HOST, PORT và CORS_ALLOWED_ORIGINS |
| src/routes | Route theo chức năng; hiện có system status |
| src/middleware | Chuẩn hóa lỗi ProblemDetails, không lộ parser message/stack |
| test | Kiểm thử HTTP bằng node:test, dùng cổng tạm |
| scripts | Kiểm tra cú pháp JavaScript |

| Endpoint hiện có | Kết quả |
|---|---|
| GET http://127.0.0.1:5080/health | HTTP 200 Healthy; kiểm tiến trình, chưa kiểm DB |
| GET http://127.0.0.1:5080/api/v1/system/status | Giữ contract service=ProjectDesign.Api, stage=foundation; auth/DB false |
| Endpoint chưa triển khai, gồm /api/v1/me | HTTP 404 ProblemDetails; không trả mock user |

Frontend Vite proxy /api tới cổng 5080. CORS development chỉ cho localhost/127.0.0.1:5173; production mặc định không mở origin, không bật credentials. Chưa có cookie/session, CSRF hoặc authorization nghiệp vụ. Cần cấu hình TLS/reverse proxy và kiểm quyền trước khi dùng dữ liệu thật.

```powershell
npm.cmd run build:backend
npm.cmd run check:backend
```

Backend viết JavaScript chạy trực tiếp; build kiểm cú pháp, không sinh bản biên dịch. check chạy kiểm cú pháp và HTTP tests: health/status, 404, JSON sai/quá lớn, CORS và cấu hình an toàn. Không tạo DB hoặc tài khoản mặc định.

Nguồn: [Express API](https://expressjs.com/en/5x/api/), [CORS middleware](https://expressjs.com/en/resources/middleware/cors.html), [Node.js 24 test runner](https://nodejs.org/docs/latest-v24.x/api/test.html). Hợp đồng nghiệp vụ ở [docs/13](../docs/13_api_and_interface_contracts.md); stack mới theo ADR-014.
