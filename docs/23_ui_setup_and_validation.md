# 23 — Thiết lập và kiểm tra UI/MCP

Ngày thực hiện UI: **06/11/2026**, Asia/Saigon. Cùng ngày đã tách cấu trúc theo [24 — Frontend/backend](24_frontend_backend_setup.md). Source UI được chuyển nguyên từ kit cũ sang frontend/; MCP phát triển nằm riêng trong tools/. Backend hiện dùng Node.js/Express theo ADR-014, mới có nền API, chưa có database, auth/SSO hoặc nghiệp vụ.

## 1. Nguồn chuẩn

| Đường dẫn | Vai trò |
|---|---|
| [Frontend](../frontend/README.md) | React/Vite/TypeScript và hướng dẫn chạy riêng |
| [Lệnh chung](../package.json) | Điều phối từng phần từ Git root |
| [MCP](../tools/uef-pd-ui-mcp/README.md) | Tool/rule/component/screen blueprint |
| [Hướng dẫn kết nối](../tools/uef-pd-ui-mcp/INTEGRATION.md) | Codex/Claude/Cursor và lưu ý Windows |
| [Codex config](../.codex/config.toml) | MCP theo project, không chứa credential |
| [Review script](../tools/uef-pd-ui-mcp/scripts/review-kit.mjs) | Review source frontend qua MCP SDK stdio |

Giữ token xanh blueprint, component và 13 màn mẫu. frontend/src là canonical; tools/uef-pd-ui-mcp/kit là bản sao sinh khi build, không chỉnh trực tiếp. Source, lockfile, script và config project được versioned; dependency/build output và artifact QA được bỏ qua.

Môi trường đã quan sát: Node v24.13.0, npm 11.6.2. Dependency cài bằng npm ci theo lockfile từng package.

## 2. Chạy từ Git root

```powershell
npm.cmd run setup:frontend
npm.cmd run setup:mcp
npm.cmd run dev:frontend
```

Mặc định http://127.0.0.1:5173/ mở dashboard sinh viên. /giang-vien và /quan-tri mở khu vực persona demo; /thu-vien-giao-dien giữ thư viện màn mẫu; /dang-nhap chưa có đăng nhập thật.

Mock có nhãn Dữ liệu demo. Mutation chỉ ghi bộ nhớ, thông báo rõ chưa lưu máy chủ; tải lại trang có thể về fixture.

```powershell
npm.cmd run build:frontend
npm.cmd run build:mcp
npm.cmd run check:frontend
npm.cmd run check:mcp
```

Nếu chỉ chạy stdio, dùng npm.cmd run --silent mcp. Nếu muốn kiểm toàn repo gồm backend, dùng npm.cmd run build và npm.cmd run check.

## 3. MCP và Codex

Server giữ tên uef-pd-ui, có 11 tool và 2 prompt. Config dùng node trực tiếp, args dist/index.js và cwd tools/uef-pd-ui-mcp.

Mở Codex tại Git root đã được tin cậy. CLI quan sát trong môi trường này giải cwd theo thư mục invocation. Config cá nhân/trust backup không đưa vào Git. Phiên chat đang mở không tự nhận tool mới; mở lại Codex sau khi đổi cấu trúc.

Đợt thiết lập ban đầu đã xác minh SDK stdio bằng guidelines, list_screens, get_screen, get_business_rules và get_component. Smoke gọi đủ tool/prompt/resource. codex mcp get nhận enabled=true; doctor có mcp.config=ok. Các warning khác của doctor không được coi là đã xử lý.

Nguồn cấu hình: [OpenAI MCP](https://learn.chatgpt.com/docs/extend/mcp?surface=cli), [Advanced configuration](https://learn.chatgpt.com/docs/config-file/config-advanced). Sau đổi đường dẫn cần build và kiểm lại kết nối.

## 4. Các hành vi UI đã kiểm tra

- Dashboard mặc định; gallery riêng; chuyển persona SPA cập nhật đúng người dùng/khu vực.
- Menu điện thoại có Escape và giữ focus; tìm trang theo menu hỗ trợ tiếng Việt không dấu.
- HTTP guard lấy roles từ adapter, không lấy quyền từ URL; frontend guard không thay authorization backend.
- Survey/Evaluation/Results có trạng thái chờ và chống gửi lặp tại UI; giữ input khi lỗi.
- Dialog native giữ focus khi nhập, vòng Tab/Shift+Tab, Escape và trả focus về nút mở.
- Results rỗng hiển thị EmptyState; danh sách nhóm cuộn ngang trong vùng có nhãn trên mobile.

## 5. Bằng chứng của đợt UI ban đầu

| Kiểm tra | Kết quả và giới hạn |
|---|---|
| TypeScript + Vite build | PASS frontend |
| MCP smoke | PASS 11 tool, 2 prompt, 44 resource qua SDK stdio |
| MCP review | PASS 38 file, 0 error, 0 warning; pattern-based, không phải audit AppSec/WCAG |
| Browser 14 trang ở 1440px và 390px | Render không pageerror; Results overflow đã sửa và kiểm lại |
| Persona, tìm bao cao, menu mobile | PASS trên Chromium |
| Survey 409/success và Evaluation 422 | PASS giữ nội dung khi lỗi, success chỉ sau adapter resolve |
| Result 409, nhóm rỗng và dialog focus | PASS trạng thái, EmptyState và keyboard |

Ảnh/log cục bộ nằm ở output/playwright và .playwright-cli. Đây là kiểm tra frontend demo, độc lập với 56 TC nghiệp vụ thiết kế trong docs/11; không đánh toàn bộ TC đó PASS. Kết quả kiểm tra sau khi tách thư mục được ghi riêng ở docs/24.

## 6. TLS và nối backend

Lần npm ci ban đầu gặp UNABLE_TO_VERIFY_LEAF_SIGNATURE; Node 24 dùng được kho CA Windows với --use-system-ca. Không tắt strict-ssl hoặc kiểm chứng TLS. Hướng dẫn phiên PowerShell ở tài liệu kết nối MCP.

Vite hiện proxy /api tới nền backend cổng 5080. /api/v1/system/status là endpoint kết nối hiện có. VITE_DATA_SOURCE=http và endpoint nghiệp vụ trong HTTP adapter vẫn chưa chạy đủ: cần hiện thực auth/DB/use case và mapping theo docs/01,06,13,14. Không dùng UI demo làm kết quả hoặc quy chế chính thức UEF.

## Bố cục theo mẫu Smart Home — 26/11/2026

Workspace bốn role có khoảng cách/card/heading đồng nhất, welcome Tổng quan, điểm nhấn tím nhẹ, icon và BrandMark SVG riêng. Giữ Be Vietnam Pro, màu trạng thái, một header, chat rộng và nghiệp vụ/API hiện hành. [Đối chiếu nguồn, triển khai và kiểm chứng](50_smart_home_visual_reference.md).
