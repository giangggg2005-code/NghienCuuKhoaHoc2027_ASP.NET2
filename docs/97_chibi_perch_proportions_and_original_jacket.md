# 97 — Chibi tỳ chat: đầu, cổ, áo khoác và hai tay đồng bộ

Theo yêu cầu mới, chỉnh cả thân/cổ/vai/tay thay vì giữ nguyên thân cũ của 96.

- Đầu dùng PNG chibi gốc, giảm scale đồng đều từ 1.4 xuống 1.1 (khoảng 21%).
  Neo cằm `(60,80)`, cổ áo `(60,84)`, có một đoạn cổ trắng ngắn ở giữa.
  Tinh chỉnh tiếp theo yêu cầu “nhỏ lại chút nữa”: đầu giảm riêng xuống 1.0
  (thêm khoảng 9%), áo giữ scale 1.1 và điểm nối cổ/tay không đổi.
  Yêu cầu sau đó “giữ nguyên và bỏ khúc cổ”: xóa hẳn layer cổ, hạ neo cằm
  xuống `(60,85)` để chồng nhẹ lên cổ áo `(60,84)`, giữ tỷ lệ đầu/áo/tay.
- Áo khoác lấy trực tiếp từ `mascot-idle.png`, cùng ảnh dùng ở các tư thế khác:
  giữ cổ áo xanh, viền vàng, sơ mi và huy hiệu. Mask chỉ lấy thân/vai; loại tay
  buông và mảnh đuôi thừa trước khi ghép cẳng tay đang tỳ.
- Vai nối vào tay áo nhỏ hơn, màu và viền tay áo dùng cùng gradient xanh–vàng.
  Bàn tay giảm bán kính ngang 7.5 → 4.8, dọc 5.5 → 3.7; bỏ miếng trắng hình
  đệm tay lớn, thêm nếp ngón nhẹ. Tay vẫy cũng thu nhỏ và đổi pivot theo vai.
- Hai tay neo ở `(47,110.8)` và `(73,110.8)`, đáy vẫn `y=114.5`. Phép dịch
  `(4,-14.5)` giữ điểm tỳ thật trên chat `y=100` như trước.
- Đầu/cổ/áo chung group thở/nhìn theo chuột. Giữ sách ma thuật, hologram,
  biểu cảm thật, di chuyển, portal, menu và API. Không sửa bitmap, backend hoặc
  thêm dependency; áo tái sử dụng tài nguyên đã preload.

File sửa trong `frontend/src/features/ai-interview/`: `FoxPerchPortrait.tsx`,
`FoxPerch.tsx`, `mascot-rig.ts`, `mascot-rig.css`.

Kiểm chứng: `check:frontend` đạt TypeScript và 110/110 bài kiểm tra;
`build:frontend` thành công (còn cảnh báo chunk lớn đã có); architecture đạt
231 source/không vòng import; MCP review 0 lỗi/36 cảnh báo toàn UI kit.
Chrome/API fixture: 18 kiểm tra tỷ lệ/neo, áo gốc, sách/3D, chờ AI, hoàn tất,
lỗi, main chat và tắt chuyển động; 4 kiểm tra portrait ở 390×844, 360×844,
360×640 và reduced motion. Đo mobile: cổ ngắn 2.5px giữa cằm/cổ áo, hai tay
lệch viền 0px, lệch trục 0px, không tràn ngang. Không có uncaught page error
trong luồng chính. Đây là kiểm chứng UI qua fixture, không là nghiệm thu AI.

Ảnh Git ignore: `output/playwright/foxfit-three-poses-final.png`,
`foxfit-rest-final.png`, `foxfit-rest-360-640.png` và các ảnh `foxfit-*` cùng thư mục.
