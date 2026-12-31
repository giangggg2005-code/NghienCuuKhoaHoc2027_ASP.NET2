# 94 — Khôi phục sách ma thuật và cáo tỳ chat liền mạch

> Tư thế tỳ chat được thay tiếp bằng SVG căn đồng trục theo mẫu người dùng
> trong [95](95_perch_alignment_from_user_svg.md). Sách/hologram và PNG gốc
> vẫn giữ bản sửa tại tài liệu này.

Ngày 31/12/2026. Người dùng xác nhận tư thế bị lỗi là khoanh tay/tỳ lên viền
khung chat, không phải hai frame ngồi nghỉ của sprite sheet.

## Nguyên nhân và bản sửa

- Rig trước che ảnh `mascot-thinking.png` vốn có sách xanh phát sáng, rồi thay
  bằng sách SVG thông thường. Bộ chọn ưu tiên “phân tích” trước “báo cáo”, cộng
  với lựa chọn ban đầu ngẫu nhiên, khiến tư thế sách không xuất hiện ổn định.
- `FoxStudyProps.tsx` dùng lại nguyên ảnh thinking đã preload: mặt tập trung,
  sách ma thuật và bàn tay gốc. Khi neo chat, ảnh căn cùng đường tựa; khi đứng
  độc lập dùng nguyên tư thế toàn thân. Giữ trang lật, ký hiệu sáng nhẹ và
  màn hình hologram có chiều sâu. Không sửa/tạo lại các PNG.
- Câu hỏi thông thường mặc định dùng sách. Đọc/sửa nội dung, tài liệu, báo cáo
  ưu tiên sách, kể cả “phân tích nội dung báo cáo”. Yêu cầu màn hình/3D/hologram
  rõ ràng ưu tiên màn hình; biểu đồ/tiến độ/số liệu vẫn dùng hologram.
- `FoxPerch.tsx` giữ chung đầu, cổ và phần áo trong một ảnh nguồn chỉ dịch
  chuyển; bỏ thân vẽ thay thế và scale riêng 0.82. Cắt dưới phần ngực, không
  cắt tại cằm. Biên mask loại đầu đuôi thừa cạnh khuỷu tay nhưng giữ cổ/áo.
- Hai cẳng tay vẽ lại bám đúng vai áo và đường tựa `(64,100)`. Phần đầu–áo
  chuyển động cùng nhau, giữ tỷ lệ gốc. Mũ đi cùng layer ảnh. Biểu cảm happy
  dùng đôi tay giơ sẵn trong ảnh, không chồng thêm đôi tay khoanh.

Chỉ thay trình bày và bộ chọn tư thế cục bộ. Không thêm API, dependency hoặc
sửa backend, đăng nhập, intro, routing, sprite di chuyển và menu phụ.

## File

Trong `frontend/src/features/ai-interview/`: `FoxPerch.tsx`, `FoxStudyProps.tsx`,
`InteractiveMascot.tsx`, `mascot-rig.ts`, `mascot-rig.css`, `companion-peek.ts`,
`useGameCompanion.ts`. Kiểm tra hồi quy ở `frontend/test/companion-peek.test.js`
và `frontend/test/mascot-rig.test.js`.

## Kiểm chứng

- `npm run check:frontend`: TypeScript đạt, 110/110 bài kiểm tra.
- `npm run build:frontend`: thành công; còn cảnh báo chunk lớn đã có.
- `npm run check:architecture`: 230 source, không vòng import.
- `npm run check:mcp`: smoke đạt; review 0 lỗi, 36 cảnh báo toàn UI kit.
  Lần đầu tsx lỗi truy vấn userInfo trong sandbox trước khi chạy; chạy lại
  với quyền thực thi ngoài sandbox đạt.
- Chrome với API fixture: 19 kiểm tra nhập/chờ/trả lời/lỗi, nguồn sách gốc,
  liền đầu–cổ–áo, điểm tựa tay, không thêm tay khi happy, hologram, hai khung
  chat chính/nhỏ, mobile 360/390px và reduced motion/tắt chạy nhảy; thêm 2
  kiểm tra ngủ sau ba phút/tỉnh và đọc tiếp. Không có uncaught page error.
  Socket bị chặn chủ động trong fixture; đây không phải nghiệm thu backend AI.
- `git diff --check` đạt; không có diff backend hay sáu PNG/sprite gốc.

Ảnh đối chiếu đã xem trực quan:
`output/playwright/foxrepair-three-poses-final.png` (ba tư thế phóng lớn),
`foxrepair-rest-final.png`, `foxrepair-magic-book-1440.png` và các ảnh
`foxrepair-hologram-*`, `foxrepair-complete-1440.png` cùng thư mục (Git ignore).
