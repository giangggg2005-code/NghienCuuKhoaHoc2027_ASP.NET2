# Nâng cấp giao diện toàn diện — Motion Kit v3 (07/12/2026)

Tài liệu này ghi nhận việc áp dụng đặc tả `React_TS_UI_Motion_Kit_For_Codex-v3.docx`
(cùng với `Bang_do_giao_dien_ProjectDesign.docx`) vào giao diện hiện hành của dự án.

Nguyên tắc giữ nguyên: React 19 + Vite + TypeScript, 100% biến CSS `--pd-*`,
không thêm thư viện UI, không emoji, giữ URL trong `shared/navigation.js`,
mọi chuyển động tắt hoàn toàn khi `prefers-reduced-motion: reduce`.

## 1. Nền tảng token

`frontend/src/styles/tokens.css` — bổ sung nhóm token nâng cấp ở cuối `:root`:

| Nhóm | Token |
|---|---|
| Đổ bóng phân tầng | `--pd-shadow-xs/sm/md/lg/primary/violet/focus` |
| Kính mờ & họa tiết | `--pd-glass-surface`, `--pd-glass-border`, `--pd-glass-blur`, `--pd-blueprint-dot`, `--pd-sheen-gradient`, `--pd-hero-mesh`, `--pd-aurora-gradient`, `--pd-ring-gradient` |
| Đường cong & thời lượng | `--pd-ease-out`, `--pd-ease-spring`, `--pd-ease-soft`, `--pd-dur-fast/med/slow` |
| Màu nhân vật AI | `--pd-brand-violet-deep`, `--pd-brand-violet-dark`, `--pd-accent-soft` |

## 2. Motion engine

Tạo `frontend/src/styles/motion-interactive.css` (import từ `ui.css`) chứa các
lớp chuyển động tương tác, mọi màu đọc từ token:

| Lớp | Tác dụng |
|---|---|
| `.pd-btn-interactive` | Vệt sáng lướt qua nút + nhấn lún `scale(0.975)` |
| `.pd-card-spotlight` | Vệt sáng radial theo con trỏ (`--mx`/`--my`) + nâng thẻ |
| `.pd-segmented-track` / `.pd-segmented-indicator` | Nền tab trượt bằng CSS transform |
| `.pd-ring` / `.pd-ring-hover` | Viền conic-gradient xoay (kỹ thuật `@property --pd-ring-angle`) |
| `.pd-aurora` | Lớp sáng chuyển động phủ nền hero |
| `.pd-text-shimmer` | Chữ gradient chạy (`background-clip: text`) |
| `.pd-shimmer` | Vệt sáng skeleton |
| `.pd-blueprint-canvas` | Nền lưới kỹ thuật |
| `.pd-msg-enter` | Bong bóng chat nảy nhẹ |
| `.pd-step-current` | Vòng sóng lan ở bước hiện tại RouteStepper |
| `.pd-week-next` / `.pd-week-prev` | Trượt khi chuyển tuần lịch |
| `.pd-toast-progress` | Thanh tiến độ rút dần trên Toast |
| `.pd-fade-in` / `.pd-pop-in` / `.pd-bar-grow` | Trợ giúp chuyển động chung |

Cuối tệp có khối `@media (prefers-reduced-motion: reduce)` tắt toàn bộ
animation/transition và thay gradient chữ bằng màu đọc được.

## 3. Bộ UI kit (`frontend/src/ui/`)

- **Button / LinkButton** (`Basics.tsx`): thêm `pd-btn-interactive`, prop `loading`
  (vòng quay SVG 16px, khóa bấm kép, `aria-busy`).
- **KpiCard** (`Basics.tsx`): `pd-card-spotlight` + theo dõi con trỏ qua
  `trackSpotlight`; thêm thanh nhấn màu 3px trượt ra khi hover.
- **SegmentedTabs** (`Basics.tsx`): thanh nền trắng trượt đo bằng `offsetLeft`,
  hỗ trợ phím mũi tên Trái/Phải, `role="tablist"` đúng chuẩn.
- **FilterChips** (`Basics.tsx`): dấu tick SVG khi bật, badge đếm số nền đậm hơn,
  hỗ trợ phím mũi tên.
- **SuggestionChips** (`Basics.tsx`): pill có icon tia sáng, nổi nhẹ khi hover.
- **RouteStepper**: bước hiện tại có vòng sóng `pd-step-current`.
- **Podium**: hạng nhất dùng SVG vương miện, nền gradient, bóng nổi.
- **Charts**: thêm `AnimatedProgressRing` (vòng tiến độ có số phần trăm).
- **ToastStack**: thêm thanh tiến độ 3500ms ở mép dưới.
- **EmptyState**: nền `.pd-blueprint-canvas`, icon nổi lơ lửng.
- **Skeleton**: vệt sáng chạy ngang khớp hình dạng thẻ thật.
- **ConfirmDialog**: hộp thoại pop-in, backdrop blur.
- **AppShell**: sidebar chỉ báo dọc 3px, tooltip nổi khi thu gọn, topbar kính mờ,
  hỗ trợ phím tắt `Ctrl+K` và `/` để mở ô tìm kiếm.
