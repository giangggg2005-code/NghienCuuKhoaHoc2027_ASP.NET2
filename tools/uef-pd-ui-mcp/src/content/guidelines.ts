/** Bộ nguyên tắc sinh UI. Mỗi mục ngắn, có thể đọc riêng qua uefui_get_guidelines(topic). */

export const GUIDELINE_TOPICS = [
  "workflow",
  "setup",
  "visual",
  "layout",
  "copy",
  "accessibility",
  "data_honesty",
  "charts",
  "states",
  "roles",
] as const;

export type GuidelineTopic = (typeof GUIDELINE_TOPICS)[number];

export const GUIDELINES: Record<GuidelineTopic, string> = {
  workflow: `## Quy trình sinh một màn hình (bắt buộc theo thứ tự)\nNguồn hiện hành: docs/30 và docs/31 (19/11/2026). Workspace thật dùng /project-design/{vai-tro}/{man-chinh}/{man-con}; /lam-viec chỉ là hợp đồng route nội bộ/alias. Xem docs/36 (URL) và docs/37 (policy/tài khoản/mật khẩu). Blueprint gallery cũ chỉ tham khảo bố cục.
1. \`uefui_get_guidelines\` (topic=all) — đọc một lần mỗi phiên.
2. \`uefui_list_screens\` để chọn màn gần nhất với yêu cầu → \`uefui_get_screen\` lấy blueprint + mã tham chiếu.
3. \`uefui_get_business_rules\` cho đúng khu vực (task, registration, result…) trước khi viết logic trạng thái.
4. Dùng component có sẵn (\`uefui_list_components\` / \`uefui_get_component\`). KHÔNG tự vẽ lại nút, chip, card, biểu đồ.
5. Workspace thật dùng api (src/adapters/platform.ts), useData/Load (workspace/shared.tsx) và useLiveUser (workspace/session.ts). Gallery demo giữ DataAdapter. Dữ liệu chỉ đi qua \`DataAdapter\` (src/adapters) và \`<Resource>\` (src/hooks/useResource.tsx). Không nhúng mảng dữ liệu trong component.
6. Viết xong, gọi \`uefui_review_code\` với mã vừa viết; sửa hết lỗi mức "error" và cân nhắc "warn".
7. Workspace mới: cập nhật bảng URL shared/navigation.js, route/menu workspace/Workspace.tsx và test roundtrip; giữ WebRouter ở root. Màn gallery mới dùng ROUTES/layouts.tsx và nhánh công khai thu-vien.`,

  setup: `## Thiết lập dự án
**Dự án mới (React + Vite + TypeScript):**
1. Gọi \`uefui_list_kit_files\`, rồi \`uefui_get_kit_file\` cho từng file trong \`package.json\`, \`tsconfig.json\`, \`vite.config.ts\`, \`index.html\`, \`src/**\` và ghi đúng đường dẫn.
2. \`npm install\` → \`npm run dev\` (mặc định dùng mock adapter, thuộc thư viện giao diện tham khảo).
3. Nối backend thật: \`VITE_DATA_SOURCE=http\`, \`VITE_API_BASE=/api/v1\` và sửa endpoint trong \`src/adapters/http.ts\` theo docs/13_api_and_interface_contracts.md (endpoint nghiệp vụ hiện là PROPOSED).

**Dự án React có sẵn (Next.js, CRA…):** chép \`src/styles/tokens.css\`, \`src/styles/ui.css\`, \`src/ui/*\`, \`src/domain/*\`, \`src/adapters/*\`, \`src/hooks/*\`. Import \`ui.css\` một lần ở root. Component dùng \`react-router-dom\` (\`Link\`); với Next.js thay \`Link\` bằng \`next/link\` (prop \`to\` → \`href\`) trong AppShell, Basics, Charts.

Bản kit có shared/navigation.js tại shared/; lấy cả shared khi dựng lại kit. WebRouter dùng bảng này, không thêm BrowserRouter lồng. Vite chỉ allow thư mục frontend/shared, không mở backend.

Phụ thuộc runtime: react ≥ 18, react-dom, react-router-dom. Không cần thư viện UI hay chart nào khác.`,

  visual: `Workspace theo docs/50: dùng token/workspace-visual.css, card heading/meta rõ, khoảng cách 18–32px theo viewport, welcome Tổng quan nền nhạt và BrandMark SVG riêng; giữ font tiếng Việt, màu trạng thái và một header theo docs/49. Không nhập ảnh/font từ mẫu hay thêm công tắc thiết bị gia đình.

Tổng quan theo docs/45: báo cáo ngày theo role, kỳ/chỉ số, biểu đồ tương tác và CSV; giữ ChartPanel, không suy ngày hoàn thành từ updated_at hoặc phơi anonymous responses/điểm chưa công bố.

Thông báo workspace theo docs/44: HeaderNotifications mở hộp chuông; trang danh sách/nội dung có deep-link notice, bộ lọc ẩn/hiện và mobile một khung. Chỉ dùng nội dung đã lưu, read-all theo mốc readThrough; không thay kênh email.

## Phong cách
- Professional academic SaaS: nền sáng mát \`--pd-bg\`, xanh blueprint \`--pd-primary\` cho hành động chính, hổ phách \`--pd-accent\` chỉ cho "hôm nay"/bước hiện tại/focus.
- Mỗi trang có tiêu đề và một hành động chính. Workspace thật dùng các khung Card có tiêu đề rõ, nền sáng, tránh lồng nhiều hộp; Hero xanh chỉ dành cho màn giới thiệu/gallery có lộ trình (\`RouteStepper\`). Mọi thứ khác tiết chế.
- Font Be Vietnam Pro (\`--pd-font\`), cỡ: tiêu đề trang 28/800, tiêu đề khối 17/700, thân 14.5, chú thích 13. Số dùng tabular-nums.
- Bo góc theo cấp: hero 24, card 18–20, nút/ô nhập 12, chip tròn.
- Bóng chỉ cho lớp nổi (drawer, dialog). Card dùng viền \`--pd-border\`.
- CHỈ dùng biến trong tokens.css (\`var(--pd-…)\`) hoặc class trong ui.css. Không mã hex rời, không gradient trang trí, không emoji, không chữ IN HOA làm nhãn.
- Không dùng/không vẽ logo UEF khi chưa có asset chính thức — dùng wordmark "Project Design" + ô "PD".`,

  layout: `## Bố cục
- Mọi trang trong \`AppShell\` (qua \`StudentShell\`/\`LecturerShell\`/\`AdminShell\`): thanh bên (học phần, menu theo vai trò, người dùng) + thanh trên (tìm kiếm hoặc breadcrumb, thông báo) + nội dung tối đa 1260px.
- Trang nộp bài docs/43 tách /bai-nop/giang-vien/:milestoneId và /bai-nop/nhom/:taskId. Có yêu cầu/tài liệu, bảng trạng thái, bản soạn SQL riêng, nộp có xác nhận, tệp và lịch sử/phản hồi. Chỉ xóa draft; submitted giữ nguyên và revision mới sau trả sửa. Mobile nhãn–giá trị xếp dọc, không tràn tên tệp.
- Header workspace hiện hành có Danh mục, Gần đây theo user-role, hồ sơ/bảo mật/tệp cá nhân, hub báo cáo/điểm và cảnh báo sớm. Không tạo liên kết ngoài quyền. Dropdown đóng theo focus/Escape/route, mobile không tràn. Nguồn docs/42.
- Workspace thật: menu chia nhóm chức năng theo role, nút thu gọn/mở rộng trên desktop và drawer trên mobile. Tìm kiếm/bộ lọc/công cụ phụ mở bằng nút có aria-expanded; phần lọc chính của danh sách nhiệm vụ vẫn luôn thấy.
- Bảo mật tài khoản: đổi mật khẩu mở theo nhu cầu, khôi phục qua email xác minh; mật khẩu tạm che mặc định, chỉ hiển thị một lần. Khi mustChangePassword, chỉ mở màn đổi mật khẩu; không dựng menu nghiệp vụ. Policy công khai có mục lục và version từ shared/privacy-policy.js. Quản trị Gửi thư dùng MailAdministration: sender riêng với recipient, mật khẩu SMTP không trả lại, verify/gửi thử/history; giữ bộ lọc/cấu hình phụ đóng mặc định. Nguồn docs/38.
- Mọi role thật (student/lecturer/expert/admin) dùng chung bố cục; ModuleSections cho màn dài, LocalCollection chỉ với mảng đầy đủ. Giữ form khi đổi mục/đóng ToolsPanel; nội dung chưa mở tải theo nhu cầu. Không suy quyền từ mục hiển thị. Nguồn docs/34.
- Danh mục học kỳ/học phần: danh sách + KPI + bảng phân trang; FilterPanel đóng mặc định, cơ bản/nâng cao và chip điều kiện; thêm/sửa ở route riêng, chi tiết chia Card thông tin/ghi danh/lịch sử/vòng đời. Form không mặc định trọng số học thuật.
- Workspace có menu ngang từ cùng nav đã được cấp, cuộn trên mobile; tổng quan student dùng WorkCenter (docs/40), checklist cá nhân chỉ là các bước hỗ trợ, không tính điểm/tiến độ. AI cục bộ cần người dùng duyệt trước lưu.
- Tin nhắn: danh sách nhóm bên trái, hội thoại giữa, bảng tin/tìm kiếm mở khi cần; mobile xem từng khung, composer luôn trong hội thoại. Form bình chọn hai cột chủ đề/phương án và thời hạn/switch, mobile một cột; trợ lý AI thu gọn và người tạo duyệt trước đăng (docs/39). General không giao việc; Leader/Topic/Work đúng state. Ẩn danh tính phiếu với thành viên không là khảo sát ẩn danh.
- Hồ sơ cá nhân: khung ảnh/tóm tắt, các phần thông tin cơ bản, học tập/công tác, liên hệ/giới thiệu. Chỉ sửa người đang đăng nhập; email và role chỉ đọc; ảnh private đã Clean.
- Dashboard: Hero hoặc PageHeader → hàng 4 KpiCard (\`pd-grid\`, --pd-min 220px) → 2 biểu đồ (--pd-min 440px) → hàng danh sách/hành động (--pd-min 340–360px).
- Màn thao tác: \`pd-split\` = cột chính + cột phụ 300–420px (tóm tắt điều kiện + nút chính, hoặc drawer chi tiết).
- Lưới dùng \`repeat(auto-fit, minmax(min(X,100%),1fr))\` để tự xuống 1 cột trên điện thoại. Bảng rộng/kanban bọc trong vùng cuộn ngang.
- Mobile-first cho khảo sát, chi tiết task, thông báo: nút ≥ 44px (khảo sát ≥ 56px), một câu hỏi mỗi màn.`,

  copy: `## Chữ trên giao diện (tiếng Việt)
- Ít chữ: mỗi khối tối đa 1 câu hướng dẫn. Không đoạn giải thích chính sách trên màn hình.
- Nút nói rõ việc sẽ xảy ra và giữ nguyên tên trong cả luồng: "Gửi đăng ký" → toast "Đã gửi đăng ký". Không "Submit", "OK", "Xác nhận" chung chung khi có tên cụ thể hơn.
- Nhãn trạng thái lấy từ \`src/domain/status.ts\` (vd TASK_STATUS.REVIEW = "Chờ duyệt"). Không tự đặt tên khác.
- Điểm chưa có chính sách: chip "Chưa chốt" hoặc "Chưa cấu hình" + tối đa 1 câu (\`PolicyNote\`).
- Lỗi nói chuyện gì xảy ra và cách xử lý, không xin lỗi: "Dữ liệu vừa thay đổi. Tải lại rồi gửi lại."
- Trống là lời mời hành động: "Chưa có báo cáo nào" + nút "Tạo bản nháp".
- Ngày dạng 04/11, 04/11/2026; thời hạn tương đối "Còn 2 ngày", "Trễ 2 ngày".`,

  accessibility: `## Truy cập (mục tiêu WCAG AA — chưa audit, không tuyên bố đạt)
- Dùng phần tử thật: \`<button>\`, \`<a>\`/\`Link\`, \`<input>\` + \`<label>\`. Không \`onClick\` trên div/span/li.
- Nút chỉ có icon phải có \`aria-label\`. Icon trang trí \`aria-hidden\` (component Icon tự làm).
- Lỗi form gắn với ô qua \`aria-invalid\` + \`aria-describedby\` (dùng \`ReasonField\`). Banner lỗi role="alert", trạng thái role="status".
- Trạng thái không chỉ bằng màu: chip luôn có chữ; biểu đồ có chú giải + aria-label tóm tắt số liệu.
- Focus thấy rõ (outline hổ phách 3px, có sẵn trong ui.css). Dialog: focus vào nút an toàn, Esc để đóng (\`ConfirmDialog\`).
- Tôn trọng prefers-reduced-motion (đã có trong ui.css). Không chuyển động trang trí.`,

  data_honesty: `## Trung thực dữ liệu & an toàn
- KHÔNG tự đặt/tính: công thức điểm, trọng số, thang, làm tròn, ngưỡng. Chưa có công thức → \`NotConfigured\` / chip "Chưa cấu hình". Không hiện điểm giả.
- Kết quả nhóm KHÔNG phải trung bình kết quả cá nhân. Đóng góp cá nhân "Chưa cấu hình" cho tới khi có chính sách.
- Không hiển thị mật khẩu đang dùng hoặc nhúng password mẫu/token/SMTP secret trong bundle. Roster Word vẫn là mẫu; email có hậu tố thật không chứng minh quyền sở hữu. Capture SMTP không là giao thư Gmail/UEF.
- Cảnh báo sớm docs/42: baseline tuyến tính từ startsAt/dueAt và tiến độ tự báo, thiếu ngày bắt đầu không suy đoán; expected/actual là hai đại lượng riêng có tên. Cho phép % cho hai giá trị này, không dùng cho điểm/đóng góp. Không nhận là ML đã huấn luyện hoặc xác suất.
- Không dùng một % chung cho các khái niệm khác nhau. Hoàn thành nhiệm vụ = số task DONE / task hiệu lực (đếm, không %), tiến độ lịch = mốc đạt / mốc đến hạn.
- Thao tác ghi chỉ báo thành công sau khi adapter trả về. Mock trả \`mock: true\` → câu thông báo phải nói chưa lưu vào hồ sơ.
- Dữ liệu gallery demo chỉ nằm trong \`src/adapters/mock.ts\` (PD-DEMO, TOP-DEMO, GRP-DEMO, student-demo-*), màn hình thư viện hiển thị \`DemoBadge\` với chữ "Giao diện tham khảo". Không viết cứng tên, id, nhóm, nội dung mẫu hay bản nháp trong màn hình.
- Người đang đăng nhập lấy qua \`useViewer()\` (src/hooks/useViewer.ts → \`adapter.getViewer()\`), không hardcode id/tên người dùng.
- Bộ mẫu SQL được chủ dự án yêu cầu ngày 20/11/2026 nằm ở backend-dotnet/src/ProjectDesign.Api/Demo và chạy qua CLI demo:seed với database/allow-dev rõ ràng; workspace vẫn dùng api/useData và không hiện banner phân loại tài khoản theo yêu cầu ngày 23/11/2026 (docs/41). Không tự seed khi khởi động server; mật khẩu sinh cục bộ và không vào Git.
- Không hiển thị/log: token, mật khẩu, storage key, bucket/URL công khai, stack trace, danh tính người trả lời khảo sát ẩn danh, điểm chưa công bố.
- 403 không tiết lộ tài nguyên có tồn tại; 409 yêu cầu tải lại, không tự gửi lại.`,

  charts: `## Biểu đồ (component trong src/ui/Charts.tsx)
- Chọn dạng theo việc: phần của tổng → \`StackedBar\`; so sánh theo kỳ → \`ColumnChart\`; so sánh theo đối tượng (nhóm, vai trò) → \`HBarList\`; xu hướng nhiều điểm → \`LineChart\`; một tỉ lệ có nghĩa → \`ProgressRing\`; ngưỡng tối thiểu/tối đa → \`Meter\`. Một con số → \`KpiCard\`, không vẽ chart.
- Màu theo vai trò, đã kiểm tra mù màu theo đúng thứ tự: Hoàn thành \`--pd-chart-done\`, Chờ duyệt \`--pd-chart-review\`, Đang làm \`--pd-chart-progress\`, Bị chặn \`--pd-chart-blocked\`, Chưa bắt đầu \`--pd-chart-todo\` (\`TASK_CHART_GROUPS\`). Một chuỗi số liệu dùng \`--pd-chart-series\`. Kỳ đang diễn ra dùng \`--pd-chart-current\`.
- Một trục duy nhất; không biểu đồ hai trục; không quá 5 nhóm màu (gộp vào "Khác").
- Workspace dùng ChartPanel: vòng khuyên/tròn/thanh tỷ trọng cho phần của tổng; thanh/cột cho so sánh, đường/miền cho chuỗi thời gian. Có nút đổi dạng và mở bảng số liệu; dữ liệu rỗng, không hợp lệ hoặc protected có trạng thái riêng. Câu hỏi nhiều lựa chọn và vai trò giao nhau chỉ dùng thanh/cột.
- Hiệu ứng vào khung/công cụ trong 160–200 ms; không đổi số liệu để tạo hiệu ứng; tôn trọng prefers-reduced-motion.
- Luôn có tiêu đề nói rõ đo cái gì + đơn vị ("Số task xong / tổng"). Chữ dùng màu chữ, không dùng màu chuỗi.
- Không vẽ biểu đồ cho điểm/kết quả khi chưa có công thức được duyệt.`,

  states: `## Trạng thái bắt buộc ở mọi màn chính
- Đang tải: \`Skeleton\` theo bố cục (tự có khi dùng \`<Resource>\`).
- Lỗi: \`ErrorState\` theo \`ApiError.kind\`: unauthenticated(401), forbidden(403), not-found(404), conflict(409), invalid(400/422), server(500), network.
- Trống: \`EmptyState\` + hành động tiếp theo (chỉ khi người xem có quyền).
- Thành công/kết quả thao tác: \`Banner\` hoặc \`Toast\` nêu trạng thái mới.
- Hành động quan trọng (chốt, từ chối, hủy, vô hiệu hóa, gửi bản không sửa được) → \`ConfirmDialog\`. Hành động cần lý do → \`ReasonField\` bắt buộc.
- Bản đã gửi/đã duyệt/đã chốt: chỉ đọc + nút "Tạo bản sửa đổi"/"Mở lại" (kèm lý do).`,

  roles: `## Vai trò & phạm vi
- Vai trò hệ thống: student, lecturer, expert, admin. Evaluator chỉ còn trong gallery demo. Một người có thể nhiều vai trò; nút đổi vai trò chỉ hiện khi có ≥ 2 vai trò (workspace dùng RoleSwitcher, gallery dùng ShellUser.canSwitchRole). Role trên URL/HTTP/Socket chỉ thu hẹp role đã cấp; auth/me trả đủ role.
- Trưởng nhóm là vai trò theo membership của MỘT nhóm, không phải vai trò hệ thống.
- Menu thật theo role trong workspace/Workspace.tsx; backend quyết định scope. Menu StudentShell/LecturerShell là gallery cũ.
- Mọi dữ liệu lọc theo vai trò + phạm vi tài nguyên (học phần, nhóm, phân công, chủ sở hữu). Ẩn nút ở frontend chỉ hỗ trợ UX, máy chủ vẫn quyết định (403).
- Sinh viên chỉ thấy kết quả của mình/nhóm mình khi đã công bố; giảng viên chỉ thấy học phần được phân công.`,
};

export function guidelinesMarkdown(topic: GuidelineTopic | "all"): string {
  if (topic !== "all")
    return `# UEF Project Design — nguyên tắc: ${topic}\n\n${GUIDELINES[topic]}`;
  return [
    "# UEF Project Design — nguyên tắc sinh UI",
    ...GUIDELINE_TOPICS.map((t) => GUIDELINES[t]),
  ].join("\n\n");
}

export const SERVER_INSTRUCTIONS = `MCP này là nguồn chuẩn để sinh giao diện React cho "UEF Project Design Management System" (quản lý đề tài, nhóm, kế hoạch, nhiệm vụ, báo cáo, khảo sát, đánh giá, kết quả).
Trước khi viết UI: gọi uefui_get_guidelines một lần, rồi uefui_get_screen cho màn gần nhất, uefui_get_business_rules cho khu vực liên quan.
Luôn dùng tokens (var(--pd-*)), class pd-* và component trong kit thay vì tự vẽ. Dữ liệu chỉ qua DataAdapter. Không tự đặt công thức điểm hay quy định học vụ.
Viết xong gọi uefui_review_code để kiểm tra trước khi bàn giao. Dự án mới: lấy toàn bộ kit qua uefui_list_kit_files + uefui_get_kit_file.`;
