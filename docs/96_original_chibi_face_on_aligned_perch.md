# 96 — Giữ khớp cổ–vai đã duyệt, khôi phục mặt chibi gốc

> Yêu cầu tiếp theo cho phép sửa cả thân/tay: xem
> [97](97_chibi_perch_proportions_and_original_jacket.md) về đầu nhỏ hơn,
> cổ ngắn, áo khoác gốc và hai tay gọn hơn.

Người dùng xác nhận tư thế khoanh tay đã khớp thân/cổ, yêu cầu đổi lại diện mạo
chibi. Giữ nguyên mọi path thân, cổ áo, hai cẳng tay, bàn tay và phép dịch
`(4,-14.5)` của bản 95.

`FoxPerchPortrait.tsx` dùng ảnh chibi gốc tương ứng `idle/thinking/happy/alert`
đã preload, thay mặt SVG đơn giản. Cằm neo vào `(60,84)`, vai vẫn ở `y=75`.
Đầu chỉ scale đồng đều 1.4 theo cả hai trục. Mũ/phụ kiện là con của ảnh đầu.
`mascot-rig.ts` giữ bộ neo/cắt đầu riêng cho portrait; happy cắt quanh mặt để
không mang theo đôi tay giơ có sẵn trong PNG. Không tô đè mắt hoặc bóp mặt.

Đầu và thân cùng group thở/nhìn theo chuột trong `mascot-rig.css`, nên cổ không
tách khi chuyển động; hai tay giữ cố định trên viền. `FoxPerch.tsx` truyền ảnh
đúng trạng thái xuống portrait. Sách ma thuật, hologram, sprite di chuyển,
payload/API, backend và toàn bộ sáu PNG nguồn không đổi. Không thêm dependency.

Kiểm chứng: `check:frontend` đạt TypeScript và 110/110 bài kiểm tra;
`build:frontend` thành công (cảnh báo chunk lớn đã có); architecture 231 source,
không vòng import; MCP 0 lỗi/36 cảnh báo toàn UI kit. Chrome/API fixture đạt
18 kiểm tra chibi/neo cổ/tay, hover, sách/hologram, chờ/trả lời/lỗi, main chat,
tắt chuyển động; thêm 4 kiểm tra portrait tại 390×844, 360×844, 360×640 và reduced
motion. Mobile: hai tay lệch viền 0px, neo đầu/cổ lệch trục dưới 0.001px,
không tràn ngang; không có uncaught page error trong luồng chính.

Ảnh kiểm tra được Git ignore: `output/playwright/foxchibi-three-poses-final.png`,
`foxchibi-rest-1440.png`, `foxchibi-complete-1440.png`, `foxchibi-rest-360-640.png`
và các ảnh `foxchibi-*` còn lại trong cùng thư mục.
