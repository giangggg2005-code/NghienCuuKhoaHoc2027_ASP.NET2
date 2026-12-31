# 86 — Màn chuyển tiếp vũ trụ sau đăng nhập

Ngày: 30/12/2026. Chủ dự án yêu cầu lấy riêng thiết kế ở giữa từ
`uef_web_solar_orbit_transition.tsx`, không chỉnh các giao diện chức năng khác.
Đã xác nhận cho phép thêm riêng Three.js để giữ cảnh 3D.

## Phạm vi

```text
Form đăng nhập hiện có
  → POST /auth/login thành công
  → Cảnh hệ Mặt Trời / bình minh Trái Đất / hội tụ chữ UEF
  → Callback onLogin hiện có
  → Trang đích theo vai trò và quy tắc returnTo hiện có
```

- `LoginPortal.tsx` chỉ thêm state chuyển tiếp và gọi component mới sau khi
  nhận user thật. Không đổi JSX/form/CSS đăng nhập, trường nhập, payload,
  CSRF, thông báo lỗi, đăng ký, quên mật khẩu hoặc cổng admin/người dùng.
- Không sửa `Workspace.tsx`, router, trang chủ, menu, nhân vật AI hoặc bất kỳ
  màn hình chức năng nào. Không sửa backend, API, SQL, dữ liệu Dev hay seed.
- Cảnh được lấy từ phần `SolarOrbitWelcome3D` và các hàm đồ họa của file gốc;
  không đưa `LoginScreen`, `DashboardScreen`, tài khoản mẫu, KPI mẫu hay nút
  giả lập vai trò vào ứng dụng.
- Tên lấy từ user đã đăng nhập. Vai trò hiển thị theo đích hợp lệ của cổng
  vừa dùng, gồm student/lecturer/expert/admin; không cấp hoặc đổi quyền.
- Không xuất hiện khi đăng nhập sai hoặc khi refresh một phiên đã đăng nhập.
  Đăng ký vẫn dùng luồng cũ. PasswordGate và quy tắc điều hướng cũ được giữ.

## Thiết kế và hoạt động

Giữ cảnh hệ Mặt Trời, chín đối tượng hành tinh của bản mẫu, vệ tinh, vành đai
tiểu hành tinh, shader plasma/corona Mặt Trời, Trái Đất ngày/đêm/mây, quỹ đạo
và tinh thể hội tụ thành chữ UEF. Camera đi từ toàn cảnh tới bình minh.

- Mặc định chạy khoảng 12 giây hoạt ảnh rồi fade 480ms và gọi callback cũ.
  Thời gian chuẩn bị scene không được giả thành tiến trình tải dữ liệu.
- Có góc nhìn camera, chọn hành tinh, điều chỉnh ánh sáng/plasma/tinh vân,
  đổi thời lượng, tạm dừng/tiếp tục, phát lại và vào workspace ngay như nút
  bỏ qua của bản mẫu. Chọn góc nhìn khác không vô tình tắt việc tự hoàn tất.
- Dừng timeline/render khi tab ẩn; tiếp tục không cộng thời gian tab ẩn.
  Khi pause, camera có thể hoàn tất nội suy ngắn sau thao tác rồi dừng rAF.
- `prefers-reduced-motion` dùng màn chào tĩnh ngắn, không khởi tạo WebGL.
  WebGL không hỗ trợ, lỗi import/render hoặc chuẩn bị quá lâu có phương án
  tĩnh tự chuyển tiếp để người dùng không bị kẹt.
- Callback hoàn tất có chốt một lần; bỏ qua liên tục không đăng nhập lại hoặc
  để timer cũ điều hướng thêm lần nữa. Cleanup rAF/timer/listener/texture,
  geometry/material và context WebGL khi rời màn.
- HUD cập nhật bằng ref/CSS transform và textContent; chỉ thay state khi
  đổi pha hoặc người dùng điều khiển, không render React theo từng frame.
- CSS và token nằm trong feature, chỉ áp dụng khi có `.pd-login-orbit`.
  Khóa cuộn/ẩn khoảng scrollbar chỉ trong màn này và tự khôi phục khi rời.
  Chữ UEF co theo tỷ lệ màn dọc; không sửa CSS/token toàn ứng dụng.

## Thư viện và tài nguyên

- Chỉ thêm `three` **0.188.0**, khóa phiên bản trong package.json/lockfile.
  Không thêm Tailwind, bộ icon hoặc thư viện phụ trợ khác.
- Module Three.js/scene được dynamic import sau khi đăng nhập thành công;
  không nằm trong các request trước đăng nhập. Chunk production riêng khoảng
  652kB / 168kB gzip; có cảnh báo kích thước chunk, build vẫn thành công.
- Bốn texture từ đường dẫn trong file gốc được lưu ở `transition/assets/`;
  browser chỉ tải từ origin ứng dụng. Không hiển thị tuyên bố NASA/live hoặc
  trạng thái hệ thống lấy từ dữ liệu giả của bản mẫu.
- Giữ shader/hình học/texture ảnh thật; giảm kích thước texture procedural
  dự phòng và giới hạn DPR trên mobile để tránh chi phí khởi tạo quá lớn.
