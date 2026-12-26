# Kết nối MCP UI với công cụ phát triển

MCP đặt tại tools/uef-pd-ui-mcp, frontend ở frontend/, backend nghiệp vụ ASP.NET Core ở backend-dotnet/. MCP chỉ cung cấp tài liệu/component và review source, không xử lý dữ liệu học phần.

## Chuẩn bị

Từ Git root, chạy npm.cmd run setup:mcp. Build này đồng bộ frontend/ vào kit/ của MCP và biên dịch dist/. Khi đổi source UI, chạy lại npm.cmd run build:mcp trước khi dùng tool.

Node yêu cầu ^20.19.0 hoặc >=22.12.0 để chạy cả frontend và MCP.

## Codex

[Config project](../../.codex/config.toml) và [bản mẫu](examples/codex.config.toml):

```toml
[mcp_servers.uef-pd-ui]
command = "node"
args = ["dist/index.js"]
cwd = "tools/uef-pd-ui-mcp"
enabled = true
startup_timeout_sec = 20
tool_timeout_sec = 60

[mcp_servers.uef-pd-ui.env]
TRANSPORT = "stdio"
```

Mở Codex tại Git root đã được tin cậy. CLI được kiểm tra trong môi trường này giải cwd theo thư mục khởi chạy. Sau đổi config, mở lại phiên Codex hoặc Restart extension để nạp lại danh mục tool. Không ghi trust path/cấu hình cá nhân vào repo.

Có thể kiểm tra bằng codex mcp get uef-pd-ui --json và codex doctor --json. Smoke test SDK chứng minh server chạy; không chứng minh tool đã hot-load vào phiên chat đang mở.

## Claude Code, Cursor và Claude Desktop

Dùng node trực tiếp với đường dẫn tuyệt đối tới tools/uef-pd-ui-mcp/dist/index.js. Các mẫu JSON:

- [Claude Code](examples/claude-code.mcp.json)
- [Cursor](examples/cursor.mcp.json)
- [Claude Desktop](examples/claude_desktop_config.json)
- [HTTP loopback](examples/http.mcp.json)

Thay placeholder bằng đường dẫn repo thực tế; không chép credential vào các file này. Stdio không cần API key. Khi chạy qua npm dùng --silent để lời dẫn npm không đi vào stdout của protocol.

## Khi viết UI

1. Gọi uefui_get_guidelines, chọn màn bằng uefui_list_screens và uefui_get_screen.
2. Đọc business rules và component có sẵn, chỉnh source trong frontend/.
3. Dữ liệu đi qua DataAdapter; giữ nhãn demo và không suy quyền thật từ persona.
4. Build lại MCP rồi chạy npm.cmd run check:mcp để smoke/review.
5. Backend contracts vẫn theo docs/13; các endpoint nghiệp vụ trong HTTP adapter còn là PROPOSED.

Nếu npm gặp UNABLE_TO_VERIFY_LEAF_SIGNATURE trên Node 24, có thể dùng kho chứng chỉ Windows trong phiên PowerShell hiện tại:

```powershell
$env:NODE_OPTIONS = ($env:NODE_OPTIONS + ' --use-system-ca').Trim()
npm.cmd run setup:mcp
```

Giữ xác thực TLS; không tắt strict-ssl. Hướng dẫn vận hành toàn repo ở [README](../../README.md).
