# 70 — Project Design Studio: chiều sâu tương tác và ảnh học thuật (29/12/2026)

Phạm vi đợt này: **chỉ frontend**. Không thay đổi backend ASP.NET Core, SQL,
schema, migration, endpoint, payload, mã lỗi, cookie, session, Socket.IO,
adapter/contract, quyền hay URL nghiệp vụ. Các thay đổi backend đang có trong
worktree của chủ dự án được giữ nguyên, không gom vào đợt này.

## Hướng thị giác

- Giữ Motion Kit v3 + Prism Studio + token `--pd-*` hiện có; không tạo hệ
  giao diện trùng lặp, không thêm dependency.
- Nền sáng dịu, bề mặt phân lớp; điểm nhấn theo vai trò/phân hệ qua
  `data-role`/`data-module` như hiện hành.
- Điểm nhấn chiều sâu tập trung ở đăng nhập, khối chào tổng quan, thẻ KPI/thẻ
  chỉ số và nhân vật AI. Bảng, form, báo cáo dài, chat và lịch toàn màn hình
  giữ ổn định, không tilt, không transform tổ tiên `fixed`.

## Bảng kiểm màn hình

| Nhóm màn | Kiểm kê | Đợt này |
|---|---|---|
| Khung ứng dụng (một header, sidebar) | `AppShell` dùng chung 4 role; sidebar thu gọn có tooltip `title`, drawer mobile có focus trap/Escape đã có | Giữ nguyên; tương tác con trỏ dùng chung qua `usePrismInteraction` |
| Đăng nhập người dùng / quản trị | Hai cổng, `portal` gửi backend như cũ | Thêm `StudioPhoto` ảnh thật phân lớp ở cột giới thiệu; form giữ nguyên hành vi |
| Tổng quan 4 role | Hero chào + `OverviewReports` + WorkCenter/AcademicDashboard theo quyền | Thêm ảnh brainstorm ở khối chào (ẩn ≤760px); KPI/metric nhận tilt nhẹ |
| Học vụ, nhóm, đề tài, nhiệm vụ, lịch | Dùng `ModuleSections`, `FilterPanel`, card/bảng hiện có | Giữ nguyên nghiệp vụ; chỉ hưởng token/tilt ở thẻ `KpiCard` |
| Bài nộp | Draft khác Submitted bằng viền/nền theo trạng thái thật (đợt Motion Kit) | Giữ nguyên |
| Chat | Khung rộng, composer trong viewport, phóng to toàn màn hình | Không transform tổ tiên; giữ nguyên |
| Lịch phóng to | Đủ 24 giờ, `position: fixed`, khôi phục khi thu nhỏ | Giữ nguyên |
| Khảo sát, chuyên gia, quản trị, thông báo, AI | Card/list/detail hiện có, trợ lý nổi góc phải | Mascot nhận ánh nhìn ≤2px ở trạng thái idle khi có chuột thật |

Trạng thái loading/rỗng/lỗi/hết quyền/chỉ đọc tiếp tục do các màn hiện tại
quản lý (`Skeleton`, `EmptyState`, `ErrorState`, `Banner`); đợt này không đổi
nguồn dữ liệu hay cách tổng hợp số liệu.

## Tương tác chiều sâu

- Token mới trong `tokens.css`: `--pd-depth-shift`, `--pd-depth-shift-sm`,
  `--pd-tilt-max`, `--pd-gaze-max`, `--pd-dur-press`, `--pd-photo-scrim`,
  `--pd-photo-frame-shadow`.
- `usePrismInteraction` (một listener uỷ quyền/shell, `requestAnimationFrame`,
  không `setState` khi di chuột): đặt `--pd-pointer-x/y` cho spotlight,
  `--pd-tilt-x/y` tối đa khoảng 1.75deg cho `.pd-tilt`/`.overview-metric`,
  và `--pd-gaze-x/y` tối đa 2px cho nút trợ lý nổi. Dọn property khi rời phần
  tử và khi unmount; chỉ chạy với `pointer: fine` + `hover: hover`.
- `StudioPhoto`: ảnh lớp sau dịch tối đa 5px, lớp phủ ngược hướng 2px, chú
  thích lớp trước dịch 5px; parallax cục bộ bằng rAF + custom property.
- Mascot AI: đồng tử ở trạng thái `idle` nhìn theo con trỏ trong biên độ
  nhỏ; `thinking`/`alert`/`speaking`/`happy` giữ hành vi cũ, không giả vờ
  đang nghe/nhìn/phân tích khi ứng dụng không thực hiện.
- Mọi hiệu ứng tắt hoàn toàn khi `prefers-reduced-motion: reduce`; có quy tắc
  cơ bản cho `forced-colors`.

## Danh mục ảnh