- **Icon**: thêm `chevronLeft`, `chevronRight`.

## 4. Màn hình nghiệp vụ

| Màn | Thay đổi |
|---|---|
| Đăng nhập | Bố cục split-screen 45%/55%; cột trái trình bày giá trị dự án + họa tiết lưới; nút hiện/ẩn mật khẩu (`Icon` mắt, vùng chạm 44px) |
| Tổng quan | Hero `pd-aurora` + `--pd-hero-mesh`, 3 điểm nhấn giá trị, BrandMark nổi lơ lửng |
| Trợ lý AI | Tab dùng `SegmentedTabs` trượt; khung chat kính mờ + pop-in |
| Việc của tôi | Lịch tuần trượt `pd-week-next/prev`, nút Tuần trước/Hôm nay/Tuần sau có icon mũi tên |
| Học vụ | Thanh 8 mục cuộn ngang, nút nâng nhẹ khi hover |
| Bảng dữ liệu | `thead` dính, chữ in hoa tracking, hover dòng đổi nền, cột số `tabular-nums` căn phải |
| Biểu mẫu | Nhãn 13.5px đậm, viền đổi khi hover, quầng focus `--pd-shadow-focus`, lỗi trượt xuống |
| Kanban | Thẻ nhiệm vụ pop-in và nâng khi hover |

## 5. Nhân vật AI

Tách sang `frontend/src/workspace/ai-mascot.css`; vẽ lại `AssistantMascot`
trong `ai-assistant.tsx` theo phong cách robot có chiều sâu:

- Thân dạng gradient 3 chặng + lớp sáng radial + áo choàng rìa + ánh sáng viền
  + vạch mạch + bóng tiếp xúc đáy.
- Module tai, bảng ngực có thanh trạng thái chạy, màn kính tối có hắt sáng
  và vệt quét dọc chạy ngang.
- Mắt: tròng trắng gradient, đồng tử có ánh nhìn dịch chuyển, mí mắt nhấp nháy.
- Ăng-ten có LED phát sáng, vòng sáng lan và quầng aura quanh thân.
- Miệng đổi hình theo trạng thái: nghỉ / vui / suy nghĩ / cảnh báo / đang nói.
- Ba chấm suy nghĩ bay lên khi đang phân tích; tia lấp lánh xuất hiện ngẫu nhiên.
- Huy hiệu cảnh báo nổi khi có thông báo `recording-quality` chưa đọc.

Trạng thái: `idle`, `thinking`, `alert`, `speaking`, `happy`. Trong khung chat,
nhân vật dùng `speaking` khi đang xử lý và miệng dao động liên tục.
Ánh nhìn đồng tử đổi theo trạng thái: nhìn lên khi suy nghĩ, gom lại khi cảnh báo.

Mọi chuyển động của nhân vật nằm trong `ai-mascot.css` và bị tắt khi
`prefers-reduced-motion: reduce`.

## 5.1 Hoàn thiện 07/12/2026

- Nhân vật AI: thêm quầng aura, module tai, bảng ngực có thanh chạy, vệt quét
  trên màn kính, tia lấp lánh, bóng đổ co theo nhịp thở; đồng tử đổi hướng
  theo trạng thái (`ai-look-up`, `ai-look-alert`).
- Khung chat: chấm "đang gõ" nhấp nháy (`ai-typing-dot`) thay cho dòng chữ tĩnh.
- Thông báo (`notifications.css`): khung chi tiết trượt nhẹ khi mở
  (`pd-detail-in`), mục đang chọn dịch trái (`pd-notice-select`).
- Bài nộp (`assignment-submission.css`): phân biệt rõ bản soạn (viền đứt
  `--pd-warning-line`, nền `--pd-warning-soft`, nhấp nháy viền) với bài đã nộp
  bất biến (nền `--pd-success-soft`, viền đặc).
- Yêu cầu góp ý (`expert-requests.css`): thẻ lần lượt xuất hiện có độ trễ tăng
  dần, nâng cao hơn khi hover, vệt sáng theo con trỏ (`--mx`/`--my`).
- Bảng dữ liệu: bỏ `text-transform: uppercase` ở `thead` theo quy tắc MCP
  (nhãn dạng câu), giữ phân định bằng cỡ chữ và độ đậm.

### 5.2 Lịch công việc phóng to toàn màn hình — 07/12/2026

