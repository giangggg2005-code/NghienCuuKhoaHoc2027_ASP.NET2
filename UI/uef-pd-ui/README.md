# UEF Project Design: UI kit và MCP

Gói này có hai phần:

| Thư mục | Là gì |
|---|---|
| `kit/` | UI kit chuẩn gồm React 19, Vite và TypeScript. Có design token, component, biểu đồ, quy tắc nghiệp vụ, 13 màn mẫu và adapter dữ liệu (mock hoặc http). Đây là **nguồn chuẩn duy nhất**. |
| `mcp/` | MCP server `uef-pd-ui`. Server này đưa kit, nguyên tắc và luật kiểm tra cho AI agent (Claude Code, Cursor, Claude Desktop…), nhờ vậy UI sinh ra luôn theo một chuẩn. |

Yêu cầu cho cả UI và MCP: Node.js **20.19 trở lên trong nhánh 20, hoặc từ 22.12 trở lên** (`^20.19.0 || >=22.12.0`), theo engine của Vite và plugin React trong `kit/package-lock.json`. Riêng package MCP khai báo tối thiểu 20.3; mức đó không đủ để build toàn bộ UI hiện tại.


## Chạy nhanh trên Windows

Mở PowerShell ở Git root, rồi chạy:

```powershell
Set-Location -LiteralPath '.\UI\uef-pd-ui'
node --version
npm.cmd run setup
npm.cmd run dev
```

`setup` chạy `npm ci` cho từng package `kit/` và `mcp/`, rồi build MCP. Hai package tiếp tục dùng lockfile riêng; không cần cài dependency ở thư mục chứa README này.

Vite chỉ lắng nghe loopback `127.0.0.1`. Cổng mặc định là 5173; nếu cổng đã bận, dùng URL `Local` được terminal in ra.

| URL mặc định | Nội dung |
|---|---|
| `http://127.0.0.1:5173/` | Dashboard sinh viên |
| `http://127.0.0.1:5173/sinh-vien` | Workspace sinh viên |
| `http://127.0.0.1:5173/giang-vien` | Dashboard giảng viên |
| `http://127.0.0.1:5173/quan-tri` | Dashboard quản trị |
| `http://127.0.0.1:5173/thu-vien-giao-dien` | Thư viện màn mẫu theo vai trò |
| `http://127.0.0.1:5173/trang-thai` | Bộ trạng thái giao diện |

Các lệnh dưới đây chạy từ `UI/uef-pd-ui`:

| Lệnh | Thực hiện |
|---|---|
| `npm.cmd run setup` | Cài đúng lockfile của kit và MCP, build MCP |
| `npm.cmd run dev` | Chạy UI trên `127.0.0.1` |
| `npm.cmd run build` | Typecheck/build kit, đồng bộ kit và build MCP |
| `npm.cmd run check` | Typecheck kit, smoke test MCP và review UI qua SDK stdio |
| `npm.cmd run --silent mcp` | Chạy MCP stdio đã build |
| `npm.cmd run mcp:http` | Chạy MCP HTTP loopback tại `http://127.0.0.1:3333/mcp` |

Trên macOS/Linux có thể dùng `npm` thay `npm.cmd`. Smoke test yêu cầu MCP đã build; sau khi đổi kit/MCP, chạy `build` trước `check`. Đây là lệnh chạy cục bộ; chưa phải triển khai website công khai.

---

## 1. Cài MCP

```bash
cd uef-pd-ui/mcp
npm ci
npm run build      # chép kit vào mcp/kit rồi biên dịch ra dist/
npm run smoke      # tự kiểm tra: gọi đủ 11 tool, 2 prompt, các resource
```

Các ví dụ Claude/Cursor bên dưới dùng **đường dẫn tuyệt đối** tới `mcp/dist/index.js`. Cấu hình Codex theo project ở mục 2 dùng đường dẫn tương đối đã neo vào repo:

- macOS/Linux: đứng trong `uef-pd-ui/mcp`, chạy `echo "$(pwd)/dist/index.js"`
- Windows (PowerShell): `"$((Get-Location).Path)\dist\index.js"`

Trong các ví dụ dưới đây, thay `/DUONG-DAN-TUYET-DOI/uef-pd-ui/mcp/dist/index.js` bằng đường dẫn đó. File mẫu có sẵn trong `mcp/examples/`.

## 2. Móc vào agent


### Codex: cấu hình theo project

