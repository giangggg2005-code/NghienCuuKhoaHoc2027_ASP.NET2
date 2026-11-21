# MCP — Công cụ phát triển UI

> Cập nhật 19/11/2026: [baseline triển khai hiện hành](../../docs/30_role_workflows_implementation.md). Luồng thật dùng URL theo vai trò /project-design; Word mới ưu tiên hơn gallery cũ. SMTP/TURN cấu hình theo môi trường.

Server MCP cung cấp design system, component, 13 màn mẫu và review source. Đây là **công cụ phát triển**, không phải backend nghiệp vụ.

Từ Git root:

```powershell
npm.cmd run setup:mcp
npm.cmd run build:mcp
npm.cmd run check:mcp
npm.cmd run --silent mcp
```

Có thể chạy riêng trong thư mục này bằng npm ci, npm run build rồi node dist/index.js. HTTP loopback tùy chọn: npm run start:http tại http://127.0.0.1:3333/mcp.

Nguồn UI chuẩn nằm ở [frontend](../../frontend/README.md). Bước build sao chép phần source cần thiết vào kit/ rồi biên dịch dist/. kit/, dist/ và node_modules/ được Git bỏ qua; không chỉnh bản sinh trong kit/. review-kit đọc trực tiếp frontend/src.

Config project ở [.codex/config.toml](../../.codex/config.toml) dùng cwd=tools/uef-pd-ui-mcp. Sau khi chuyển cấu trúc hoặc sửa config, mở lại Codex tại Git root để nạp MCP.

Hướng dẫn kết nối Codex/Claude/Cursor ở [INTEGRATION.md](INTEGRATION.md); file mẫu ở examples/. Giữ nguyên tên server uef-pd-ui và contract 11 tool, 2 prompt.

Build đồng bộ thêm shared/navigation.js và .d.ts vào kit/shared, điều chỉnh import chỉ trong bản sinh. Workspace dùng WebRouter và bảng mapping chung; gallery là nhánh công khai riêng. [Bản đồ URL và role context](../../docs/36_role_based_web_routes.md).

Policy, khôi phục và mẫu tài khoản tuân theo [37](../../docs/37_privacy_accounts_and_password_recovery.md); đồng bộ shared/privacy-policy.js và kiểu cùng bảng URL trong kit. Không đóng gói credentials/storage/capture mail.

Giao diện cấu hình Gmail, verify/test/history theo [38](../../docs/38_gmail_from_shopping_reference.md); mật khẩu không đi vào kit hoặc response metadata.
