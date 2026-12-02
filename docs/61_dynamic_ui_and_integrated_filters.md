# 61 — Giao diện sinh động và bộ lọc tích hợp (lấy cảm hứng từ hai dự án tham chiếu)

Ngày: 30/11/2026 · Phạm vi: frontend React/Vite/TypeScript + backend Node.js (điểm mở rộng hợp đồng API) · Không đổi stack.

## 1. Bối cảnh và nguồn

Hai dự án tham chiếu do chủ dự án cung cấp:

| Dự án | Nội dung tham chiếu | Nơi áp dụng trong dự án này |
| --- | --- | --- |
| Online Shopping Web (ASP.NET MVC / EF6) | Bộ lọc tích hợp dạng "combo" (`_ProductFilters.cshtml`, `data-combo-toggle`): một trường điều khiển chế độ *Tất cả / Khoảng / Từ khóa*, mở rộng ô nhập min–max; lọc cục bộ; biểu đồ tween bằng `requestAnimationFrame`; đếm số tăng dần; nút "lên đầu trang"; chồng toast tự ẩn | `filter-utils.ts` (`comboMode`, `pruneComboValues`, `comboError`, `comboSummary`), `filters.tsx` (`FilterPanel`), `motion-utils.ts` + `Motion.tsx`, `BackToTop.tsx`, `ToastStack` |
| Quản lý Rạp Chiếu Phim (Java/JSP + Android) | `.glass-card` / `.hover-glow` (nâng card, đổi viền, đổi bóng); bảng xếp hạng Top-3 dạng podium; dải ngang cuộn có snap; Chart.js vẽ dần từng phần; đồng hồ cập nhật trực tiếp; chấm báo trực tiếp nhấp nháy; đồng hồ đếm ngược hạn | `motion.css` (`.pd-hover-glow`, `.pd-hover-lift`), `Podium.tsx`, `.pd-strip`, `.pd-grow-x/.pd-grow-y/.pd-draw/.pd-sweep`, `.pd-live-dot`, `Countdown` |
| Online Shopping Web (tiếp) | Đồng hồ đếm ngược tới hạn Flash Sale (`data-countdown`); gallery trượt có snap; bộ lọc cục bộ theo bảng | `useCountdown` + `Countdown` trong `Motion.tsx`, `.pd-strip-mobile` |

Nguyên tắc bắt buộc giữ nguyên khi lấy cảm hứng:

- Chỉ dùng token màu của hệ thống (`--pd-*`), không đưa mã hex từ dự án tham chiếu vào component.
- Không sinh số liệu giả: mọi chỉ số đếm dần, podium, thanh tăng trưởng đều lấy từ dữ liệu API sẵn có.
- Mọi chuyển động tôn trọng `prefers-reduced-motion: reduce` (tắt hoàn toàn, không chỉ rút ngắn).
- Không đổi quyền, không đổi hợp đồng API hiện hành; tham số mới đều **tùy chọn** và có giá trị mặc định giữ nguyên hành vi cũ.
- Mọi lọc vẫn chạy **trên máy chủ trước khi phân trang** (không lọc cục bộ trên tập đã phân trang).

## 2. Thành phần mới

### 2.1 `frontend/src/ui/motion-utils.ts`

Thuần toán không phụ thuộc React, có thể kiểm thử bằng `node --test`:

- `easeOutCubic(progress)` — chuyển động nhanh rồi hãm lại, kẹp trong `[0,1]`.
- `countUpValue(from, to, progress)` — giá trị hiển thị lúc đếm số; không vượt quá đích, trả `to` khi đầu vào không hữu hạn.
- `formatCount(value, locale)` — định dạng `vi-VN` (dấu chấm phân tách nghìn), `0` khi không hữu hạn.
- `splitDuration(ms)` — phân tách khoảng thời gian còn lại thành ngày / giờ / phút / giây.
- `countdownText(remaining, options)` — câu chữ đếm ngược theo quy ước Việt Nam.
- `prefersReducedMotion()` / `shouldAnimate(reduced, durationMs)` — nguồn sự thật cho quyết định có chuyển động hay không.

### 2.2 `frontend/src/ui/Motion.tsx`