Trang "Việc của tôi" (`/project-design/{vai-tro}/nhiem-vu`) đã có nút **Phóng to
lịch**. Yêu cầu mới: khi phóng to phải xem được **đầy đủ lịch**, tức là hiện đủ
24 giờ chứ không thu gọn giờ trống.

- `frontend/src/workspace/task-calendar.tsx`: khi bấm "Phóng to lịch" đặt
  `compact = false` (hiện đủ 24 giờ); khi bấm "Thu nhỏ" trả lại đúng trạng thái
  trước đó qua `compactBeforeExpand`. Phím `Escape` cũng đóng được.
- `frontend/src/styles/task-calendar.css`: thẻ lịch ở chế độ phóng to dùng
  `position: fixed; inset: 0; z-index: 1000; width: 100vw; height: 100dvh`;
  `body:has(.task-calendar-card--expanded)` khoá cuộn trang. Thanh công cụ chuyển
  sang một hàng không xuống dòng (`flex-wrap: nowrap`, cuộn ngang khi hẹp), bỏ
  dòng ghi chú cuối để dành chỗ cho lưới, và thu gọn thông báo "không có nhiệm
  vụ". Ô lịch vùng cuộn dành thêm không gian: từ 92 px lên 248 px ở cửa sổ 690 px.
- Lưới lịch dùng `grid-template-columns: 48px repeat(7, minmax(0, 1fr))` khi
  phóng to nên 7 cột ngày đều nhau, cuộn ngang khi cửa sổ hẹp.

Kiểm chứng trên dev server: bấm "Phóng to lịch" → thẻ lịch chiếm đúng
viewport (510×690 = kích thước cửa sổ), `position: fixed`, `z-index: 1000`,
body `overflow: hidden`; lưới hiển thị 168 dải giờ (24 giờ × 7 ngày), 0 dải giờ
bị thu gọn.

## 6. Kiểm chứng

- `npx tsc --noEmit` trong `frontend/` không có lỗi.
- `npm run check` ở Git root: architecture, typecheck, 49 test frontend,
  55 test backend, MCP smoke và MCP review đều xanh.
- `npm run check:mcp` (MCP review) báo `errors: 0, warnings: 0` cho 147 tệp.
- Kiểm tra thực tế trên dev server (`http://127.0.0.1:5173`): đăng nhập sinh
  viên mẫu thành công, `pd-aurora-drift`, `ai-breathe`, `ai-blink`, `ai-look-alert`,
  `ai-scan`, `ai-badge-pop`, `ai-aura` đều chạy trên nhân vật AI.
- Backend không thay đổi nghiệp vụ; chỉ thay đổi CSS/component giao diện.

## 7. Tài liệu Word tổng hợp mã nguồn giao diện — 07/12/2026

`backend/scripts/build-ui-reference-docx.mjs` (lệnh `npm run docs:ui-reference`
trong `backend/`) gom nguyên văn **147 tệp** giao diện trong `frontend/src`
(rút gọn còn `.tsx`, `.ts`, `.css`) và xuất ra **ngoài dự án**, mặc định
`D:\Giao_dien_toan_bo_ma_nguon.docx` (đổi nơi lưu bằng `--out <thư-mục>`).

Cấu trúc tài liệu: bìa, mục lục nhóm tệp kèm số lượng, năm quy tắc bắt buộc
khi tái thiết kế (token `--pd-*`, `prefers-reduced-motion`, số đếm `x/y`, câu
viết thường ở tiêu đề bảng, giữ URL/quyền/API), rồi mã nguồn chia theo 9 nhóm:
design token và chuyển động, bộ component `ui/`, khung ứng dụng và điều hướng,
toàn bộ stylesheet, màn hình nghiệp vụ `workspace/`, tính năng theo vai trò
`features/`, màn hình `screens/`, lớp giao tiếp API `adapters/`–`domain/`–
`contracts/`, và hook/tiện ích dùng chung.

Không dùng thư viện ngoài: tự dựng gói Open XML bằng `jszip` (đã có sẵn).
Mỗi đoạn mã được đặt nền xám, chữ đẳng khoảng, giữ nguyên khoảng trắng và
ký tự tiếng Việt có dấu. Kiểm chứng bằng `mammoth`: 9 897 đoạn, 1 bảng,
26 tiêu đề cấp 3, 0 cảnh báo.

## 8. Tài liệu Word: luồng nghiệp vụ và danh mục màn hình — 07/12/2026

Bổ sung `backend/scripts/ui-reference-data.mjs` làm nguồn dữ liệu mô tả, và
`build-ui-reference-docx.mjs` dựng tài liệu theo ba phần:

