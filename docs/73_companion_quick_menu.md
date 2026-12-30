# 73 — Menu phụ điều khiển cáo (30/12/2026)

Menu thay nút ghim đơn lẻ bằng bảng điều khiển cạnh nhân vật. Phạm vi chỉ
frontend; giữ bộ máy vật lý, trạng thái AI, API/payload và backend hiện hành.
Không thêm dependency, không thay đổi các sửa đổi khác trong worktree.

## Tài nguyên giữ nguyên

Hai sheet RGBA 2048×1024, 4 cột × 2 hàng, mỗi ô 512px:

- `frontend/src/assets/mascot/mascot-locomotion.png`: chạy, đứng và ngồi.
- `frontend/src/assets/mascot/mascot-acrobatics.png`: nhảy/rơi, trèo/bám.

Đã căn đáy–giữa và khử viền ở bước trước theo [72](72_game_companion.md).
Lần này không tạo lại ảnh; bốn PNG idle/thinking/happy/alert vẫn dùng đúng
trạng thái hội thoại. Menu tái sử dụng avatar này trong header mini.

## Hành vi

- Desktop hover trễ 170ms, rời 250ms để đi qua khoảng cách giữa cáo và menu.
  Hover không chiếm focus. Bấm `…`, chuột phải, Shift+F10 hoặc phím menu ngữ
  cảnh mở trực tiếp và focus nút chính; ArrowDown trên `…` cũng mở menu.
- Escape/đóng trả focus về đúng nút mở. Click ngoài đóng menu; trường vừa được
  click vẫn nhận focus. Tab giữ hành vi tự nhiên vì đây là popover không modal.
  Menu đóng còn giữ 180ms cho hiệu ứng thoát nhưng đã inert/aria-hidden.
- Header là tên/avatar và trạng thái thật: sẵn sàng, xử lý, cảnh báo, lỗi hoặc
  vừa trả lời xong. Không bổ sung năng lực/trạng thái AI giả.
- CTA **Mở trợ lý AI** mở chat và khôi phục nhân vật nếu đang thu nhỏ; khi chat
  đã mở, chỉ đưa focus về ô soạn, giữ bản nháp và trạng thái hội thoại.
- Switch **Tự do chạy nhảy** lưu tùy chọn trình bày cục bộ theo tài khoản/vai
  trò; khi tắt, cáo về góc và dùng frame ngồi tĩnh. Mở menu dừng vị trí/frame
  hiện tại để người dùng thao tác dễ dàng. Kéo nhân vật không kích hoạt hover.
- **Về góc phải dưới** tắt tự di chuyển và đưa nhân vật về góc. Tạm vô hiệu hóa
  mục này khi chat mở để giữ vị trí neo ở header chat.
- **Ẩn tạm thời** thu thành icon 44px ở góc; menu vẫn có **Hiện lại nhân vật**.
  Đây là trạng thái tạm trong lần mở trang, không lưu vào tài khoản. Mục này
  chỉ xuất hiện khi chat đóng.

## Thị giác, tọa độ và hiệu năng

Menu portal dưới body, wrapper fixed không transform, pointer-events:none;
hitbox cáo, trigger và menu nhận pointer. Nền kính dùng --pd-glass-surface,
blur 12px, viền/shadow/radius/màu đều lấy token --pd-*. Có fallback nền đặc và
forced-colors. Mũi tên nằm ngoài mặt kính bo góc, trỏ về nhân vật.

Thuật toán xét bốn phía, phạt phần tràn/che cáo/che trigger, rồi giới hạn theo
VisualViewport. Menu có cuộn nội bộ khi bàn phím/viewport thấp. Arrow căn theo
tâm nhân vật và tránh góc bo. Trigger tối thiểu 40px; nút đóng 36px; các hàng
40px trở lên; focus-visible dùng outline rõ ràng.

Một loop rAF theo dõi vị trí cáo đang di chuyển, cập nhật CSS variables trực
tiếp, không setState mỗi frame. Khi cáo dừng, loop nghỉ sau khoảng chuyển dock;
ResizeObserver theo dõi kích thước và sự kiện viewport cập nhật vị trí.
Cleanup listener/observer/rAF/timer khi unmount. Tab ẩn đóng menu/dừng loop.
Reduced motion không chạy loop định vị liên tục hoặc animation; thay đổi tọa
độ vẫn cập nhật theo sự kiện. Hiệu ứng mở/đóng 180ms chỉ dùng transform/opacity.

## Tệp triển khai

| Tệp | Thay đổi |
| --- | --- |
| frontend/src/features/ai-interview/CompanionQuickMenu.tsx | Header, CTA, switch, hành động phụ, portal và accessibility |
| frontend/src/features/ai-interview/useCompanionQuickMenu.ts | Hover/keyboard/focus, đóng ngoài, đo và theo dõi vị trí |
| frontend/src/features/ai-interview/companion-menu-layout.ts | Tính vị trí/arrow tránh tràn viewport |
| frontend/src/features/ai-interview/companion-quick-menu.css | Kính mờ, arrow, hiệu ứng, switch và icon thu nhỏ |
| frontend/src/features/ai-interview/useGameCompanion.ts | Tạm dừng khi thao tác menu, hành động về góc |
| frontend/src/features/ai-interview/game-companion.css | Bỏ style nút ghim cũ |
| frontend/src/workspace/ai-assistant.tsx | Nối menu với launcher/dock/chat và thu nhỏ tạm thời |
| frontend/test/companion-menu-layout.test.js | Kiểm tra hình học bốn góc, arrow, mobile và VisualViewport |

## Kiểm chứng

- `npm run check:frontend`: TypeScript và 77/77 test qua; 5 test mới gồm
  1.000 trường hợp kích thước/tọa độ có seed.
- `npm run build:frontend`: thành công; cảnh báo bundle lớn hơn 500kB vẫn có.
- `npm run check:architecture`: 208 tệp nguồn, không vòng import.
- MCP review: 252 tệp, 0 lỗi; 31 cảnh báo ở phần khác như trước.
- Chrome: 52 kiểm tra qua, gồm hover/delay, chuột phải, Shift+F10, focus,
  click ngoài, kéo không tự mở menu, preference, thu nhỏ/khôi phục, dock và giữ
  bản nháp, trạng thái pending/complete/warning/error, bốn góc kéo thực tế,
  1440px và 360/390px, viewport cao 280px, reduced motion và tab ẩn.
- Context mobile mô phỏng thiết bị cảm ứng: chạm mở, switch và mở chat qua.
  Chữ trong menu đo contrast >=4.5:1 ở nền sáng/tối, kể cả hai cực nền phía sau
  mặt kính; blur và vùng bấm cũng được kiểm qua computed style/hình học.

QA dùng component thật với API mô phỏng chỉ trong trình duyệt, không phải
nghiệm thu AI/SQL thực tế. Không có JavaScript page error trong các thao tác;
lỗi tài nguyên mạng của phiên QA gồm WebSocket bị giới hạn và phản hồi 503 chủ
động dùng kiểm trạng thái lỗi. Không thay API để kiểm thử, không seed/reset DB.
Script/ảnh/báo cáo `quickmenu-*` nằm tại output/playwright, Git bỏ qua.

Chatbot mở từ menu/nhân vật được nối chung với BT-AI-03 theo
[74 — Chatbot dùng chung](74_shared_mascot_ai_chat.md).
