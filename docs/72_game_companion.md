# 72 — Cáo đồng hành có sprite và vật lý 2D (30/12/2026)

Phạm vi chỉ frontend. Giữ backend-dotnet, API/payload, quyền, URL, khả năng AI,
dependency và bốn ảnh trạng thái AI đã có. Những thay đổi khác trong worktree
được giữ nguyên. Đây là cấu hình trình bày cục bộ, không phải quy định học vụ.

## Tài nguyên

Hai sheet tạo bằng built-in imagegen từ mẫu cáo xanh–vàng hiện tại; xuất alpha
trực tiếp để tránh nền trắng. Chuẩn hóa các ô bằng cùng hệ số tỷ lệ, căn đáy–giữa,
giữ chi tiết tai/đuôi/chân, xử lý màu viền bán trong suốt để tránh viền trắng.

| Tệp ở frontend/src/assets/mascot | Kích thước | Hàng trên | Hàng dưới |
| --- | --- | --- | --- |
| mascot-locomotion.png | 2048×1024, 4×2 ô 512px | 4 pha chạy | 2 đứng/chớp mắt, 2 ngồi |
| mascot-acrobatics.png | 2048×1024, 4×2 ô 512px | lấy đà, bật lên, rơi, tiếp đất | 2 trèo, bám, vẫy |

PNG có alpha thật. Đường đáy của foreground đo được ở hàng 482–483 của mỗi ô;
chênh lệch tối đa 1 pixel, không cắt mất hình. Bốn PNG AI cũ được đối chiếu hash
trước/sau và không thay đổi. Các prompt/nguồn nằm trong README của thư mục ảnh.

## Bộ điều khiển

- `companion-physics.ts`: máy trạng thái thuần, gravity 1100px/s², tích phân
  deltaTime; bước tối đa 50ms để tránh nhảy xa sau một frame bị chậm. Có idle,
  sit, walk, run, jump, fall, land, climb, hang, wave và drag. Chu kỳ nghỉ 2–5s.
- `useGameCompanion.ts`: một vòng rAF cập nhật ref/CSS variables, không gọi
  setState mỗi frame. Bật/tắt là state React thông thường, lưu localStorage
  theo tài khoản/vai trò; đây chỉ là tùy chọn trình bày, không là quyền.
- `GameCompanion.tsx` / `game-companion.css`: background-position thật trên
  sheet, mốc 10fps; các pha idle/sit/hang có thể giữ frame lâu hơn để nghỉ/chớp
  mắt tự nhiên. Không đặt transform trên ancestor của dock fixed. Bộ điều khiển
  chỉ di chuyển button nhân vật; panel chat vẫn là sibling độc lập.
- `game-sprite-assets.ts`: preload/decode dùng chung hai sheet. Nếu tải thất
  bại, giữ avatar AI hiện có; không làm mất nút mở chat.

Chạm mép có thể bám rồi trèo lên; sau đó trèo xuống hoặc bám/vẫy rồi thả rơi.
Gait phase được giữ khi tiếp tục chạy/đổi tốc độ. Nhảy có lấy đà và tiếp đất,
co giãn nhẹ, bóng chiếu xuống đáy co/mờ theo độ cao, ba hạt bụi khi chạy/đáp.

## Tương tác và ưu tiên

- Chỉ hitbox nhân vật và các điều khiển nhận pointer; wrapper không chặn trang. Kéo bằng
  pointer capture; vượt 6px mới tính là kéo. Click sau kéo bị chặn để tránh mở
  chat; pointercancel và cleanup có giải phóng capture/listener/rAF/timer.
- Hover hoặc focus bàn phím dừng vị trí và frame. Mở chat/Canvas/chi tiết neo
  nhân vật về header panel; giữ chuyển động dock hiện có và focus/Escape.
- Processing, warning, error và complete của phản hồi AI đang xem dùng đúng PNG
  trạng thái cũ, dừng đi dạo. Cảnh báo từ thông báo tồn đọng vẫn hiện qua huy
  hiệu/bong bóng/menu nhưng không giữ cáo đứng yên vô thời hạn (xem [75](75_mascot_unread_warning_motion.md)).
  Khi tắt tự di chuyển, cáo dùng frame ngồi tĩnh ở góc.
- Tab ẩn dừng loop, không cộng dồn thời gian. Reduced motion dừng cả loop và
  chuyển động CSS, giữ hình tĩnh. Bật lại tiếp tục bằng deltaTime mới.
- Resize/VisualViewport cập nhật biên. Mobile giới hạn dải đáy 140px, trèo tối
  đa 64px, nhảy thấp hơn; lúc nhập form ngoài chat, tạm ẩn phần đồng hành game
  để không che form. Ảnh cảnh báo/xử lý AI vẫn được ưu tiên hiển thị.

## Kiểm chứng

- `npm run check:frontend`: 72/72 test, gồm 9 test mới cho vật lý, 60/120Hz,
  thứ tự frame, giữ pha chạy, biên, hai phía tường và mô phỏng dài có seed.
- `npm run build:frontend`: thành công; vẫn có cảnh báo bundle >500 kB.
- `check:architecture`: 205 tệp, không có vòng import.
- MCP review: 0 lỗi, 31 cảnh báo ở phần ngoài phạm vi như trước.
- Chrome QA: 22 kiểm tra tương tác và 11 kiểm tra frame/hai phía tường qua,
  gồm drag/fall không mở chat, hover, preference, ưu tiên AI, tab ẩn, reduced
  motion, 360/390px, alpha và baseline. Nhánh tường dùng random có kiểm soát
  trong phiên QA để kiểm chứng lặp lại; không thay random của ứng dụng thật.

QA chạy component thật với API mô phỏng trong browser riêng; không là kiểm
chứng Ollama/SQL hay UAT. Lỗi WebSocket do Chrome giới hạn mạng cục bộ trong
phiên QA không được coi là nghiệm thu realtime. Không seed/reset DB.
Script, báo cáo và ảnh `game-*.png/json` nằm ở output/playwright (Git bỏ qua).

Menu điều khiển, công tắc, thu nhỏ tạm thời và kiểm chứng tiếp theo:
[73 — Menu phụ điều khiển cáo](73_companion_quick_menu.md).