- Engine JavaScript trích từ mẫu có declaration TypeScript cho biên component;
  component React và logic chọn vai trò dùng TypeScript strict, không dùng
  `ts-nocheck` hoặc nới cấu hình compiler.
- [Nguồn texture và giấy phép](../frontend/src/features/auth/transition/assets/README.md)
  được giữ cùng feature và được renderer tham chiếu để đi kèm bản build.

## File của lần thay đổi này

| File | Mục đích |
| --- | --- |
| `frontend/src/features/auth/LoginPortal.tsx` | Điểm nối cần thiết từ API đăng nhập thành công vào màn chuyển tiếp |
| `frontend/src/features/auth/transition/PostLoginTransition.tsx` | Màn chào, HUD, điều khiển, dự phòng và callback hoàn tất |
| `frontend/src/features/auth/transition/solar-orbit-scene.js` | Các helper/scene/shader lấy từ file gốc, chỉ xử lý đồ họa |
| `frontend/src/features/auth/transition/solar-orbit-scene.d.ts` | Hợp đồng TypeScript của engine |
| `frontend/src/features/auth/transition/post-login-role.ts` | Chọn nhãn vai trò theo quy tắc đích hiện hành |
| `frontend/src/features/auth/transition/post-login-transition.css` | CSS chỉ của màn chuyển tiếp |
| `frontend/src/features/auth/transition/tokens.css` | Token thiết kế scoped riêng cho màn chuyển tiếp |
| `frontend/src/features/auth/transition/assets/*` | Bốn texture, giấy phép và nguồn |
| `frontend/test/post-login-role.test.js` | Bốn kiểm thử vai trò/cổng/returnTo |
| `frontend/package.json`, `frontend/package-lock.json` | Một dependency Three.js đã được cho phép |

Không stage/commit/push. Những thay đổi đang có từ các lượt trước được giữ.
Đã đối chiếu SHA-256 **293 file** trong `frontend/src` ngoài `LoginPortal.tsx`
và thư mục transition: **0 file thay đổi trong lần triển khai này**.
File gốc chỉ đọc; SHA-256:
`5E739B4F9C26F7B40FB0175FF379A994D5CFE9567D68472136BF81DFA3FF0B49`.

## Kiểm chứng

- `npm run check:frontend`: TypeScript đạt, **104/104 test**.
- `npm run build:frontend`: thành công. Giữ cảnh báo chunk Workspace và chunk
  đồ họa mới >500kB; scene được tải riêng sau đăng nhập.
- `npm run check:architecture`: **227 file**, không vòng import.
- MCP: smoke **11 tool / 2 prompt / 250 resource**; review **280 file,
  0 lỗi / 37 cảnh báo heuristic**. Không sửa các màn khác để xóa cảnh báo.
- **60 kiểm tra Chrome** trên app/router thật với API QA trong browser riêng,
  không ghi DB hoặc dùng mật khẩu người dùng:
  - 17 kiểm tra luồng 3D: sai/đúng đăng nhập, payload cũ, không mount workspace
    sớm, tên/vai trò thật, canvas, pause/replay, góc bình minh, 360/390px,
    Escape/focus, ẩn/hiện tab và hoàn tất vào trang chủ.
  - 29 kiểm tra bốn vai trò và các cổng tại 1440/1366/390/360px, chế độ giảm
    chuyển động, refresh không phát lại, đa vai trò và returnTo khác quyền.
  - 7 kiểm tra thiếu WebGL, fallback, bỏ qua liên tục, hủy timer và trả cuộn.
  - 7 kiểm tra trên **build production**: không tải Three.js trước đăng nhập,
    scene thực hoạt động sau thành công, đủ pha UEF, tự vào trang chủ với
    thời lượng mặc định, bốn texture cùng origin và không uncaught page error.
    Đo trọn lượt production khoảng **14,2s**, gồm chuẩn bị scene và phim 12s.

Ảnh/script/log tại `output/playwright/post-login-*` được Git bỏ qua. API được
mô phỏng để kiểm UI; không tuyên bố đã kiểm lại backend/SQL hay tài khoản thật.

Tham chiếu kỹ thuật: [Three.js](https://threejs.org/docs/),
[giấy phép three-globe](https://github.com/vasturiano/three-globe/blob/master/LICENSE).

## Bổ sung nút Bỏ qua ở góc dưới bên phải

Theo yêu cầu tiếp theo, thêm nút vàng **Bỏ qua** ở góc dưới bên phải của chính
màn chuyển tiếp, dùng chung callback `finish` đã có. Nút xuất hiện cả lúc
chuẩn bị scene, khi tạm dừng và trong chế độ tĩnh/dự phòng. Bấm hoặc Enter
mở ngay đích đăng nhập cũ; bấm lặp không gửi lại yêu cầu đăng nhập.

Chỉ sửa `PostLoginTransition.tsx` và `post-login-transition.css`: dành chỗ cho
nút để không đè Phát lại/Tạm dừng, giữ safe area và chừa khoảng dưới bảng tùy
chỉnh. Không sửa các màn khác. Kiểm tra bổ sung: **12 kiểm tra Chrome** tại
1440/390/360px, bàn phím, giảm chuyển động và bấm lặp; không có page error.
`check:frontend` vẫn **104/104 test**, build frontend thành công.
