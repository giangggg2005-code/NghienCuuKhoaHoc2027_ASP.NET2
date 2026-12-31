# 90 — Cáo SVG thống nhất, sách/hologram và intro tối giản

> Cập nhật theo yêu cầu tiếp theo của chủ dự án: ngoại hình cáo đã được trả về
> bộ chibi PNG/sprite gốc ở [91](91_restore_original_chibi_fox.md).
> Phần intro và các chức năng tương tác ở tài liệu này được giữ lại.

Ngày 31/12/2026. Triển khai prompt bổ sung của chủ dự án; phần mô tả intro ở
tài liệu 86 và ngoại hình PNG ở tài liệu 89 được thay bằng hành vi dưới đây.
Giữ React/TypeScript/CSS, Three.js đã có, token `--pd-*` và thay đổi sẵn có của
workspace. Không thêm dependency, sửa backend, schema hoặc hợp đồng API.

## Intro sau đăng nhập

- Mở trực tiếp cảnh hệ Mặt Trời/vũ trụ hiện có. Bỏ ảnh Trái Đất/UEF hiện trước
  lúc WebGL sẵn sàng; trong lúc chuẩn bị chỉ có nền thiên hà nhẹ.
- Chỉ một nút **Bỏ qua** ở góc phải dưới, sử dụng được bằng bàn phím. Bỏ panel
  chỉnh camera, lựa chọn hành tinh, phát lại, tạm dừng, đồng hồ và progress bar.
- Cảnh báo `onAssembled` sau khi chữ từ hạt/tinh thể hội tụ hoàn toàn và được
  render. Tiếp đó các dòng chào hiện lần lượt; `animationend` của dòng cuối
  bắt đầu khoảng chờ **1000 ms**, rồi fade 320 ms và hoàn tất.
- Khi tab ẩn, dừng cảnh, hoạt ảnh chữ và giữ phần thời gian chờ còn lại.
  Giảm chuyển động hoặc WebGL lỗi: chào tĩnh, giữ 1000 ms và tiếp tục an toàn.
- Không tính thời gian biên dịch shader đầu tiên vào phần hoạt cảnh người dùng
  được xem. Bỏ qua hủy/unmount scene, observer và timer; import hoàn tất muộn
  không tạo lại canvas. Callback hoàn tất chỉ thực thi một lần.
- Sau intro hoặc Bỏ qua, về Tổng quan đúng vai trò đã xác thực. Với tài khoản
  nhiều vai trò, đích hợp lệ trước đăng nhập vẫn chọn vai trò được phép, nhưng
  trang đầu sau intro là Tổng quan của vai trò đó theo yêu cầu mới. Giữ kiểm
  tra cổng admin/user, quyền và bước bắt buộc đổi mật khẩu hiện hành.

## Một nhân vật vector

`FoxPerch` là rig hoàn chỉnh trong viewBox 128×128, dùng chung đầu, cổ, ngực,
vai, áo, chân, đuôi, bảng màu và nét viền chính 1.65 đơn vị. Tai tam giác cao,
chóp/lòng tai sẫm, mắt xếch và má/mõm trắng thon nhọn. Không ghép đầu PNG với
thân SVG. Đầu và mũ/kính cùng group có ID riêng và `data-part="head-group"`.

- Tư thế đứng/bám cột: thân nghiêng sau mép trái; tay chạm cạnh `(86,84)`.
- Tư thế tỳ chat nổi: đầu/cổ/vai chung tỷ lệ, hai tay khoanh ở cạnh `(64,100)`.
  Thân và chân vẫn được vẽ đầy đủ; chính khung chat có z-index cao hơn che
  phần dưới, không cắt cụt đường vẽ.
- Cùng rig được dùng cho avatar, chạy/đi, nhảy/rơi, ngồi, trèo/bám và vẫy tay.
  `petFrame` vẫn cấp nhịp 10 fps; `foxMotionPose` chuyển khung thành góc khớp,
  không gọi React setState theo frame. Nguồn PNG/sprite cũ giữ nguyên trong
  tài nguyên, nhưng không đổi sang một mẫu nhân vật PNG khác khi đang di chuyển.
