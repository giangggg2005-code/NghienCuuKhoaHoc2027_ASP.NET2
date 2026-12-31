# 89 — Cột phụ theo nội dung, thông báo nổi và hai tư thế cáo vector

Ngày 31/12/2026. Yêu cầu mới thay điều kiện “thông báo cũng tạo cột phụ” ở
tài liệu 85; giữ bộ sprite khi chạy/nhảy, API, backend và các thay đổi sẵn có.

## Điều kiện hiển thị

- `hasSecondaryMenu` chỉ được tính từ các nhóm menu của trang hiện tại có
  phần tử thật; không dùng số thông báo để quyết định có cột hay không.
- Có menu và cột đang mở: Grid giữ cột phải trong luồng bố cục, nội dung
  chính co lại. Thông báo thật được portal vào slot dưới cùng của cột.
- Trang không có menu: không render aside hoặc nút ba chấm của cột phụ;
  Grid trở về một cột, nội dung chính nhận lại chiều rộng. Thông báo chuyển
  sang khung nổi góc dưới phải. Người dùng tự thu cột cũng nhận fallback này.
- Không có thông báo: không render khung nổi; slot thông báo trong cột ẩn
  hoàn toàn, không để khoảng trống. Không gọi API mới, sao chép store hoặc
  nhân đôi một thông báo ở hai vị trí.
- Theo bổ sung của chủ dự án, chat AI nhỏ được phép nổi đè lên body. Mở/đóng
  chat không giữ gutter ngang hoặc làm nội dung co lại; chỉ cột phụ thật mới
  thay chiều rộng bố cục. Giữ khoảng cuộn an toàn dưới trang và nút về đầu trang.
- Giữ dữ liệu đọc/chưa đọc, liên kết mở hồ sơ/cảnh báo và callback đóng cũ.
  Thông báo đã đóng không hiện lại khi đổi vị trí trong cùng phiên giao diện.
- Khung nổi đo viewport/chat qua observer và sự kiện resize/scroll, không
  có vòng lặp riêng. Ưu tiên ở trên chat; nếu còn đủ chỗ thì nằm bên cạnh.
  Ở viewport thấp, thu thành nút có số thông báo thật; bấm để xem đầy đủ,
  Escape/Thu gọn trả focus về nút. Header chat bám trong khung ở màn hình
  thấp để nút đóng/phóng to không bị cuộn ra ngoài khi focus ô soạn.

## Cáo vector

`FoxPerch` dùng path/ellipse SVG thật với viewBox 128×128 của avatar; không
còn nhúng ảnh PNG để tạo đầu của hai tư thế tỳ/bám. Bộ PNG/sprite sheet gốc
vẫn phục vụ di chuyển và các trạng thái bên ngoài hai tư thế này.

| Tình huống | Tư thế |
| --- | --- |
| Cột phụ mở | Đứng lệch sau mép trái, vai/thân bị cột che tự nhiên; một tay bám cạnh đứng, tay còn lại có thể vẫy |
| Không có cột, mở chat nhỏ | Cổ/vai nối liền đầu, hai cẳng tay khoanh khít viền trên; thân dưới khuất sau khung |
| Mở chat nhỏ trong lúc cột vẫn hiện | Giữ cáo bám cột, chừa khoảng giữa chat và cột |
| Trang AI có chat nhúng và menu phụ | Giữ tư thế bám cột; mở rộng toàn cửa sổ vẫn dùng luồng neo riêng hiện có |

Điểm tiếp xúc trong hệ tọa độ SVG: cạnh đứng `(86,84)`, cạnh trên `(64,100)`.
Tọa độ tính từ DOM thực, độc lập với chuyển động đầu. Các phần cổ, vai, áo,
khuỷu tay, cẳng tay, bàn tay và tai có lớp riêng; đường nét và mảng sáng/tối
dùng token `--pd-*` xanh–vàng hiện hành.

Mũ/kính là phần tử con của nhóm đầu có ID riêng `fox-perch-…-head-group`
và `data-part="head-group"`, tránh trùng ID khi có nhiều avatar. Vành mũ
ôm giữa hai tai, giữ bóng tiếp xúc và nếp sáng; nghiêng đầu không làm mũ trượt.

