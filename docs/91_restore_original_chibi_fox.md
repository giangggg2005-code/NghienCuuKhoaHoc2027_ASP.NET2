# 91 — Khôi phục cáo chibi gốc

> Yêu cầu tiếp theo đã sửa tư thế khoanh tay và bỏ núp sau cột phụ;
> xem [92](92_chibi_chat_perch_without_sidebar_peeking.md).

Ngày 31/12/2026. Chủ dự án yêu cầu trả lại ngoại hình cáo dễ thương trước
lần vẽ rig vector ở tài liệu 90. Dùng lại đúng tài nguyên sẵn có; không tạo
ảnh mới, sửa/nén PNG, thêm dependency hoặc đổi các trang chức năng.

- Avatar và bốn biểu cảm dùng `mascot-idle/thinking/happy/alert.png` gốc,
  preload/decode trước khi chuyển ảnh.
- Chạy/đi, ngồi, nhảy/rơi, trèo/bám dùng lại hai sheet
  `mascot-locomotion.png` và `mascot-acrobatics.png`, 10 fps như trước.
- Khi núp cạnh menu hoặc tỳ tay trên chat, giữ khuôn mặt chibi gốc, căn cùng
  điểm cằm và phối với cổ áo/tay bo tròn trước đây. Mũ vẫn nằm trong group đầu.
- Trả kích thước actor về 72px desktop, 64px mobile/khung mở rộng.
- Giữ vị trí neo, menu phụ, thông báo, chat/API, kéo thả/trọng lực, portal,
  sách/hologram, ngủ gật và chế độ giảm chuyển động. Intro một nút Bỏ qua,
  chờ một giây sau chữ và điều hướng Tổng quan không thay đổi.

File cập nhật: `InteractiveMascot.tsx`, `FoxPerch.tsx`, `GameCompanion.tsx`,
`mascot-rig.css`, `mascot-rig.ts`, `useGameCompanion.ts` trong
`frontend/src/features/ai-interview/`; `frontend/src/workspace/ai-assistant.tsx`
và bỏ hai kiểm thử khớp vector không còn sử dụng trong
`frontend/test/mascot-rig.test.js`.

Kiểm chứng: `npm run check:frontend` đạt TypeScript và 107/107 bài kiểm tra;
`npm run build:frontend` thành công, còn cảnh báo chunk lớn đã có.
32 kiểm tra Chrome với API fixture trong phiên riêng: 16 về neo/menu/chat,
10 về request xử lý/thành công/lỗi và kéo thả, 6 về ảnh gốc/preload/sprite,
mobile 360/390px và reduced motion. Không ghi database Dev.

Ảnh đối chiếu: `output/playwright/chibi-restore-detail.png`;
log check/build: `output/playwright/chibi-restore-{check,build}.log` (được ignore).
Không có thay đổi trong `backend-dotnet/` hoặc sáu ảnh nguồn của nhân vật.
