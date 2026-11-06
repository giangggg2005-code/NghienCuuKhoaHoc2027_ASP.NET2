# 23 — Thiết lập và kiểm tra UI/MCP

Ngày thực hiện: **06/11/2026**, Asia/Saigon. Phạm vi là giao diện dựa trên gói UI/uef-pd-ui do người dùng cung cấp và MCP đi kèm. Đây là frontend demo/reference; backend ASP.NET/SQL Server, SSO và API production chưa được triển khai.

## 1. Nguồn chuẩn và cấu trúc

| Đường dẫn | Vai trò |
|---|---|
| [UI README](../UI/uef-pd-ui/README.md) | Cách dùng kit/MCP, Windows, Codex và tình huống demo |
| [package lệnh chung](../UI/uef-pd-ui/package.json) | setup, dev, build, check, mcp, mcp:http |
| [kit](../UI/uef-pd-ui/kit/package.json) | Frontend React/Vite/TypeScript; canonical source nằm ở kit/src |
| [MCP](../UI/uef-pd-ui/mcp/package.json) | Server stdio, các tool/rule/component/screen blueprint |
| [Codex project config](../.codex/config.toml) | MCP riêng của project; không chứa credential |
| [Review script](../UI/uef-pd-ui/mcp/scripts/review-kit.mjs) | Gọi uefui_review_code qua SDK stdio để kiểm tra toàn bộ source UI |

Không viết một bản frontend thứ hai. Giữ token xanh blueprint, component và 13 màn mẫu của kit; thư viện mẫu vẫn truy cập riêng. mcp/kit là bản sao sinh bởi sync-kit, phải build lại khi sửa canonical kit. node_modules, dist, MCP mirror và artifact browser được Git bỏ qua; không xóa bản source người dùng cung cấp.

Môi trường đã quan sát: Node v24.13.0, npm11.6.2. Dependency được cài bằng npm ci theo hai lockfile có sẵn. Không tự khóa phiên bản mới hoặc đổi framework.

## 2. Chạy từ Git root trên Windows

```powershell
npm.cmd --prefix UI/uef-pd-ui run setup
npm.cmd --prefix UI/uef-pd-ui run dev
```

URL local mặc định: http://127.0.0.1:5173/

| URL | Nội dung |
|---|---|
| / | Mở dashboard sinh viên demo; HTTP mode chọn khu vực theo quyền trả từ /me |
| /sinh-vien | Dashboard sinh viên |
| /giang-vien | Dashboard giảng viên |
| /quan-tri | Dashboard quản trị |
| /dang-nhap | Chọn persona demo; đăng nhập thật/SSO chưa kết nối |
| /thu-vien-giao-dien | Thư viện màn mẫu và kịch bản kiểm tra |
| /khao-sat | Luồng khảo sát cho điện thoại |
| /cham | Phiếu rubric |
| /giang-vien/ket-qua | Kết quả nhóm/cá nhân |

Các trang nhóm, kế hoạch, task, báo cáo và hàng duyệt nằm trong menu tương ứng. Giao diện có nhãn Dữ liệu demo; thao tác mock thông báo rõ chưa lưu lên máy chủ. Demo mutations chưa phải dữ liệu bền vững: tải lại trang có thể trở về fixture.

Lệnh kiểm tra:

```powershell
npm.cmd --prefix UI/uef-pd-ui run build
npm.cmd --prefix UI/uef-pd-ui run check
```

build chạy typecheck/Vite rồi đồng bộ và biên dịch MCP. check chạy typecheck, MCP smoke và review UI qua MCP. Nếu muốn chỉ chạy server stdio: npm.cmd --prefix UI/uef-pd-ui run --silent mcp.

## 3. MCP và Codex

Đã xác minh SDK stdio thực tế: gọi guidelines, list_screens, get_screen, get_business_rules và get_component; smoke test sẵn có gọi đủ11tool,2prompt và các resource. Server chỉ đọc; dữ liệu UI vẫn đi qua DataAdapter.

Project config dùng node, args dist/index.js và cwd UI/uef-pd-ui/mcp. **Khởi chạy Codex tại Git root**: binary Codex đang dùng giải cwd này theo thư mục invocation. Đã sửa cách neo vào .codex sau khi doctor chứng minh cwd không tồn tại.

Đã bổ sung trust cho đúng một thư mục project trong cấu hình Codex cá nhân, có backup; không đăng ký server toàn cục cho mọi repo. File cá nhân và backup không đưa vào Git. Tên project trust phải khớp đường dẫn Windows thực tế; không sao chép trust entry sang máy khác.

Đã kiểm tra không dùng override:

```powershell
codex mcp get uef-pd-ui --json
codex doctor --json
```

MCP được nhận diện, enabled=true; doctor có mcp.config=ok,1serverstdio. Những warning khác của doctor không được coi là lỗi MCP hoặc đã xử lý trong tác vụ này. Phiên chat đang mở không tự nhận thêm tool chỉ vì config thay đổi; mở lại Codex tại đúng Git root để nạp kết nối mới.