| File | Trang nguồn | Tác giả | Giấy phép | Ngày kiểm tra | Vị trí dùng |
|---|---|---|---|---|---|
| `frontend/src/assets/studio/team-table-800.webp`, `team-table-1600.webp` | https://www.pexels.com/photo/college-students-sitting-at-a-table-near-a-blackboard-6913236/ | Chưa xác định được từ trang ảnh trong phiên này (Pexels trả 403 với máy chủ kiểm tra); không suy đoán | Pexels License: tải và dùng miễn phí trên website/ứng dụng, không cần ghi công, được chỉnh sửa — https://www.pexels.com/license/ (đã đọc trực tiếp 29/12/2026) | 29/12/2026 | Cột giới thiệu hai cổng đăng nhập |
| `frontend/src/assets/studio/brainstorm-800.webp`, `brainstorm-1600.webp` | https://www.pexels.com/photo/photo-of-students-brainstorming-6684443/ | Chưa xác định được từ trang ảnh trong phiên này; không suy đoán | Pexels License như trên | 29/12/2026 | Khối chào tổng quan |

Ghi chú trung thực:

- Chỉ đóng gói 2 ảnh trên; ảnh `students-discussion` tải xem trước không đưa
  vào ứng dụng.
- Ảnh trên website UEF chỉ dùng tham khảo bối cảnh, không đóng gói vì chưa có
  căn cứ cho phép rõ ràng.
- Không gán danh tính “sinh viên UEF/giảng viên UEF” cho người trong ảnh
  stock; alt mô tả hoạt động, caption không nêu danh tính.
- Ảnh WebP, `srcset` 800w/1600w, `sizes` theo biến thể, khung giữ tỷ lệ ổn
  định (`aspect-ratio`), ảnh lỗi có fallback ẩn ảnh và giữ nền/chú thích.
  Ảnh đăng nhập `loading="eager"` (đầu trang quan trọng), ảnh tổng quan
  `lazy`.
- Tổng dung lượng 4 file WebP khoảng 198 KB.

## Đề xuất ngoài phạm vi (chưa làm vì cần API/quyền mới)

- Lọc ảnh theo lớp học phần thật của người dùng (cần API trả ảnh lớp) —
  không tự sinh số liệu hay gắn ảnh stock làm hồ sơ thật.
- Bộ lọc ảnh động theo tiến độ nhóm.
- Fine-tune/RAG AI: không thuộc đợt frontend này.

## Kiểm chứng

Xem kết quả chạy thực tế ở mục bàn giao của phiên làm việc: architecture,
frontend typecheck+test, build frontend, MCP review và browser desktop/mobile.
Không thay đổi nào ở backend được xác nhận bằng diff kèm theo.

## Nâng cấp Interactive Studio — header/footer/cảnh lớp (29/12/2026, đợt tiếp nối)

Chỉ sửa lớp trình bày frontend dùng chung (`AppShell`, `StudioPhoto`, token
`--pd-*`, stylesheet shell/header/prism/footer). Không đổi URL, quyền, API,
payload, cookie, session, Socket.IO hay nghiệp vụ; không thêm dependency.

### Header workspace (`AppShell` + `workspace-header.css`)

- Một header chính sticky, chiều cao ổn định qua token `--pd-header-height: 72px`
  trên cả biến thể thường và `--single`; không thêm thanh vai trò/thanh nghiệp vụ thứ hai.
- Cụm công cụ bên phải được gom trong `.pd-topbar__actions` (đồng hồ, theme,
  tin nhắn/thông báo, hồ sơ theo cơ chế hiện có) — kích thước vùng bấm tối thiểu
  `--pd-hit`, khoảng cách thống nhất, hover nâng nhẹ và nhấn lún nhẹ.
- `headerScrolled` (scroll listener thụ động) chỉ đổi lớp `.pd-topbar--scrolled`:
  nền/bóng đậm hơn khi cuộn, chiều cao không đổi nên không nhảy bố cục.
- Popover/menu hiện có (`HeaderPopover`, thông báo, tìm kiếm) giữ nguyên cơ chế
  đóng bằng Escape/click ngoài/trả focus trong `header-menu.tsx`; chỉ nâng chuyển
  động mở từ điểm neo bằng `opacity + translateY + scale` khoảng 220ms với
  `transform-origin` theo phía neo. Badge vẫn lấy số liệu thật như cũ.
- Mobile: panel không vượt `100vw`, chip trang trí phụ trên ảnh bị ẩn ở màn nhỏ.

### Footer (`AppFooter` + `shell-layout.css` + `ui.css`)

- Footer nằm trong luồng `.pd-main` sau `<main>`; `.pd-content` dùng `flex: 1 0 auto`
  nên trang ngắn footer chạm cuối cửa sổ, trang dài footer nằm sau nội dung,
  không `position: fixed` và không che form/chat.
  Chế độ chat toàn màn hình tiếp tục tự ẩn footer như hiện hành.
- Bề mặtfooter tách khỏi nội dung bằng nền `--pd-footer-surface`, đường biên trên
  và dải nhấn gradient `--pd-footer-accent` 3px ở mép trên; cấu trúc 4 tầng và
  nội dung động theo `TenantFooterConfig` (liên kết thật, email hỗ trợ, MXH,
  bản quyền, lựa chọn sáng/tối) giữ nguyên.
