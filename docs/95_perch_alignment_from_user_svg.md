# 95 — Căn đầu–thân cáo tỳ chat theo SVG người dùng cung cấp

> Người dùng xác nhận khớp cổ/thân đạt nhưng muốn giữ diện mạo chibi gốc.
> Bản tiếp theo tại [96](96_original_chibi_face_on_aligned_perch.md) giữ nguyên
> thân/tay của rig này và thay riêng phần mặt SVG bằng ảnh chibi gốc.

Nguồn: đoạn HTML “Demo Linh Vật Trợ Lý AI — Đã Căn Khớp Tỷ Lệ” người dùng gửi
qua tệp đính kèm. Chỉ chuyển thể phần SVG/cách căn; không nhúng trang demo,
Tailwind CDN, font ngoài, bảng so sánh hoặc thanh trượt vào workspace.

## Triển khai

- `FoxPerchPortrait.tsx`: chuyển SVG mẫu sang React, dùng token `--pd-*`.
  Đầu và thân đều có trục nguồn `x=60`. Vai bắt đầu tại `y=75`, cằm ở `y=84`,
  chồng 9 đơn vị để cổ/áo nối liền. Chúng chung một group chuyển động; bỏ
  phương án ghép đầu PNG với thân/tay khác tỷ lệ trong tư thế tỳ chat.
- Giữ tư thế hai cẳng tay khoanh, hai bàn tay tỳ đều lên viền. Đáy hai tay
  ở `(41,114.5)` và `(79,114.5)`. Phép dịch `(4,-14.5)` đưa trục về `x=64`,
  đưa đáy tay về `y=100`, trùng điểm neo hiện có trong viewBox 128×128.
- Mũ/phụ kiện là con của group đầu. Mũ mùa đông lấy đường cong ôm trán từ
  mẫu; giữ điều kiện mùa/tháng, tốt nghiệp và kính theo ngữ cảnh hiện có.
- Đầu–áo chỉ thở bằng phép dịch rất nhỏ; mắt chớp và tai chuyển động riêng
  bằng biến CSS do rAF hiện có cập nhật. Không setState theo frame, không
  thêm timer/vòng lặp, không scale riêng đầu so với thân. Tôn trọng tab ẩn,
  reduced motion, tùy chọn tắt chuyển động và menu mở.
- `FoxPerch.tsx` chỉ chọn portrait mới cho nghỉ trên chat; giữ riêng phần
  ảnh gốc phục vụ hologram. Sách ma thuật dùng nguyên ảnh thinking và hai
  PNG sprite sheet di chuyển không đổi. Không đổi API/backend/intro/menu.

File tạo: `frontend/src/features/ai-interview/FoxPerchPortrait.tsx`.
File sửa trong cùng thư mục: `FoxPerch.tsx`, `mascot-rig.css`,
`useGameCompanion.ts`. Không thêm dependency.

## Kiểm chứng

- `npm run check:frontend`: TypeScript đạt, 110/110 bài kiểm tra.
- `npm run build:frontend`: đạt; còn cảnh báo chunk lớn đã có.
- `npm run check:architecture`: 231 source, không vòng import.
- `npm run check:mcp`: smoke đạt, review 0 lỗi/36 cảnh báo toàn UI kit.
- Chrome/API fixture: 18 kiểm tra đồng trục, cổ/vai nối liền, điểm tỳ tay,
  mũ trong đầu, hover/thở, sách/hologram, chờ AI, hoàn tất/lỗi, main chat,
  tắt chuyển động/reduced motion. Thêm 4 kiểm tra portrait tại 390×844,
  360×844, 360×640 và tĩnh sau khi media reduced-motion cập nhật.
  Đo thực tế mobile: lệch tâm 0px, điểm tỳ hai tay lệch 0px, cổ/vai chồng
  5.625px. Không tràn ngang. Không có uncaught page error trong luồng chính.
- Kiểm tra git không có diff backend hay sáu PNG/sprite gốc.

Ảnh/log nằm trong thư mục Git ignore `output/playwright/foxaligned-*`.
Ảnh đối chiếu: `foxaligned-three-poses-final.png`; tư thế thật trên chat:
`foxaligned-rest-1440.png`, `foxaligned-rest-390-844.png`,
`foxaligned-rest-360-844.png`, `foxaligned-rest-360-640.png`.
