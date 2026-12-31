# 92 — Cáo chibi khoanh tay, bỏ núp sau cột phụ

> Cập nhật tiếp: hai tư thế đọc sách/hologram và tỷ lệ chibi được hoàn thiện
> ở [93](93_chibi_study_poses_and_native_head.md).

Ngày 31/12/2026. Giữ bốn ảnh biểu cảm và hai sprite sheet chibi gốc.

- Dùng kết cấu vai, cổ, ngực và cẳng tay liền mạch của rig SVG; vẽ đủ thân
  và chân để khung chat che phần dưới tự nhiên. Bốn ảnh đầu cùng điểm cằm
  `(64,80)`, tỷ lệ 1.1; tay giữ điểm tựa `(64,100)`. Giới hạn chuyển động đầu
  để cổ nối vai và mũ luôn bám đầu.
- Chỉ khoanh tay khi mở chat nhỏ. Xóa hình vẽ/logic núp và neo sau cột phụ;
  cáo chạy bình thường, tránh cột trên desktop. Nút ba chấm theo cáo.
- Giữ menu và thông báo cuối cột; bỏ khe 44px dành riêng cho cáo núp,
  dùng khoảng cách 24px desktop và menu đầy vùng nội dung trên mobile.
- Lớp menu 43, cáo tỳ chat 44, chat 45, header 50: đầu cáo không bị cột che
  trên mobile, thân vẫn được chat che. Không sửa API, backend, dependency,
  intro, sprite nguồn hoặc các nghiệp vụ khác.

File cập nhật: `FoxPerch.tsx`, `mascot-rig.ts`, `mascot-rig.css`,
`useGameCompanion.ts`, `useCompanionQuickMenu.ts`, `companion-peek.ts`,
`portal-warp.css` trong `frontend/src/features/ai-interview/`;
`frontend/src/styles/secondary-panel.css` và hai kiểm thử rig/peek hiện có.

Kiểm chứng: `check:frontend` đạt TypeScript và 106/106 kiểm thử;
`build:frontend` thành công (còn cảnh báo chunk lớn đã có);
`check:architecture` không vòng import; MCP 0 lỗi/36 cảnh báo toàn UI kit.
22 kiểm tra Chrome với API fixture: 15 về menu/chat, điểm tay, hover,
responsive 1440/1366/390/360px, reduced motion và bấm được đầu cáo khi mở
cả menu/chat trên mobile; 7 về bốn biểu cảm qua request UI, lỗi/phục hồi
và thân dưới bị chat che. Cằm–tay giữ 20 đơn vị SVG ở cả bốn biểu cảm,
sai số tay/viền dưới 0.03px, không có uncaught page error. Không ghi Dev.

Ảnh/log QA: `output/playwright/chibi-arms-*` (được Git ignore).