- Liên kết có trạng thái hover (dịch nhẹ) và `:focus-visible` rõ ràng;
  tôn trọng `prefers-reduced-motion`.

### Cảnh ảnh nhiều lớp (`StudioPhoto` + `prism.css`)

- Ảnh thật (lớp sau) + scrim (lớp giữa) + hai chip nổi “Ý tưởng dự án” /
  “Ghi chú nhóm” và chú thích (lớp trước). Chuỗi xuất hiện: ảnh → chip → chú thích
  với độ trễ ngắn (520/180/300ms), không chặn thao tác.
- Parallax cục bộ bằng `requestAnimationFrame` + CSS variable trên chính khối ảnh
  (không `setState`, không nghiêng form đăng nhập): ảnh dịch tối đa 5px, chip
  poster dịch ngược theo `--pd-depth-shift`, chip ghi chú dịch ngược hướng.
  Chỉ chạy với chuột thật (`hover: hover`, `pointer: fine`) và tự tắt khi
  `prefers-reduced-motion: reduce` (kể cả vòng JS trong `StudioPhoto`).
- Thẻ KPI/metric giữ tilt giới hạn (tối đa khoảng 1.75deg qua
  `usePrismInteraction`) như đợt trước; không áp lên bảng/form/chat/lịch.

### Bảng bàn giao và bằng chứng kiểm chứng

| Thành phần | Thay đổi thị giác | Trigger tương tác | Bằng chứng kiểm tra |
|---|---|---|---|
| Header workspace | Chiều cao 72px ổn định, nền kính/đường biên/bóng theo trạng thái cuộn, cụm công cụ gom vùng | Cuộn trang; hover/nhấn nút; mở popover tài khoản–thông báo–tìm kiếm | Code `AppShell` (`.pd-topbar--scrolled`, `.pd-topbar__actions`) + CSS token; build/typecheck đạt. Chưa đo trực tiếp trên workspace đã đăng nhập vì phiên trình duyệt hiện tại chưa có tài khoản đăng nhập (xem giới hạn dưới) |
| Footer học vụ | Dải nhấn trên cùng, nền `--pd-footer-surface`, bám cuối trang ngắn qua flex của `.pd-main` | Trang ngắn/dài; hover/focus liên kết | CSS `ui.css` (`.pd-content { flex: 1 0 auto }`) + `shell-layout.css`; typecheck/test/build đạt |
| Cảnh đăng nhập | Ảnh thật + scrim + 2 chip nổi + chú thích theo lớp sâu | Di chuyển con trỏ trong khối ảnh | Trình duyệt (preview 4173): ảnh dịch từ `matrix(1.06,…,0,0)` sang `matrix(1.06,…,3.5,-3.0)` sau pointermove, biến `--pd-depth-x/y = 0.700/-0.600`, đủ 2 chip |
| Thẻ KPI/metric | Tilt/phản sáng giới hạn trong thẻ | Hover chuột thật trên thẻ | `usePrismInteraction` (rAF, tối đa ~1.75deg) + kiểm tra reduced-motion bên dưới |
| Mascot AI | Đồng tử idle nhìn theo con trỏ trong biên 2px | Di chuyển con trỏ quanh vùng trợ lý | CSS `ai-mascot.css` + hook dùng chung; không đổi năng lực AI |
| Responsive | Mobile gọn, panel không tràn, chip phụ ẩn | 360/390/768/1440px | Đo trực tiếp trên trình duyệt: `overflowX=false` ở cả 360px, 390px, 768px, 1440px (kèm ảnh chụp 879px và 390px) |
| Reduced motion | Tắt toàn bộ animation/transition của cảnh ảnh | Emulation `prefers-reduced-motion: reduce` | Đo trực tiếp: `imgTransform=none`, `imgAnim=none`, `chipAnim=none` |

Kết quả lệnh kiểm chứng trong phiên:

- `npm run check:architecture` — đạt (197 tệp nguồn, không vòng import).
- `npm run check:frontend` — đạt (typecheck + 63/63 test frontend).
- `npm run build:frontend` — đạt (284 module; ảnh WebP 800w/1600w được đóng gói).
- `npm run check:mcp` — 0 lỗi, 27 cảnh báo có từ trước (không phát sinh mới
  thuộc lớp header/footer/cảnh ảnh ngoài các cảnh báo `uppercase` cũ ở footer).

Giới hạn kiểm chứng trung thực:

- Phiên trình duyệt kiểm chứng chưa đăng nhập nên chưa chụp/đo được header–footer
  workspace đã xác thực; route gallery không dùng `AppShell` nên không thay thế
  được. Phần này cần một lượt đăng nhập bằng tài khoản cục bộ hợp lệ để chụp bổ sung.
- Không seed/reset DB, không tạo tài khoản, không gửi thư thật trong đợt này.
- Các thay đổi backend/`storage`/tài liệu tài khoản trong `git status` là thay đổi
  đang có của chủ dự án từ trước đợt này, được giữ nguyên và không nằm trong phạm vi sửa.