- **Phần A — Luồng nghiệp vụ đầy đủ**: 16 luồng theo vai trò, mỗi luồng có
  mục đích, các bước thực hiện, quy tắc ràng buộc nghiệp vụ và danh sách màn
  hình liên quan. Nội dung bám theo `docs/30`–`docs/31` và các tài liệu
  nghiệp vụ đã ban hành (50–66); không sinh số liệu giả.
- **Phần B — Danh mục màn hình**: 56 màn hình chia theo 8 nhóm chức năng, mỗi
  màn hình có URL nội bộ, URL công khai, vai trò được phép, danh sách chức
  năng người dùng nhìn thấy, endpoint API thật gọi trong mã nguồn, hộp thoại
  dùng trong màn hình, và **mã nguồn đầy đủ** của tệp màn hình đó.
- **Phần C — Quy tắc bắt buộc** khi tái thiết kế, rồi các tệp giao diện còn
  lại chưa nêu ở Phần B (bỏ trùng lặp bằng danh sách tệp đã nhúng).

Kiểm chứng: `mammoth` đọc tài liệu ra 1 675 031 ký tự, 118 tiêu đề,
59 bảng, 42 037 đoạn, 119 487 đoạn mã đơn khoảng, **0 cảnh báo**.
Dữ liệu mô tả nằm trong `backend/scripts/ui-reference-data.mjs` nên cập nhật
mô tả không cần sửa script sinh tài liệu.

## 9. Prism Studio — 09/12/2026

Theo bản Word `Ban_Thiet_Ke_Giao_Dien_UEF_Prism_Studio_ProjectDesign.docx`
do chủ dự án cung cấp, tiếp tục nâng cấp lớp trình bày trên React/Node hiện có:

- Bốn bảng màu theo vai trò đang chọn; tám sắc phân hệ được gắn bằng
  `data-role`/`data-module` trong AppShell. Thuộc tính này chỉ để trình bày.
- `tokens.css` là nguồn màu/gradient; `prism.css` triển khai nền đa sắc,
  sidebar nổi, khung kính có nền đặc dự phòng, tiêu đề và thẻ số liệu.
- Hai cổng đăng nhập dùng bố cục hai cột trên desktop, một cột trên mobile,
  minh hoạ SVG hình học; giữ nguyên portal, API, trường form và chính sách mật khẩu.
- Nút có vệt sáng khi hover; KPI có spotlight dùng một listener uỷ quyền,
  cập nhật theo requestAnimationFrame; không thêm thư viện chuyển động.
- SegmentedTabs và ModuleSections dùng viên thuốc trượt theo kích thước thật.
  ResizeObserver xử lý thay đổi nhãn, font và kích thước; giữ mount bản nháp.
  SegmentedTabs hỗ trợ phím Trái/Phải/Home/End và roving tabindex.
- Các phân hệ học vụ, nhóm, nhiệm vụ/lịch, bài nộp, chat, khảo sát, chuyên gia,
  AI, thông báo và quản trị nhận lớp trình bày chung cùng điểm nhấn riêng.
  Khảo sát công khai có sắc cam; video dùng khung tối; chat dùng nền teal–cobalt.
- Cột biểu đồ dùng gradient cùng màu chuỗi, vùng dưới đường dùng SVG gradient
  có ID riêng cho mỗi instance. Không đổi số liệu, nhãn trạng thái hoặc cách tổng hợp.
- Viền sáng trên khối chào và chuyển động xuất hiện; shimmer trên skeleton.
  Không transform thẻ chứa lịch/chat phóng to hoặc trợ lý fixed.
- Mọi chuyển động dừng khi prefers-reduced-motion; chế độ forced-colors giữ
  viền/focus rõ. Không phát sinh dependency, API hoặc migration.

Nguồn ý tưởng đã tra cứu: [Magic UI Border Beam](https://github.com/magicuidesign/magicui/blob/main/apps/www/registry/magicui/border-beam.tsx),
[Motion Primitives Spotlight](https://www.motion-primitives.com/docs/spotlight).
Chuyển thể kỹ thuật sang CSS/TypeScript và token của dự án, không chép mã/asset nguồn.

Kiểm chứng đợt này: `npm run check` và `npm run build:frontend` thành công;
49 kiểm thử frontend qua; MCP review không có lỗi/cảnh báo. Trình duyệt local
đã kiểm hai cổng đăng nhập, tổng quan tham khảo và tab bảng nhiệm vụ; tại
1440 px và 390 px không thấy tràn ngang, phím mũi tên đổi tab và chuyển focus,
viên thuốc khớp tab đang chọn, chế độ giảm chuyển động không còn animation chạy.
Đây chưa là nghiệm thu trực quan 56/56 màn với phiên đăng nhập và dữ liệu thật;
không suy kết quả Gmail/video/SQL integration từ đợt thay đổi trình bày này.