- Kích thước nhân vật 104px desktop, 88px mobile/khung mở rộng, 44px khi thu nhỏ.
  Điểm tiếp xúc lấy từ DOM và snap theo pixel ratio; đầu chuyển động riêng,
  không kéo bàn tay đang vịn ra khỏi viền.
- Giữ ánh nhìn/chớp mắt, ngó nghiêng, vẫy tay khi có thông báo, vui khi hoàn tất,
  ngủ sau ba phút và thức theo hoạt động thật, kéo thả/trọng lực và portal.

## Đọc sách và hologram

- Nhập câu hỏi vào composer thật: chọn sách cho nội dung/báo cáo, hologram cho
  biểu đồ/tiến độ; câu khác luân phiên hai tư thế. Giữ lựa chọn trong một đợt
  nhập, về nghỉ sau 1.8 giây không nhập tiếp.
- Khi request đang xử lý, giữ tư thế đã chọn; một request mới không có đợt
  nhập gần đó sẽ luân phiên tư thế. Trạng thái lỗi/cảnh báo/hoàn tất luôn được
  ưu tiên hơn đạo cụ. Nhập bản nháp không đổi nhãn AI thành “đang xử lý”.
- Sách có tay/cẳng tay nối vai, trang lật và mắt đọc; hologram có mặt phẳng
  phối cảnh trong suốt, lưới, đường dữ liệu, vòng xoay, quét và tay vuốt/chạm.
  Đạo cụ hoạt động cho cả bám cột và tỳ chat; không tạo request API bổ sung.
- Toàn bộ biến chuyển động dùng chung vòng rAF/ref hiện có. Giảm chuyển động,
  tắt tự di chuyển hoặc tab ẩn dừng chuyển động; biểu cảm thật vẫn cập nhật.

## Layout và portal

Giữ quy tắc đã kiểm chứng ở tài liệu 89: `hasSecondaryMenu` theo menu thật,
cột phụ trong Grid toàn chiều cao còn lại dưới header; trang không có menu
không render cột trống. Thông báo thật nằm cuối cột đang mở, fallback nổi khi
không có cột. Không có thông báo thì không giữ chỗ. Chat nhỏ được phép overlay
body và không làm đổi chiều rộng body; chỉ cột phụ thật mới thu nội dung.

Rig bám cột ở lớp 42, cột 43; rig tỳ chat ở lớp 42 và chat 44. Khi dịch chuyển
vẫn dùng hai cổng oval hiện có, vòng xoáy ngược chiều, lõi có chiều sâu, glow,
hạt sáng và chuỗi vào/ra 600 ms. Lớp bao/hiệu ứng pointer-events none; chỉ
hitbox, điều khiển và nội dung cần thao tác nhận pointer. Không transform tổ
tiên của panel fixed. Đóng/mở giữa chuỗi đưa cáo về trạng thái nhìn thấy.

## File tạo/sửa trong lần này