## Ảnh nền toàn màn hình + ambient (đợt bổ sung 29/12/2026)

Theo yêu cầu mục 5, đợt này bổ sung ảnh nền thật có lớp phủ kiểm soát tương phản:

| File | Nguồn | Giấy phép / ghi chú | Vị trí dùng |
|---|---|---|---|
| `frontend/src/assets/studio/uef-campus.webp` (553px, ~31 KB) | Ảnh tòa nhà UEF do chủ dự án gửi kèm (gstatic) ngày 29/12/2026 | Người dùng tự cung cấp để dùng trong dự án; không suy đoán tác giả | Nền đăng nhập mobile (≤760px) và lớp ambient workspace |
| `frontend/src/assets/studio/uef-campus-2x.webp` (~65 KB) | Cùng ảnh trên, phóng bằng lanczos + làm nét nhẹ khi chuyển WebP | Như trên | Nền đăng nhập desktop |
| `frontend/src/assets/studio/discussion-800/1600.webp` | Pexels 6340622 | Pexels License | Khối ảnh lớp trong trang đăng nhập (thay team-table) |
| `frontend/src/assets/studio/login-bg-1200/1920.webp` | Pexels 6913236 | Pexels License | Biến thể nền dự phòng (đã có trong assets, không còn là nền mặc định) |

- **Đăng nhập:** nền `fixed` toàn màn hình (`::before` của `.live-auth-portal`) gồm
  scrim gradient theo token `--pd-login-scrim` phủ trên ảnh tòa nhà UEF,
  `background-size: cover; background-position: center`, nền màu `--pd-bg` dự phòng
  khi ảnh tải chậm/lỗi; không dùng `background-attachment: fixed`. Form nằm trên
  thẻ kính đặc tương phản cao nên chữ trong form đạt tương phản; tiêu đề trên
  cột giới thiệu nằm trên thẻ đặc `--pd-welcome-background`, không đặt chữ trực
  tiếp lên ảnh mà không có lớp phủ.
- **Workspace (đủ 4 vai trò dùng chung `AppShell`):** lớp ambient `::before` của
  `.pd-shell` gồm ảnh tòa nhà UEF sau overlay trắng 90–94% theo token
  `--pd-ambient-overlay`; hero tổng quan dùng ảnh brainstorm sau `--pd-hero-overlay`
  82–94%. Card, bảng, biểu đồ, form và sidebar giữ nền đặc của token hiện có nên
  dữ liệu không bị rối; lớp ambient không nhận tương tác và tự tắt ở
  `forced-colors: active`.
- Ảnh ngoài màn hình đầu dùng `loading="lazy"` ở `StudioPhoto`
  (ảnh đăng nhập trong thẻ là `eager` vì nằm ở đầu trang); khung ảnh giữ
  `aspect-ratio` ổn định để tránh CLS.

Bằng chứng đợt này: `check:architecture`, `check:frontend` (63/63),
`build:frontend` đạt; trên trình duyệt preview 4173, nền đăng nhập thực đo là
`linear-gradient(...) , url(.../uef-campus-2x-*.webp)` với
`background-size: cover, cover`, không tràn ngang ở 879px, có ảnh chụp trang
đăng nhập với tòa nhà UEF sau lớp phủ. Phần workspace đã đăng nhập (ambient sau
card tổng quan) chưa chụp trực tiếp được vì phiên trình duyệt chưa đăng nhập —
giới hạn đã ghi ở trên, không suy đoán thành đã kiểm chứng.

## Đợt 1 — Từng màn hình nghiệp vụ: Tổng quan + Học vụ/Lớp/Nhóm/Đề tài (29/12/2026)

Yêu cầu đợt này: sửa trực tiếp từng màn hình của cả 4 vai trò, không chỉ đổi
khung chung. Chỉ sửa frontend; không sửa `backend-dotnet/`, không đổi API,
props/state/routing/tính toán, không thêm dependency. Các thay đổi backend có
sẵn trong worktree từ trước không thuộc đợt này.

### Danh sách kiểm kê file màn hình thật theo 9 phân hệ

1. **Tổng quan:** `features/overview/OverviewPage.tsx`,
   `workspace/overview-reports.tsx`, `workspace/academic-dashboard.tsx`,
   `workspace/work-center.tsx`, `workspace/progress-alerts.tsx`,
   `workspace/analytics.tsx`.
2. **Học vụ/Lớp/Nhóm/Đề tài:** `workspace/academics.tsx`,
   `workspace/subjects.tsx`, `workspace/academic-catalog*.tsx`,
   `workspace/academic-admin.tsx`, `workspace/course-workspace.tsx`,
   `workspace/course-flow.tsx`, `workspace/academic-group.tsx`,
   `workspace/groups.tsx`, `workspace/group-*.tsx`.
3. **Công việc/Lịch/Kế hoạch:** `workspace/tasks.tsx`,
   `workspace/task-calendar.tsx`, `workspace/task-checklist.tsx`.
4. **Báo cáo/Bài nộp:** `workspace/assignment-submission.tsx`,
   phần Báo cáo trong `workspace/academic-group.tsx`.