Repo có [`.codex/config.toml`](../../.codex/config.toml) với server `uef-pd-ui`. Bản mẫu ở [`mcp/examples/codex.config.toml`](mcp/examples/codex.config.toml) dùng để chép vào `<Git root>/.codex/config.toml`; không thay cấu hình Codex toàn máy.

```toml
[mcp_servers.uef-pd-ui]
command = "node"
args = ["dist/index.js"]
cwd = "UI/uef-pd-ui/mcp"
enabled = true
startup_timeout_sec = 20
tool_timeout_sec = 60

[mcp_servers.uef-pd-ui.env]
TRANSPORT = "stdio"
```

Codex chỉ đọc cấu hình project khi Git root đó đã được tin cậy. Với Codex CLI `0.164.0-alpha.11.1` đã kiểm tra trong môi trường này, `cwd` của MCP được giải từ thư mục khởi chạy CLI. Vì vậy, **mở workspace và khởi chạy Codex tại Git root**; `UI/uef-pd-ui/mcp` trỏ tới server trong repo, còn `args` trỏ tới file đã build trong thư mục đó. Không khởi chạy Codex từ `kit/` hoặc `mcp/` với cấu hình này. Khi chuyển repo, mở Git root mới và xác nhận trust cho đúng root; đường dẫn MCP vẫn tương đối, không cần đăng ký server toàn máy. Tham khảo [OpenAI Docs: MCP và cấu hình theo project](https://learn.chatgpt.com/docs/extend/mcp?surface=cli).

Sau `setup`, đứng tại Git root và kiểm tra:

```powershell
codex mcp get uef-pd-ui --json
codex doctor --summary
```

Lệnh này xác nhận cấu hình được đọc; smoke test qua SDK xác nhận server khởi tạo và trả lời tool. Hai kết quả đó chưa chứng minh tool đã xuất hiện trong phiên chat Codex đang mở. Trong Codex IDE, sau khi thêm/sửa server hãy dùng **Restart extension** theo màn hình MCP, hoặc mở phiên Codex mới rồi kiểm tra danh mục MCP trước khi gọi `uefui_*`. Việc lưu file cấu hình không tự đưa tool vào danh mục của phiên đang chạy.

Server khởi chạy bằng `node` trực tiếp, không qua lệnh npm có thể thêm lời dẫn lên stdout. Không cần API key hoặc OAuth cho MCP stdio cục bộ này.

### Claude Code

```bash
# Chỉ dùng cho bạn, trong dự án hiện tại
claude mcp add uef-pd-ui -- node /DUONG-DAN-TUYET-DOI/uef-pd-ui/mcp/dist/index.js

# Dùng chung cho cả team: ghi vào .mcp.json ở gốc repo (commit file này)
claude mcp add --scope project uef-pd-ui -- node /DUONG-DAN-TUYET-DOI/uef-pd-ui/mcp/dist/index.js

# Dùng cho mọi dự án của bạn
claude mcp add --scope user uef-pd-ui -- node /DUONG-DAN-TUYET-DOI/uef-pd-ui/mcp/dist/index.js
```

Kiểm tra bằng `claude mcp list` (phải thấy `✔ Connected`), hoặc gõ `/mcp` trong phiên Claude Code. Với `.mcp.json`, Claude Code sẽ hỏi bạn có cho phép server không ở lần đầu dùng.

### Cursor

Tạo `.cursor/mcp.json` trong dự án (hoặc `~/.cursor/mcp.json` để dùng cho mọi dự án):

```json
{
  "mcpServers": {
    "uef-pd-ui": {
      "command": "node",
      "args": ["/DUONG-DAN-TUYET-DOI/uef-pd-ui/mcp/dist/index.js"]
    }
  }
}
```

Bật server trong **Customize** ở thanh bên. Nếu lỗi, mở Output, chọn **MCP Logs**.

### Claude Desktop

Mở menu Claude, chọn **Settings… → Developer → Edit Config**. File cấu hình nằm ở:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`

Thêm khối sau (trên Windows viết đường dẫn với `\\`, ví dụ `"C:\\code\\uef-pd-ui\\mcp\\dist\\index.js"`):

```json
{
  "mcpServers": {
    "uef-pd-ui": {
      "command": "node",
      "args": ["/DUONG-DAN-TUYET-DOI/uef-pd-ui/mcp/dist/index.js"]
    }
  }
}
```

Thoát hẳn Claude Desktop rồi mở lại. Log nằm ở `~/Library/Logs/Claude/mcp-server-uef-pd-ui.log` (macOS) hoặc `%APPDATA%\Claude\logs` (Windows).

### Chạy dạng HTTP (tùy chọn)

Chế độ này cho phép nhiều công cụ trên cùng máy dùng chung một server:

```bash
npm run start:http                 # http://127.0.0.1:3333/mcp  (đổi cổng: PORT=4000)
claude mcp add --transport http uef-pd-ui http://127.0.0.1:3333/mcp
```

Với Cursor, dùng `{ "url": "http://127.0.0.1:3333/mcp" }`. Server chỉ lắng nghe trên `127.0.0.1` và **không có xác thực**, nên đừng mở cổng này ra mạng.

---

## 3. Cách dùng khi sinh UI

Chỉ cần nói với agent, ví dụ:

> Dùng MCP uef-pd-ui, làm màn giảng viên xem danh sách báo cáo tuần của các nhóm, có duyệt hoặc yêu cầu sửa.

> Dùng uef-pd-ui review lại `src/screens/TopicCatalog.tsx` rồi sửa hết lỗi.

Server cũng có hai prompt dựng sẵn là `uefui_build_screen` và `uefui_review_ui`. Trong Claude Code, gõ `/` rồi tìm `uefui` để thấy chúng.

Server có sẵn hướng dẫn, nên agent sẽ làm theo trình tự sau:

1. **`uefui_get_guidelines`**: đọc nguyên tắc (giao diện, bố cục, chữ, truy cập, trung thực dữ liệu, biểu đồ, trạng thái, vai trò).
2. **`uefui_list_screens`** rồi **`uefui_get_screen`**: lấy màn mẫu gần nhất (wireframe, quy tắc và mã React đầy đủ).
3. **`uefui_get_business_rules`**: lấy quy tắc của khu vực liên quan (task, đăng ký, kết quả…).
4. **`uefui_scaffold_screen`**: sinh khung khi đó là màn mới hoàn toàn.
5. **`uefui_get_component`**: lấy props và mã của component cần dùng.
6. **`uefui_review_code`**: tự kiểm tra trước khi bàn giao.

| Tool | Dùng để |
|---|---|
| `uefui_get_guidelines` | Nguyên tắc sinh UI, theo từng mục hoặc tất cả |
| `uefui_get_tokens` | `tokens.css` hoặc bảng JSON các biến `--pd-*` |
| `uefui_list_components` / `uefui_get_component` | Danh mục 23 component, props, ví dụ và mã nguồn |
| `uefui_list_screens` / `uefui_get_screen` | 13 màn mẫu: blueprint và mã tham chiếu |
| `uefui_scaffold_screen` | Khung màn mới dạng `dashboard`, `list-detail` hoặc `form` (không chứa dữ liệu giả) |
| `uefui_get_business_rules` | Quy tắc nghiệp vụ theo 13 khu vực, kèm mã domain nếu cần |
| `uefui_list_kit_files` / `uefui_get_kit_file` | Đọc từng file của kit, dùng khi dựng dự án mới |
| `uefui_review_code` | Kiểm tra mã theo 33 luật (xem bên dưới) |

Mọi tool đều **chỉ đọc**: server không ghi file, không gọi mạng. Agent tự ghi file vào dự án của bạn.

`uefui_review_code` bắt các lỗi sau: màu viết thẳng ngoài token, emoji, chữ IN HOA, `onClick` trên div, nút chỉ có icon mà thiếu `aria-label`, ô nhập thiếu nhãn, đổi trạng thái bằng dropdown hoặc kéo-thả, điểm/trọng số viết cứng, tính trung bình kết quả, % tiến độ, secret hoặc storage key, `console.log`, stack trace, lộ danh tính người trả lời khảo sát ẩn danh, `alert`/`confirm`, gọi `fetch` thẳng trong màn, import mock, dữ liệu demo nằm trong màn, sĩ số viết cứng, nhãn nút chung chung, hành động quan trọng thiếu `ConfirmDialog`, thông báo không phân biệt bản thử… Luật đã được chạy trên toàn bộ kit và cho 0 cảnh báo.

---

## 4. Dùng kit trực tiếp

```bash
cd uef-pd-ui/kit
npm ci
npm run dev        # dashboard sinh viên; thư viện ở /thu-vien-giao-dien
npm run build      # typecheck + build
```

- Mặc định chạy với **dữ liệu demo** (nhãn "Dữ liệu demo" luôn hiện). Toàn bộ dữ liệu demo chỉ nằm trong `src/adapters/mock.ts`.
- Giả lập phản hồi máy chủ qua URL: `?fail=submitRegistration:409`, `?fail=transitionTask:422`, `?formula=1` (công thức điểm đã duyệt), `?rubric=0` (chưa gắn rubric).
- Nối backend thật: đặt `VITE_DATA_SOURCE=http` và `VITE_API_BASE=/api/v1`, rồi sửa endpoint trong `src/adapters/http.ts` cho khớp tài liệu API.
- Dự án React có sẵn (Next.js…): chép `src/styles`, `src/ui`, `src/domain`, `src/adapters`, `src/hooks`, rồi import `ui.css` một lần ở gốc. Gọi `uefui_get_guidelines` với topic `setup` để xem chi tiết.

## 5. Cập nhật chuẩn

1. Sửa trong `kit/` (token, component, màn mẫu).
2. Chạy `cd mcp && npm run build`. Bước này tự chép kit mới vào `mcp/kit`.
3. Khởi động lại MCP trong agent (Claude Desktop: thoát hẳn rồi mở lại; Claude Code/Cursor: tải lại server).

Nội dung nguyên tắc nằm ở `mcp/src/content/*.ts`, luật review nằm ở `mcp/src/review.ts`.

## 6. Những điểm còn là đề xuất hoặc chưa chốt

- Các endpoint trong `kit/src/adapters/http.ts` là **PROPOSED**. Cần đối chiếu với tài liệu API và backend thật.
- Bảng chuyển trạng thái task (`TASK_TRANSITIONS`) là **PROPOSED**.
- Các chính sách chưa chốt hiển thị "Chưa chốt"/"Chưa cấu hình", không được tự quyết: SSO, lịch báo cáo, ai xác nhận task hoàn thành, ai xác nhận mốc, công thức điểm, chính sách công bố, quyền mở lại kết quả, mức ẩn danh khảo sát, lưu trữ minh chứng, tài liệu khi đổi đề tài, cách đo đóng góp cá nhân.
- Phong cách hình ảnh chỉ là đề xuất, không phải brand guideline chính thức của UEF. Gói không dùng logo hay con dấu UEF.
- WCAG 2.2 AA là mục tiêu, chưa qua audit.
- `uefui_review_code` kiểm tra theo mẫu, không thay được review của người và kiểm thử truy cập thật.

## Xử lý sự cố

- **Không kết nối được:** chạy thử `node /DUONG-DAN-TUYET-DOI/uef-pd-ui/mcp/dist/index.js`. Nếu đúng, dòng `uef-pd-ui-mcp-server đang chạy qua stdio` sẽ hiện ra và lệnh đứng chờ; bấm Ctrl+C để thoát. Nếu báo thiếu file, bạn chưa chạy `npm run build`.
- **Đường dẫn:** ví dụ Claude/Cursor dùng đường dẫn tuyệt đối tới `dist/index.js`, không phải `src/index.ts`. Với Codex, giữ `cwd` tương đối trong cấu hình project ở mục 2 và build MCP trước khi kết nối.
- **Node quá cũ:** kiểm tra bằng `node --version` (cả UI cần `^20.19.0 || >=22.12.0`; riêng MCP khai báo tối thiểu 20.3). Claude Desktop dùng bản `node` đầu tiên tìm thấy trong PATH. Nếu máy có nhiều bản, thay `"command": "node"` bằng đường dẫn đầy đủ tới bản node đúng.
- **Sửa kit mà agent chưa thấy thay đổi:** chạy lại `npm run build` trong `mcp/` rồi khởi động lại server.


### Chứng chỉ npm trên Windows với Node 24

Nếu `npm ci` báo `UNABLE_TO_VERIFY_LEAF_SIGNATURE` và Windows đã có CA phù hợp trong kho chứng chỉ hệ thống, cho Node 24 sử dụng kho đó trong **phiên PowerShell hiện tại**, rồi thử lại:

```powershell
$env:NODE_OPTIONS = ($env:NODE_OPTIONS + ' --use-system-ca').Trim()
npm.cmd run setup
```

Chạy đoạn này từ `UI/uef-pd-ui`. Cờ trên áp dụng cho Node 24 đã được kiểm tra trong môi trường hiện tại; không tự thêm cho bản Node cũ chưa hỗ trợ. Biến chỉ có hiệu lực trong terminal hiện tại và tiến trình con. Giữ xác thực TLS; không đặt `strict-ssl=false` hoặc `NODE_TLS_REJECT_UNAUTHORIZED=0`, và không sửa cấu hình npm toàn máy. Nếu lỗi còn lại, kiểm tra chuỗi CA/proxy theo môi trường.
