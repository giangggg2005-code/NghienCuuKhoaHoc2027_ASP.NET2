# 93 — Đọc sách, hologram và đầu chibi giữ tỷ lệ gốc

> Bản sửa tiếp theo về sách ma thuật gốc và giữ liền đầu–cổ–áo nằm ở
> [94](94_restore_magic_book_and_connected_perch.md). Các mô tả ghép đầu,
> scale thân 0.82 và chọn ngẫu nhiên/luân phiên dưới đây là lịch sử.

Ngày 31/12/2026. Giữ sáu PNG/sprite nguồn, API, backend, intro và việc bỏ núp
sau cột phụ. Không thêm dependency.

- Ô nhập câu hỏi thật được đánh dấu `data-ai-composer`. Tư thế đọc giữ khi
  ô còn nội dung và đang focus; không tự tắt sau 1.8 giây ngừng gõ. Khi rời
  ô nhập có khoảng chờ ngắn, xóa câu hỏi thì về nghỉ.
- Đọc sách cho nội dung/tài liệu/báo cáo; hologram cho biểu đồ/tiến độ/3D;
  câu khác luân phiên. Giữ lựa chọn khi gửi câu hỏi, tiếp tục hoạt ảnh trong
  thời gian request thật chờ trả lời. Nhập bản nháp không giả trạng thái AI
  đang xử lý. Lỗi, cảnh báo phản hồi và hoàn tất vẫn ưu tiên hơn đạo cụ.
- Hoạt động trên chat nhỏ, trang AI chính và khung chi tiết. Trạng thái
  `study` tách khỏi việc tỳ lên viền, nên không bị giới hạn chỉ chat nhỏ.
- Sách có trang lật và cử động đầu đọc; màn hình SVG có phối cảnh, hai lớp
  kính xanh–vàng, lưới, quét, dữ liệu trang trí, vòng xoay và tay thao tác
  liền với cẳng tay. Đây là đồ họa, không phải số liệu dự án mới.
- Giữ tỷ lệ gốc của đầu PNG, scale X/Y bằng nhau, bỏ lớp tô đè mắt. Cằm ở
  `(64,83)`; thân/tay thu 0.82 quanh điểm tựa `(64,100)`, bỏ khối cổ rời.
  Đầu tựa sát áo/tay hơn; mũ vẫn là con của đầu. Không bóp/kéo mặt theo gõ phím.
- Khi neo chat: actor 96px desktop, 80px mobile; khi đi tự do giữ kích thước
  cũ. Hình ảnh vẫn nằm trong viewport, tay giữ điểm tựa trên chat.
- Tắt chạy nhảy/reduced motion vẫn nhận tư thế đọc tĩnh. Tab ẩn dừng rAF.
  Sau ba phút không hoạt động, ngủ gật vẫn ưu tiên hơn bản nháp; hoạt động
  trở lại thì đọc tiếp. Chỉ request AI thật đang chạy được ưu tiên hơn ngủ.

File cập nhật: `useGameCompanion.ts`, `FoxPerch.tsx`, `FoxStudyProps.tsx`,
`mascot-rig.ts`, `mascot-rig.css`, `companion-peek.ts`, `AiDetailWorkspace.tsx`
trong `frontend/src/features/ai-interview/`;
`frontend/src/features/ai/assistant/AssistantChat.tsx`,
`frontend/src/workspace/ai-assistant.tsx` và `frontend/test/companion-peek.test.js`.
Các sự kiện/rAF vẫn cleanup khi unmount, không setState theo frame.

Kiểm chứng: `check:frontend` đạt TypeScript và 108/108 bài kiểm tra;
`build:frontend` thành công (còn cảnh báo chunk lớn đã có);
`check:architecture` không vòng import, MCP 0 lỗi/36 cảnh báo toàn UI kit.
18 kiểm tra Chrome với API fixture: 16 về nhập/chờ/trả lời/lỗi, lật trang,
hologram, cả chat nhỏ/trang AI chính, 360/390px, tắt chuyển động/reduced motion,
ma trận đầu không có skew/scale lệch và tay trên viền; 2 về ngủ/tỉnh khi còn
bản nháp. Không ghi database Dev hoặc thêm request AI trong ứng dụng.

Ảnh đối chiếu ba tư thế: `output/playwright/chibi-study-three-poses.png`;
ảnh/log khác: `output/playwright/chibi-study-*` (được Git ignore).