5. **Khảo sát/Bình chọn:** `workspace/surveys.tsx`, `workspace/polls.tsx`,
   `workspace/poll-composer.tsx`, `workspace/zalo-poll-card.tsx`.
6. **Yêu cầu chuyên gia:** `workspace/experts.tsx`.
7. **Chat/Thông báo:** `workspace/chat.tsx`, `workspace/chat-board.tsx`,
   `workspace/messenger.tsx`, `workspace/notifications.tsx`.
8. **Trợ lý AI:** `workspace/ai-assistant*.tsx`, `workspace/ai-workspace.tsx`,
   `features/ai/**`, `features/ai-interview/**`.
9. **Tài khoản/Quản trị:** `workspace/admin*.tsx`,
   `workspace/account-*.tsx`, `workspace/personal-profile.tsx`,
   `workspace/mail-settings.tsx`, `workspace/admin-monitoring.tsx`.

Đợt 1 chỉ làm phân hệ 1 và 2; các phân hệ 3–9 giữ nguyên cho các đợt sau.

### Thay đổi đã áp dụng

- `ui/Basics.tsx`: `PageHeader` nhận thêm `crumbs`/`kicker` (tương thích ngược,
  màn chưa truyền vẫn hiển thị như cũ); `KpiCard` nhận thêm `cta` khi là thẻ
  liên kết. Export `PageCrumb` qua `ui/index.ts`.
- `workspace/shared.tsx`: `Load` dùng skeleton theo khung màn hình;
  `Empty` có biểu tượng, vùng chữ và hành động tùy chọn nhưng vẫn nhận chuỗi
  cũ (`children`).
- `styles/screens-batch1.css` (mới, nạp trong `Workspace.tsx`): header màn
  hình có lớp bề mặt, breadcrumb/kicker, vùng hành động; thẻ bản ghi
  `.screen-record-card` + lưới thông tin `.screen-record-facts`; thanh tiến
  độ `.screen-progress`; bảng cuộn trong khung `.screen-table-wrap`;
  `.screen-empty`; lưới hai cột chi tiết `.course-detail-layout`;
  responsive 900px/640px và tắt chuyển động khi `prefers-reduced-motion`.
  Màu lấy từ token `--pd-*` sẵn có, không hex cứng.

| Route / Màn hình | File đã sửa | Thay đổi bố cục & thị giác cụ thể | Kiểm tra |
|---|---|---|---|
| `/lam-viec` Tổng quan (student/lecturer/expert/admin dùng chung một trang theo vai trò) | `features/overview/OverviewPage.tsx` | Hero có kicker theo vai trò, đúng 1 CTA chính + 1 nút phụ theo vai trò, hàng chip phạm vi; nền/ảnh hero giữ nguyên của đợt trước | typecheck + build đạt; overflow đo trên trình duyệt 360/768/1440px = false (trang đăng nhập, xem giới hạn) |
| `/lam-viec` Báo cáo tổng quan | `workspace/overview-reports.tsx` | Mỗi thẻ chỉ số thêm dòng trạng thái “Đang xem/Chạm để xem biểu đồ”; dữ liệu/API giữ nguyên | Như trên |
| `/lam-viec` Dashboard học vụ/quản trị/chuyên gia | `workspace/academic-dashboard.tsx` | KPI quản trị và chuyên gia thành thẻ liên kết có CTA, lưới `.screen-kpi-grid`; bảng tiến độ nhóm chuyển sang `.screen-table-wrap` có `caption`/`scope`; thẻ Xử lý yêu cầu có icon + ô số liệu + CTA | Như trên |
| `/lam-viec/hoc-vu` Học vụ + danh mục học phần | `workspace/academics.tsx`, `workspace/subjects.tsx` (`SubjectDirectory`) | PageHeader có breadcrumb/kicker/CTA ghi danh; thẻ học phần có icon, ô mã/số lớp và CTA chính; trạng thái rỗng có nút chuyển sang “lớp đang mở” | Như trên |
| `/lam-viec/hoc-vu/hoc-phan/:id` và quản trị học phần | `workspace/subjects.tsx` (`SubjectDetails`, `SubjectAdministration`, `SubjectForm`) | Header có breadcrumb + chip trạng thái danh mục; chi tiết gồm cột chính (thông tin học phần) + cột phụ (tiên quyết, vòng đời khi là admin) — bản trùng Điều kiện học trước/Vòng đời phía dưới đã gỡ; thẻ lớp có 4 ô thông tin và CTA đúng quyền (quản lý/mở lớp/xin ghi danh); danh sách quản trị có icon + breadcrumb; form sửa/thêm chỉ thêm header, field giữ nguyên | Như trên |
| `/lam-viec/hoc-vu/lop-hoc-phan/:id` | `workspace/academics.tsx` (`AcademicCoursePage`, `TopicCatalog`) | Header lớp có breadcrumb qua học phần, chip ngữ cảnh học kỳ, CTA “Nhóm trong lớp”; tab Tổng quan dùng `module-facts` + thẻ thành phần có icon/ghi chú; Danh mục đề tài dùng lưới thẻ có ô kỹ năng/sức chứa/công nghệ/vấn đề và thanh tiến độ sức chứa, nút AI/giảng viên giữ nguyên điều kiện | Như trên |
| `/lam-viec/hoc-vu` Lớp của tôi / Sinh viên / Nhóm trong lớp | `workspace/course-workspace.tsx` | Thẻ lớp có ô bắt đầu/kết thúc và CTA mở lớp; thẻ nhóm có ô đề tài + trạng thái duyệt và CTA hồ sơ; bảng sinh viên sang `.screen-table-wrap` có `caption`, giữ `thead/scope` cũ | Như trên |
| Lớp: Nhóm / Duyệt đề tài / Dự án | `workspace/course-flow.tsx` | Card có icon theo mục; thẻ nhóm có ô thông tin theo từng mục (bầu trưởng nhóm/đề tài/trạng thái duyệt/tiến độ nhiệm vụ + thanh tiến độ), CTA giữ đúng đích cũ theo `teacher` | Như trên |
| `/lam-viec/nhom` + `/lam-viec/nhom/tao-moi` + `/lam-viec/nhom/:id` | `workspace/groups.tsx` | Header có breadcrumb/kicker/CTA; thẻ nhóm có ô lớp/số thành viên từ `members` thật, thêm CTA phụ Hồ sơ nhóm (route cũ); lời mời thêm icon/meta; màn tạo nhóm thêm header ngữ cảnh, 3 thẻ bước giữ nguyên; workspace nhóm thay nút “Về lớp” rời thành CTA phụ trong header (route cũ) | Như trên |
| `/lam-viec/hoc-vu/nhom/:id` Hồ sơ nhóm | `workspace/academic-group.tsx` | Header có breadcrumb Học vụ → Lớp học phần → Nhóm, CTA phụ Lớp học phần + CTA chính Không gian nhóm khi là thành viên; các tab Kế hoạch/Đề tài/Báo cáo/Góp ý/Đóng góp/Điểm giữ nguyên | Như trên |
| Dùng chung | `ui/Basics.tsx`, `ui/index.ts`, `workspace/shared.tsx`, `workspace/Workspace.tsx`, `styles/screens-batch1.css` | PageHeader/KpiCard mở rộng tương thích ngược; loading skeleton và empty có minh họa + hành động; CSS màn hình đợt 1 tập trung một file, chỉ token `--pd-*` | `npm run check:frontend` đạt 63/63; `npm run build:frontend` đạt; đo overflow trình duyệt 360/768/1440px đều false |