- `usePrefersReducedMotion()` — theo dõi `matchMedia("(prefers-reduced-motion: reduce)")`, cập nhật khi người dùng đổi cài đặt hệ điều hành.
- `useCountUp(to, { duration, from, enabled })` — đếm số bằng `requestAnimationFrame`, hủy frame khi unmount, bỏ qua khi giảm chuyển động.
- `CountUp` — hiển thị số đếm dần; dùng trong `KpiCard` và thẻ chỉ số tổng quan.
- `Reveal` — hiện nội dung khi cuộn tới (IntersectionObserver; nếu trình duyệt không hỗ trợ thì hiện ngay).
- `Stagger` — hiện theo thứ tự lệch nhau (mỗi phần tử trễ `step` ms).
- `useCountdown(target)` / `Countdown` — đếm ngược tới hạn nộp bài và hạn phản hồi; tự kiểm tra lại mỗi giây, dừng khi tab ẩn; quá hạn thì đổi sang màu cảnh báo. Chỉ đọc mốc thời gian đã có, không sinh số liệu.

### 2.3 `frontend/src/styles/motion.css`

Nạp toàn cục từ `main.tsx` sau `ui.css`.

| Lớp | Tác dụng |
| --- | --- |
| `.pd-reveal`, `.pd-reveal--in` | Xuất hiện theo thu tu, có độ trễ qua `--pd-reveal-delay` |
| `.pd-hover-lift` | Nâng card 3px + bóng khi hover |
| `.pd-hover-glow` | Đổi viền + bóng màu nhấn (theo `hover-glow` của Shopping) |
| `.pd-grow-x`, `.pd-grow-y` | Thanh/cột mọc dần, có độ trễ theo chỉ số `--pd-grow-delay` |
| `.pd-draw`, `.pd-sweep` | Vẽ nét đường và quét vòng tròn |
| `.pd-pulse`, `.pd-live-dot` | Chấm báo trực tiếp nhấp nháy |
| `.pd-skeleton` | Ánh sáng chạy ngang (shimmer) cho khung chờ |
| `.pd-toast`, `.pd-banner`, `.pd-filter[aria-pressed]` | Vào/ổn định của thông báo, banner, chip lọc |
| `.pd-filter-combo*` | Bố cục bộ lọc tích hợp: nút chuyển chế độ + ô min/max |
| `.pd-podium*` | Bảng xếp hạng Top-3 dạng podium |
| `.pd-back-to-top` | Nút "lên đầu trang" nổi |
| `.pd-strip` | Dải ngang cuộn có snap |
| `.pd-strip-mobile` | Dải ngang cuộn có snap, chỉ trên màn hình hẹp |
| `.pd-countdown` | Đồng hồ đếm ngược tới hạn (đổi màu khi quá hạn) |

Khối `@media (prefers-reduced-motion: reduce)` ở cuối file tắt **toàn bộ** animation/transition của các lớp trên.

### 2.4 `frontend/src/ui/Podium.tsx`

Bảng xếp hạng Top-3: sắp xếp giảm dần theo số liệu thật, phần tử đứng đầu được nâng lên (`order: -1`), thanh chia tỉ lệ theo `--pd-podium-share`. Có `aria-label` cho cả danh sách, không sinh dữ liệu.

### 2.5 `frontend/src/ui/BackToTop.tsx`

Nút "về đầu trang" chỉ hiện sau khi cuộn quá ngưỡng (`420px`), dùng `window.scrollTo({ behavior: "smooth" })`.

### 2.6 `frontend/src/ui/Feedback.tsx` — `ToastStack` + `useToasts`

Chồng thông báo tạm thời xếp từ dưới lên, tự đóng theo hẹn giờ, có nút đóng thủ công. `Toast` cũ giữ nguyên hành vi.

### 2.7 Biểu đồ (`frontend/src/ui/Charts.tsx`)

Các biểu đồ HTML/SVG hiện có được bổ sung chuyển động **không đổi cấu trúc dữ liệu**:

- `ColumnChart` — cột mọc dần theo chiều cao, lệch nhau 70ms.
- `HBarList` — thanh ngang trượt từ trái sang, lệch nhau 70ms.
- `StackedBar` — từng đoạn trượt vào, lệch nhau 60ms.
- `LineChart` — nét đường vẽ dần (`stroke-dashoffset` → 0).
- `ProgressRing` — vòng quét dần theo tỉ lệ thật.
- `ProgressBar` — thanh tiến độ trượt theo giá trị thật.

Khi người dùng bật giảm chuyển động, các lớp animation **không được gắn** vào phần tử, nên biểu đồ hiển thị đúng ngay.

### 2.8 Bộ lọc tích hợp (`frontend/src/workspace/filter-utils.ts` + `filters.tsx`)

Mô hình "combo" (lấy từ `_ProductFilters.cshtml`):