| File từ Git root | Nội dung |
| --- | --- |
| `frontend/src/features/auth/transition/PostLoginTransition.tsx` | Intro một nút, chữ và timer/visibility/cleanup |
| `frontend/src/features/auth/transition/post-login-transition.css` | Nền chờ thiên hà, caption, fade và responsive |
| `frontend/src/features/auth/transition/solar-orbit-scene.js` | Báo lúc hạt hội tụ đã render, bỏ điều khiển/trạng thái thời gian |
| `frontend/src/features/auth/transition/solar-orbit-scene.d.ts` | Hợp đồng callback intro mới |
| `frontend/src/features/auth/LoginPortal.tsx` | Truyền vai trò được phép khi hoàn tất intro |
| `frontend/src/workspace/Workspace.tsx` | Về Tổng quan đúng vai trò sau intro |
| `frontend/src/features/ai-interview/FoxPerch.tsx` | Rig SVG chung và các khớp/tư thế |
| `frontend/src/features/ai-interview/FoxStudyProps.tsx` | Tạo mới sách và hologram SVG |
| `frontend/src/features/ai-interview/InteractiveMascot.tsx` | Dùng cùng rig cho mọi avatar |
| `frontend/src/features/ai-interview/mascot-rig.css` | Các lớp/tư thế vector, khớp và đạo cụ |
| `frontend/src/features/ai-interview/mascot-rig.ts` | Tư thế khớp theo chu kỳ khung hiện có |
| `frontend/src/features/ai-interview/companion-peek.ts` | Ưu tiên trạng thái đạo cụ theo input/request thật |
| `frontend/src/features/ai-interview/useGameCompanion.ts` | Một vòng rAF điều khiển rig, đạo cụ, ánh nhìn và neo |
| `frontend/src/features/ai-interview/GameCompanion.tsx` | Giữ VFX/hitbox, bỏ lớp nhân vật PNG thứ hai |
| `frontend/src/features/ai-interview/portal-warp.css` | Lớp rig thấp hơn khung chat khi tỳ cạnh trên |
| `frontend/src/workspace/ai-assistant.tsx` | Chỉ truyền phụ kiện cho rig chung |
| `frontend/test/companion-peek.test.js` | Ưu tiên đạo cụ khi lỗi/thành công |
| `frontend/test/mascot-rig.test.js` | Chu kỳ khớp và giới hạn góc |

`SecondaryMenu.tsx`/`secondary-panel.css` đã đáp ứng layout từ lần trước;
lần này kiểm tra hồi quy, không thay API hay sửa nghiệp vụ các trang khác.

## Kiểm chứng

- `npm run check:frontend`: TypeScript đạt, **109/109** kiểm thử.
- `npm run build:frontend`: thành công; còn cảnh báo chunk lớn của Workspace
  và cảnh Three.js hiện có, không có lỗi TypeScript/build.
- `npm run check:architecture`: 230 file nguồn, không vòng import.
- `npm run check:mcp`: smoke đạt; **0 lỗi**, 36 cảnh báo toàn bộ UI kit.
- **126 kiểm tra trình duyệt Chrome** với React/router thật và API fixture
  trong phiên QA riêng, không ghi dữ liệu Dev:
  - 16 menu/thông báo, điểm tay chạm viền, bản nháp và đóng/mở chat.
  - 25 intro WebGL tự chạy, một nút, thời điểm caption/fade, bốn vai trò,
    refresh và Bỏ qua. Đo giữ chữ 1003.6 ms trong lần chạy tự nhiên.
  - 15 sách/hologram từ input/request thật ở cả hai vị trí, lỗi/thành công,
    thân dưới khuất bởi chat, reduced motion và tab ẩn.
  - 27 responsive 1440/1366/390/360px, sáng/tối, bốn vai trò và menu rỗng.
  - 10 trạng thái request thật, kéo thả, giữ chat và đóng/mở liên tiếp.
  - 9 ánh nhìn, chớp mắt, tắt chuyển động, màn hình thấp 390×350 và Escape.
  - 9 xác nhận mở chat overlay không làm đổi chiều rộng body.
  - 9 chạy rig bốn tư thế chân, ngủ/tỉnh và hai cổng dịch chuyển.
  - 6 WebGL lỗi, pause khi tab ẩn, import chậm, Bỏ qua và login thất bại.
- Không có uncaught page error trong các bộ kiểm tra. Các response 401/503
  có chủ đích và Socket bị chặn là fixture kiểm lỗi, không phải bằng chứng
  kiểm nghiệm mô hình AI hay dịch vụ ngoài.
- Frontend/API/Ollama cục bộ đã trả HTTP 200 khi kiểm tra runtime.
  `git diff --check` đạt; `backend-dotnet/` không có thay đổi. Không commit/push.

Ảnh/log QA nằm trong `output/playwright/` đã được ignore, ví dụ
`context-v3-galaxy-1440.png`, `context-v3-intro-finale.png`,
`context-v3-top-crossed.png`, `context-v3-side-hologram.png`,
`context-v3-check-final.log` và `context-v3-build-final.log`.