Giới hạn kiểm chứng trung thực: phiên trình duyệt hiện tại chưa đăng nhập nên
route workspace chuyển về cổng đăng nhập; phép đo overflow ở 360/768/1440px
thực hiện trên trang đăng nhập đó (đủ để khẳng định CSS đợt 1 không tự gây
tràn ngang ở mức khung trang), chưa chụp được từng màn đã đăng nhập. Cần một
lượt đăng nhập cục bộ hợp lệ để chụp bổ sung các màn trên.

## Đợt 2 — Công việc/Lịch/Kế hoạch + Báo cáo/Bài nộp (29/12/2026)

Chỉ sửa frontend; giữ nguyên 100% API, payload, props/state, quyền, route,
điều kiện hiển thị nút và logic tính toán. Không sửa `backend-dotnet/`,
không thêm dependency.

| Route / Màn hình | File đã sửa | Thay đổi bố cục & thị giác cụ thể | Kiểm tra |
|---|---|---|---|
| `/lam-viec/nhiem-vu` Việc của tôi | `workspace/tasks.tsx` (`MyTasks`, `TaskList`) | PageHeader có breadcrumb/kicker/subtitle hướng hành động; KPI dùng `.screen-kpi-grid` với `sub`, `tone`, `subTone` đúng trạng thái thật (quá hạn chỉ đỏ khi > 0); mỗi nhiệm vụ là `.screen-record-card` có mô tả, chip trạng thái/quá hạn/ưu tiên, lưới ô Nhóm/Hạn/Người được giao/Tiến độ, thanh `.screen-progress`, CTA chính “Mở nhiệm vụ” + CTA phụ “Bài nộp & phản hồi”; `GroupTasks` có icon/meta | `check:frontend` 63/63; `build:frontend` đạt |
| `/lam-viec/nhiem-vu/:id` Chi tiết nhiệm vụ | `workspace/tasks.tsx` (`TaskBody`) | Header breadcrumb Việc của tôi → Nhóm → Nhiệm vụ; hàng KPI Hạn/Ưu tiên/Khối lượng/Yêu cầu sửa từ dữ liệu thật; thông tin nhiệm vụ chuyển sang lưới ô thông tin; thẻ từng assignee có chip Đã nhận/Chưa nộp, thanh tiến độ và `ProgressInsightCard` giữ nguyên; card xử lý/trao đổi có icon | Như trên |
| Lịch nhiệm vụ (trong Việc của tôi) | `workspace/task-calendar.tsx` | Card có icon calendar; trạng thái trống có tiêu đề “Khoảng thời gian trống” + gợi ý đổi tuần/ngày; logic compact/full 24h, phóng to toàn màn hình, lanes và `Escape` giữ nguyên | Như trên |
| Checklist cá nhân | `workspace/task-checklist.tsx` | Card có icon; thêm khối tiến độ `done/total · %`, ô Còn lại và thanh tiến độ; trạng thái trống có icon/tiêu đề/hướng dẫn Thêm bước/AI; mọi mutation checklist giữ nguyên | Như trên |
| Work Center trên Tổng quan | `workspace/work-center.tsx` | Card “Công việc cần làm” và “Công việc được ghim” có icon; mỗi việc là thẻ bản ghi có nhóm/hạn/trạng thái, CTA Mở nhiệm vụ + Ghim/Bỏ ghim; trạng thái trống có icon/tiêu đề/gợi ý chọn tab/mở rộng khoảng; API ghim và bộ lọc ngày giữ nguyên | Như trên |
| `/lam-viec/bai-nop/nhom/:taskId` và `/lam-viec/bai-nop/giang-vien/:milestoneId` | `workspace/assignment-submission.tsx` | PageHeader thêm kicker theo loại bài nộp; card Yêu cầu và tài liệu được giao thêm lưới ô Người giao/Lớp/Hạn/Trạng thái; các card Phần việc thành viên, Trạng thái bài nộp, Duyệt/Đánh giá, Lịch sử có icon/meta; draft/submit/review/history giữ nguyên luồng và điều kiện quyền | Như trên |
| Dùng chung | `workspace/shared.tsx` (`Empty`) | `Empty` nhận thêm `icon`/`title` tương thích ngược — màn cũ truyền chuỗi vẫn chạy; `Load` skeleton ở Đợt 1 tiếp tục dùng cho các màn Đợt 2 | Như trên |