- Một trường điều khiển chế độ: *Tất cả / Khoảng / Từ khóa*.
- Chế độ "Khoảng" mở rộng cặp ô **từ – đến** (số hoặc ngày).
- Chế độ "Từ khóa" mở ô tìm kiếm.
- Tham số gửi lên máy chủ **không đổi**: giá trị chi tiết nằm ở khoá riêng (`minStudents`/`maxStudents`, `search`…), khoá điều khiển chỉ mang giá trị chế độ.
- `combo.queryKey === null` → khoá điều khiển chỉ tồn tại ở frontend, không gửi lên API.

Hàm mới trong `filter-utils.ts`:

| Hàm | Việc |
| --- | --- |
| `comboMode(values, field, combo)` | Chế độ đang chọn, có fallback về `defaultValue` |
| `pruneComboValues(values, fields)` | Xoá giá trị của chế độ không còn áp dụng |
| `serverQueryValues(values, fields)` | Giá trị gửi máy chủ (bỏ khoá chỉ-frontend) |
| `comboError(values, fields)` | Số không hợp lệ, cận dưới > cận trên, từ khoá quá dài |
| `comboSummary(values, field)` | Mô tả ngắn hiển thị trên chip lọc |
| `comboActive(values, field)` | Chế độ có đang mang giá trị hay không |

`listingQuery(values, fields?)` nhận thêm danh sách trường để lọc tham số gửi đi; khi không truyền `fields` thì hành vi cũ giữ nguyên (tương thích ngược).

## 3. Áp dụng vào màn hình thật

| Màn | Thay đổi |
| --- | --- |
| Danh mục học kỳ / lớp học phần (`academic-catalog.tsx`) | Bộ lọc tích hợp: *Tìm học kỳ / lớp học phần* (chế độ Từ khoá) và *Số lớp học phần / Số sinh viên* (chế độ Khoảng) |
| Báo cáo tổng quan (`overview-reports.tsx`) | Số liệu đếm dần; nhãn "Đang theo dõi trực tiếp" với chấm nhấp nháy khi bật tự cập nhật |
| Giám sát & báo cáo (`admin-monitoring.tsx`) | Bảng xếp hạng Top-3 "Hành động thường gặp" dạng podium |
| Mọi màn có `KpiCard` | Số đếm dần + viền sáng khi hover |
| Mọi màn dùng `AppShell` | Nút "lên đầu trang" |
| Trung tâm công việc (`work-center.tsx`) | Số đếm dần trong khung nhắc việc; dải ngang cuộn có snap trên màn hình hẹp |
| Trang nộp bài (`assignment-submission.tsx`) | Đồng hồ đếm ngược tới hạn nộp, tự cập nhật mỗi giây |
| Yêu cầu góp ý (`experts.tsx`) | Đồng hồ đếm ngược tới hạn phản hồi trong danh sách và hồ sơ chi tiết |
| Trung tâm ghi danh Admin (`academic-admin.tsx`) | Thông báo tạm thời (toast) báo kết quả ghi danh đơn và ghi danh từ tệp |
| Nhóm (`groups.tsx`) | Thông báo tạm thời báo kết quả tham gia lời mời, rời nhóm, gửi lời mời thành viên |
| Cấu hình & duyệt nhóm (`group-configuration.tsx`) | Thông báo tạm thời báo kết quả duyệt nhóm, gửi duyệt, chấp nhận hoặc từ chối yêu cầu tham gia, gửi yêu cầu tham gia nhóm |
| Phiếu chấm theo rubric (`EvaluationForm.tsx`) | Mức đánh giá nổi lên khi chọn, viền sáng khi rê chuột (không đổi ngữ nghĩa radio) |
| Mọi biểu đồ | Chuyển động vẽ dần như mô tả 2.7 |

## 4. Hợp đồng API mới (đều tùy chọn, mặc định giữ hành vi cũ)

`GET /api/v1/academic/admin/catalog/semesters`

| Tham số | Kiểu | Mặc định | Ý nghĩa |
| --- | --- | --- | --- |
| `courseCountMode` | `all \| range` | `all` | `all` = không lọc theo số lớp; `range` = dùng `minCourses`/`maxCourses` |

`GET /api/v1/academic/admin/catalog/courses`

| Tham số | Kiểu | Mặc định | Ý nghĩa |
| --- | --- | --- | --- |
| `studentCountMode` | `all \| range` | `all` | `all` = không lọc theo số sinh viên; `range` = dùng `minStudents`/`maxStudents` |

Khi chế độ là `all`, giá trị `minCourses`/`maxCourses`/`minStudents`/`maxStudents` **bị bỏ qua** ở tầng SQL → không thay đổi kết quả của request cũ. Khi chế độ là `range`, hành vi lọc khoảng đã có sẵn được giữ nguyên.

Không có tham số mới cho quyền, phân quyền hay dữ liệu riêng tư.

## 5. Kiểm chứng