Nguồn cấu hình đã đối chiếu: [OpenAI Docs — MCP](https://learn.chatgpt.com/docs/extend/mcp?surface=cli), [Advanced configuration](https://learn.chatgpt.com/docs/config-file/config-advanced). Hành vi cwd được kiểm lại bằng CLI thực tế của máy, không chỉ suy từ hướng dẫn đường dẫn chung.

## 4. Những phần UI đã hoàn thiện

- Trang / mở dashboard; gallery tách sang /thu-vien-giao-dien.
- Menu responsive trên điện thoại có Escape/focus containment; tìm trang theo menu hỗ trợ tiếng Việt không dấu.
- Persona demo đổi đúng người dùng và khu vực; HTTP mode dùng roles từ adapter, không suy quyền từ URL. Frontend guard không thay thế authorization backend.
- Học phần chỉ đọc khi chưa có callback; không hiển thị nút thông báo hoặc badge số liệu không có dữ liệu/hành động.
- Survey, Evaluation và Results có trạng thái chờ, chống gửi lặp tại UI, xử lý lỗi và giữ nội dung để người dùng đối chiếu.
- Modal dùng dialog native kèm vòng Tab/Shift+Tab, Escape, focus khôi phục; nhập lý do không bị nhảy focus.
- Results rỗng có EmptyState; danh sách nhóm có vùng cuộn ngang có nhãn trên mobile.
- Khảo sát luôn hiện nhãn demo; chỉ báo thành công sau khi adapter trả thành công.
- Bổ sung favicon để loại request404 trong lần tải trang mới.

## 5. Bằng chứng kiểm tra

| Kiểm tra đã chạy | Kết quả | Giới hạn |
|---|---|---|
| npm ci của kit và MCP | PASS | Theo lockfile; không kết luận toàn bộ dependency đã qua audit bảo mật |
| TypeScript + Vite build | PASS | Build frontend; không có backend build trong tác vụ |
| MCP smoke test | PASS:11tool,2prompt,44resource | SDK stdio và contract sẵn có; không đồng nghĩa tool đã được hot-load vào chat |
| MCP review UI | PASS:38file,0error,0warning | Pattern-based review; không phải audit WCAG/AppSec |
| Browser14trang ở1440px và390px | Các trang render, không pageerror; mobile Results đã sửa và kiểm lại width390/scroll390 | Kiểm giao diện demo trên Chromium |
| Chuyển persona SPA | PASS Student→Lecturer→Admin→Student | Không thử đăng nhập thật |
| Tìm trang không dấu | PASS bao cao→trang báo cáo | Điều hướng trong menu được cấp, không phải tìm kiếm toàn bộ dữ liệu server |
| Menu mobile | PASS mở, chuyển trang, Escape và đóng lại | Chưa audit với mọi thiết bị/trình đọc màn hình |
| Survey409 và success | PASS giữ answer khi conflict; success có thông báo bản thử | Lỗi mock qua querystring; không tạo phản hồi trên server |
| Evaluation422 | PASS giữ level/comment, không báo gửi thành công | Chưa có rubric/điểm thật |
| Result409 | PASS giữ trạng thái, không chuyển sai sau failure | Mock mutation |
| Dialog | PASS gõ nguyên câu lý do, Tab nhiều vòng, Escape, focus về nút mở | Chromium và browser QA hiện tại |
| Results không có group | PASS EmptyState | Mô phỏng adapter rỗng trong phiên browser; không sửa fixture production |

Ảnh/snapshot kiểm tra nằm cục bộ trong output/playwright và .playwright-cli; không đưa vào source commit. Kiểm tra browser này độc lập với56TC nghiệp vụ thiết kế trong docs/11; không đánh tất cảTC đó PASS.

## 6. Chứng chỉ Windows và việc nối backend

Lần npm ci đầu gặp UNABLE_TO_VERIFY_LEAF_SIGNATURE. Node sử dụng được kho chứng chỉ Windows khi bật --use-system-ca; đã kiểm tra registry trảHTTP200 rồi cài lại thành công. Không tắt strict-ssl hoặc kiểm chứng TLS.

Nếu máy gặp đúng lỗi đó và đang dùng Node hỗ trợ flag này, chạy trong phiên PowerShell hiện tại:

```powershell
$env:NODE_OPTIONS = ($env:NODE_OPTIONS + ' --use-system-ca').Trim()
npm.cmd --prefix UI/uef-pd-ui run setup
```

Frontend hiện dùng adapter mock. VITE_DATA_SOURCE=http và VITE_API_BASE chỉ là điểm nối backend; endpoint trong http.ts và các status của UI kit vẫn PROPOSED. Khi tích hợp ASP.NET cần đối chiếu docs/01,06,13,14 và xác nhận mapping role, trạng thái, deadline và rubric; không tự chuyển UI demo thành quy chế UEF hoặc kết quả học phần chính thức.