Kết quả kiểm chứng Đợt 2 (chạy thật):

- `npm run check:frontend` — đạt: typecheck sạch, **63/63 test pass**.
- `npm run build:frontend` — đạt: 287 module, 0 lỗi (chỉ cảnh báo chunk >500kB có từ trước).
- Trình duyệt (CDP): không tràn ngang ở 360px (`scrollWidth=clientWidth=360`), 768px (753/753) và 1440px (1425/1425).

Giới hạn trung thực: phiên trình duyệt chưa đăng nhập cục bộ nên `/lam-viec/nhiem-vu`
chuyển về cổng đăng nhập; phép đo overflow thực hiện trên trang đăng nhập đó.
Chưa chụp được các màn đã đăng nhập có dữ liệu nhiệm vụ/bài nộp thật; cần
một lượt đăng nhập hợp lệ để bổ sung ảnh chụp từng màn Đợt 2.

## Đợt 3 — Khảo sát/Bình chọn + Yêu cầu chuyên gia (29/12/2026)

Chỉ sửa frontend; giữ nguyên 100% API, payload, props/state, quyền, route,
logic ẩn danh khảo sát, ngưỡng riêng tư, điều kiện đóng/chốt bình chọn và
luồng xử lý yêu cầu chuyên gia. Không sửa `backend-dotnet/`, không thêm
dependency. `poll-composer.tsx` không cần sửa cấu trúc (đã có editor hai cột,
AI gợi ý, switch nâng cao) — chỉ hưởng header/list/detail của `polls.tsx`.