```bash
npm run check:frontend     # tsc --noEmit + node --test test/*.test.js
npm run build:frontend     # tsc --noEmit + vite build
npm run check:backend      # test backend (không đổi hợp đồng cũ)
```

Kết quả tại lần cập nhật này:

- `check:frontend`: 48/48 test pass (14 test trong `frontend/test/motion.test.js`).
- `build:frontend`: build thành công.
- `check:backend`: 42/42 test pass.
- `test:integration`: 156/156 test pass trên `ProjectDesign2027_Test`.

`frontend/test/motion.test.js` kiểm chứng:

- Chuyển động ease-out đơn điệu và kẹp trong `[0,1]`.
- Số đếm dần không vượt đích, không `NaN`.
- Định dạng `vi-VN` và giá trị không hữu hạn.
- `prefers-reduced-motion` tắt mọi chuyển động.
- Phân tách thời gian còn lại và câu chữ đếm ngược không sinh đơn vị ngoài khoảng thời gian đã cho.
- Chế độ combo: fallback, dọn giá trị thừa, kiểm tra khoảng sai chiều, mô tả trên chip, trạng thái "đang lọc".
- Mọi lớp có chuyển động đều bị vô hiệu hoá trong khối `@media (prefers-reduced-motion: reduce)` của `motion.css`.
- Không màn hình workspace nào chứa mã màu hex thay cho token `--pd-*`.

## 6. Giới hạn và việc chưa làm

- Dải ngang cuộn có snap đã dùng cho khung nhắc việc trên màn hình hẹp (`work-center.css`, `.work-reminder-grid`). Lớp `.pd-strip` / `.pd-strip-mobile` vẫn sẵn sàng cho các màn có nội dung dạng hàng ngang phù hợp về sau.
- **Chưa** dùng "đồng hồ cập nhật trực tiếp" của dự án rạp phim (đồng hồ chạy giây ở thanh đầu): hệ thống đã có nhãn "Cập nhật lúc …" theo múi giờ Việt Nam và cơ chế tự tải lại; đồng hồ chạy giây sẽ gây nhiễu thị giác và không cần thiết cho báo cáo học vụ. Đồng hồ **đếm ngược** theo hạn thì đã dùng vì gắn trực tiếp với hạn nộp và hạn phản hồi.
- **Chưa** dùng lọc cục bộ phía trình duyệt như dự án Shopping: mọi danh sách trong hệ thống đã phân trang trên máy chủ; lọc cục bộ sẽ tính sai tổng số. Riêng `LocalCollection` vẫn giữ cơ chế lọc cục bộ vì nó dùng trên tập dữ liệu đã được phân quyền đầy đủ.
- **Chưa** kéo `glass-card` (kính mờ) vào giao diện sáng: đụng nền trắng, làm giảm tương phản chữ theo yêu cầu tiếp cận trong docs/32 và docs/50.
- Chưa có bằng chứng chạy thử trên trình duyệt thật với dữ liệu Dev trong phiên này; các kết quả kiểm chứng nêu trên là build + test tự động.

## 7. Rà soát hoàn tất ngày 02/12/2026

- Đã đọc 239 tệp nguồn (115.232 dòng) trong `Online Shopping Web.zip` và 152 tệp nguồn (41.981 dòng) trong `Nhóm1_CongNgheJava.zip`; bỏ qua thư mục build, package nhị phân và tệp IDE.
- Không tìm thấy giấy phép cho mã ứng dụng của hai dự án tham khảo, vì vậy chỉ rút ra nguyên tắc bố cục/tương tác; không chép mã, hình ảnh hoặc tài nguyên của chúng vào Project Design.
- Đã kiểm tra trực tiếp trang Admin ghi danh và trang Giám sát & báo cáo trên trình duyệt thật. Biểu đồ, bảng xếp hạng, bộ lọc thu gọn và số liệu API đều hiển thị đúng; trang mobile 390×844 không tràn ngang.
- `npm run check:frontend`: 48/48 đạt; `npm run check:backend`: 42/42 đạt; `npm run build:frontend`: đạt; `npm run test:integration`: 156/156 đạt.
- `npm run check:mcp`: smoke 11 tool, 2 prompt, 123 resource; review 125 file, 0 lỗi, 0 cảnh báo.
- `npm audit`: frontend và backend đều 0 lỗ hổng sau khi khóa bản vá Engine.IO/`ws`; 156/156 kiểm thử tích hợp tiếp tục đạt sau cập nhật.

Nội dung “chưa có bằng chứng trình duyệt” ở mục 6 mô tả lần cập nhật 30/11/2026 và được thay thế bởi kết quả tái kiểm chứng ở mục này.