Giữ ánh nhìn, ngó nghiêng, chớp mắt 3–5 giây, vẫy tay, ngủ, hover, portal,
kéo thả/rơi và biểu cảm theo request thật. Đồng tử và đầu chuyển động qua
CSS variables trong bộ rAF hiện có, không gọi setState theo pointer/frame.
Biểu cảm suy nghĩ/lỗi/hoàn tất vẫn lấy từ trạng thái AI; giảm chuyển động,
tắt tự di chuyển và tab ẩn giữ cơ chế dừng. Không transform tổ tiên fixed.

## File cập nhật

| File từ Git root | Nội dung |
| --- | --- |
| `frontend/src/ui/SecondaryMenu.tsx` | `hasSecondaryMenu`, chuyển portal thông báo, khung nổi và chế độ gọn |
| `frontend/src/styles/secondary-panel.css` | Bố cục/thị giác khung nổi, nút gọn, khoảng tránh giữa chat và cột |
| `frontend/src/styles/layout-system.css` | Bỏ gutter ngang dành riêng cho chat nhỏ, giữ body khi mở chat |
| `frontend/src/features/ai-interview/FoxPerch.tsx` | Vẽ hai tư thế và đầu hoàn toàn bằng vector |
| `frontend/src/features/ai-interview/mascot-rig.css` | Hiển thị từng tư thế, mắt, nét mặt, cánh tay tự do |
| `frontend/src/features/ai-interview/mascot-rig.ts` | Điểm tiếp xúc của bàn tay bám cạnh đứng |
| `frontend/src/features/ai-interview/InteractiveMascot.tsx` | Nối rig vector, giữ ảnh/state cũ cho các tư thế khác |
| `frontend/src/features/ai-interview/useGameCompanion.ts` | Neo theo cột/chat, ánh nhìn vector và ưu tiên chat nhúng |
| `frontend/src/features/ai-interview/portal-warp.css` | Giữ header chat trong viewport thấp |
| `frontend/test/mascot-rig.test.js` | Kiểm điểm tiếp xúc theo anchor dùng chung |

Không sửa `backend-dotnet/`, dependency, sprite nguồn, routing hoặc payload.
Không stage/commit/push và không ghi dữ liệu QA vào database Dev.

## Kiểm chứng

- `npm run check:frontend`: TypeScript đạt, 106/106 kiểm thử.
- `npm run build:frontend`: thành công, còn cảnh báo chunk lớn hiện có.
- `npm run check:architecture`: 229 file nguồn, không vòng import.
- `npm run check:mcp`: smoke đạt, review 0 lỗi/37 cảnh báo hiện có.
- 71 kiểm tra Chrome với React/router thật và API fixture trong phiên riêng:
  - 16 kiểm tra có/không có menu, chiều rộng body, vị trí/thao tác thông báo,
    điểm neo hai tư thế, bản nháp chat và đóng/mở liên tục.
  - 27 kiểm tra responsive 1440/1366/390/360px, sáng/tối, reduced-motion,
    vị trí thông báo và bốn vai trò student/lecturer/expert/admin.
  - 10 kiểm tra pending/complete/lỗi/phục hồi qua gửi chat từ frontend,
    giữ menu, mở/đóng chat, spam toggle và kéo thả/rơi.
  - 9 kiểm tra đồng tử theo chuột, vẫy tay qua tín hiệu unread hiện có,
    chớp mắt bằng đồng hồ trình duyệt, tab ẩn, tắt chuyển động,
    viewport 390×350, xem thông báo gọn và Escape trả focus.
  - 9 kiểm tra bổ sung tại 1440/1366px: chat đè lên body khi có/không có cột
    phụ, đo chiều rộng nội dung sau khi trừ padding trước/sau mở chat và lỗi JS.
- Hai tư thế được xem ở kích thước lớn; không còn `<image>` trong rig tỳ/bám.
  Kiểm tra cuối không có uncaught JavaScript page error. HTTP lỗi trong ca
  error/chat và socket bị chặn là fixture QA có chủ đích, không phải lỗi runtime.

Ảnh/log/script: `output/playwright/secondary-v2-*` (Git ignore). Kết quả UI
không thay cho việc nghiệm thu lại model AI hay backend thật.