| Route / Màn hình | File đã sửa | Thay đổi bố cục & thị giác cụ thể | Kiểm tra |
|---|---|---|---|
| `/lam-viec/khao-sat` Danh sách khảo sát | `workspace/surveys.tsx` (`Surveys`) | PageHeader có breadcrumb/kicker, subtitle nêu rõ ẩn danh chỉ xem thống kê; mỗi khảo sát là `.screen-record-card` có mô tả, chip trạng thái + chế độ ẩn danh/định danh, ô Phản hồi/Hạn, CTA chính “Quản lý khảo sát” + CTA phụ “Mở trang trả lời” (`publicSurveyPath` cũ); trạng thái trống có icon/tiêu đề + nút Tạo khảo sát | `check:frontend` 63/63; `build:frontend` đạt |
| `/lam-viec/khao-sat/moi`, `/lam-viec/khao-sat/:id/sua` Soạn khảo sát | `workspace/surveys.tsx` (`SurveyEditor`, `Editor`) | Header có breadcrumb/kicker, cảnh báo sau phát hành không sửa cấu trúc; card Thông tin và Câu hỏi có icon/meta, trạng thái chưa có câu hỏi có minh họa; form câu hỏi/phát hành giữ nguyên | Như trên |
| `/khao-sat-cong-khai/:slug` Trang trả lời công khai | `workspace/surveys.tsx` (`PublicSurvey`) | PageHeader có kicker theo chế độ; card Trả lời có lưới ô Chế độ/Hạn/Số câu/Đối tượng và ghi chú riêng tư; trạng thái cảm ơn có icon; luồng consent/submissionId giữ nguyên | Như trên |
| `/lam-viec/khao-sat/:id` Quản lý & thống kê | `workspace/surveys.tsx` (`SurveyDetail`) | Breadcrumb/kicker; hàng KPI Phản hồi/Chế độ/Hạn/Số câu từ dữ liệu thật; KPI thống kê theo lọc thêm “Ngưỡng công bố” và ghi chú khi ẩn danh không truy vết; các card phát hành/câu hỏi văn bản/phân bố ẩn danh có icon/meta và trạng thái trống “Chưa có phản hồi ẩn danh” | Như trên |
| Bình chọn của nhóm (tab Nhóm) | `workspace/polls.tsx` (`GroupPolls`) | Card có icon/meta; mỗi bình chọn là thẻ bản ghi có chip trạng thái/loại/ghim, ô Hạn/Số phương án/Cách chọn/Số người bỏ phiếu, CTA “Xem bình chọn”; trạng thái trống có minh họa; nút tạo với AI giữ điều kiện leader/Active cũ | Như trên |
| `/lam-viec/binh-chon/:id` Chi tiết bình chọn | `workspace/polls.tsx` (`PollBody`) | Breadcrumb Nhóm → Bình chọn nhóm → tiêu đề, kicker theo loại; hàng KPI Hạn/Số phương án/Phiếu của tôi (hiển thị nhãn phương án đã chọn)/Người bỏ phiếu; các card Bỏ phiếu/Kết quả/Thêm phương án/Người bỏ phiếu/Quyết định/Chốt phương án có icon/meta; vote/close/confirm và điều kiện hòa/thắng giữ nguyên | Như trên |
| `/lam-viec/chuyen-gia` Tìm chuyên gia | `workspace/experts.tsx` (`ExpertDirectory`) | PageHeader có breadcrumb/kicker; mỗi chuyên gia là thẻ bản ghi có avatar, ô Chức danh/Đơn vị, Lĩnh vực, Góp ý hoàn thành, Mức hữu ích, CTA “Xem hồ sơ và gửi yêu cầu”; trạng thái trống có minh họa; lọc/sort giữ nguyên | Như trên |
| `/lam-viec/chuyen-gia/:id` Hồ sơ chuyên gia | `workspace/experts.tsx` (`ExpertDetail`) | Breadcrumb/kicker, chip Đang tiếp nhận/Tạm ngừng từ `accepting` thật; hàng KPI Góp ý hoàn thành/Mức hữu ích/Lĩnh vực; card hồ sơ và yêu cầu mới có icon/meta; điều kiện gửi yêu cầu (student, khác chuyên gia, đang tiếp nhận) giữ nguyên | Như trên |
| `/lam-viec/ho-so` Hồ sơ chuyên gia của tôi | `workspace/experts.tsx` (`ExpertProfile`) | Header có breadcrumb/kicker/meta trong card; editor hồ sơ và các mutation giữ nguyên | Như trên |
| `/lam-viec/yeu-cau` Danh sách yêu cầu góp ý | `workspace/experts.tsx` (`Requests`) | Header có breadcrumb/kicker, tiêu đề đổi theo hộp đến/đi (“Yêu cầu được giao cho tôi” / “Yêu cầu góp ý của tôi”) nhưng `view`, filter, sort và route giữ nguyên; danh sách thẻ hiện có (người gửi/chuyên gia, lĩnh vực, hạn + đếm ngược, ngày gửi) được giữ nguyên, trạng thái trống có minh họa + CTA Tìm chuyên gia cho sinh viên | Như trên |
| `/lam-viec/yeu-cau/:id` Chi tiết yêu cầu | `workspace/experts.tsx` (`RequestDetail`/`RequestBody`) | Breadcrumb/kicker theo hình thức; thêm hàng KPI Người gửi (kèm phạm vi lớp/nhóm thật)/Chuyên gia/Hạn phản hồi (đỏ khi quá hạn chưa kết thúc, xanh khi hoàn thành)/Câu hỏi trọng tâm; phần Nội dung & xử lý, hồ sơ hai cột, phản hồi và lịch giữ nguyên | Như trên |

Kết quả kiểm chứng Đợt 3 (chạy thật):

- `npm run check:frontend` — đạt: typecheck sạch, **63/63 test pass**.
- `npm run build:frontend` — đạt: 287 module, 0 lỗi (chỉ cảnh báo chunk >500kB có từ trước).
- Trình duyệt (CDP): không tràn ngang ở 360px (`scrollWidth=clientWidth=360`), 768px (753/753) và 1440px (1425/1425).

Giới hạn trung thực: phiên trình duyệt chưa đăng nhập cục bộ nên các route
workspace chuyển về cổng đăng nhập; phép đo overflow thực hiện trên trang
đăng nhập đó. Chưa chụp được các màn đã đăng nhập có dữ liệu khảo sát/bình
chọn/chuyên gia thật; cần một lượt đăng nhập hợp lệ để bổ sung ảnh chụp.
