# 87 — Cáo tỳ tay, phụ kiện bám đầu và cổng thời không

Ngày 30/12/2026. Tinh chỉnh hình ảnh nhân vật theo yêu cầu chủ dự án.
Giữ bộ PNG/sprite sheet, cơ chế di chuyển, trạng thái AI, API và backend.
Không thêm dependency trong lần thay đổi này. Những thay đổi đã có của các
lượt trước trong working tree được giữ nguyên, không stage/commit/push.

## Nhân vật

- Tư thế tỳ tay dùng một hệ tọa độ SVG 128×128: đầu từ ảnh trạng thái gốc
  có độ phân giải 768×768, cổ áo và hai cánh tay khoanh bằng vector.
  Căn riêng vùng đầu của bốn biểu cảm về cùng điểm cằm để không nhảy vị trí.
  Không sửa, cắt lại hay nén các file ảnh nguồn.
- Hai điểm tựa cho cạnh đứng của menu phụ và cạnh trên của chat được tính
  từ kích thước DOM thực. Tay giữ tiếp xúc khi đầu ngó nghiêng; bỏ lớp tay
  rời và cách clip/scale toàn thân cũ. Tọa độ nghỉ làm tròn theo devicePixelRatio.
- Mũ/kính là SVG con của nhóm đầu, dùng chung phép biến đổi với đầu.
  Mũ gọn giữa tai, có bóng tiếp xúc dưới vành và nét sáng nếp gấp.
  Với sprite chạy/nhảy/rơi/trèo, lớp phụ kiện nằm trong phần tử đã lật hướng
  và co giãn của sprite; từng frame có tọa độ/góc neo riêng.
- Giữ biểu cảm theo request thật; thêm lại chớp mắt 3–5 giây, mắt nghỉ và
  vẫy một cánh tay khi có thông báo. Chuyển động vẫn dùng rAF hiện có,
  không setState mỗi frame. Tắt chuyển động, reduced-motion và tab ẩn
  dừng thay đổi hình động; nhóm tay không bị CSS hover kéo lệch khỏi mép.
- Chat nổi được đặt trên cột phụ để nút đóng vẫn bấm được trên mobile.
  Không đổi bố cục/điều hướng của cột phụ hoặc nội dung các trang khác.

## Cổng thời không

- SVG oval 128×160: lòng cổng tối có độ sâu, viền sáng xanh–vàng,
  vệt phản sáng, các vòng năng lượng xoay ngược chiều và ba nhóm hạt
  co về tâm. Mỗi cổng có ID gradient riêng, không trùng giữa nguồn/đích.
- Vòng quay, nhịp sáng và hạt dùng transform/opacity qua biến CSS do bộ
  rAF hiện có ghi; không thêm vòng lặp hoặc bộ đếm thời gian riêng.
  Hiệu ứng sáng dùng các lớp SVG tĩnh, không animate filter/blur.
- Giữ chuỗi 140ms mở + 200ms đi vào + 260ms xuất hiện = 600ms.
  Nhân vật đi về đúng tâm cổng đã được giới hạn trong viewport, cả khi
  tâm cổng phải dịch để tránh mép màn hình. Chat mở và gõ được ngay.
  Hủy chuỗi cũ/giảm chuyển động giữ cơ chế hiện hành, không để cáo tàng hình.

## File cập nhật

Đường dẫn dưới đây tương đối với `frontend/`:

| File | Nội dung |
| --- | --- |
| `src/features/ai-interview/FoxPerch.tsx` (mới) | Nhóm đầu, cổ áo, tay và các điểm tựa |
| `src/features/ai-interview/mascot-rig.ts` (mới) | Tọa độ đầu, neo tay, căn pixel |
| `src/features/ai-interview/mascot-rig.css` (mới) | Hiển thị/chuyển động độc lập của từng lớp |
| `src/features/ai-interview/InteractiveMascot.tsx` | Nối bốn biểu cảm và tư thế tỳ tay |
| `src/features/ai-interview/AiCompanionAvatar.tsx` | Truyền tùy chọn phụ kiện |
| `src/features/ai-interview/CompanionAccessories.tsx` | Mũ/kính trong nhóm đầu |
| `src/features/ai-interview/GameCompanion.tsx` | Phụ kiện trong sprite, bỏ tay rời |
| `src/features/ai-interview/useGameCompanion.ts` | Điểm tiếp xúc, neo phụ kiện/frame, VFX và tâm cổng |
| `src/features/ai-interview/PortalWarp.tsx` | Các lớp cổng oval |
| `src/features/ai-interview/portal-warp-geometry.ts` | Tỷ lệ và biên an toàn của cổng |
| `src/features/ai-interview/portal-warp.css` | Vòng năng lượng/hạt, bỏ CSS tỳ tay cũ |
| `src/features/ai-interview/companion-extras.css` | Màu/bóng phụ kiện, bỏ overlay cũ |
| `src/workspace/ai-assistant.tsx` | Truyền phụ kiện vào avatar và sprite hiện có |
| `test/mascot-rig.test.js` (mới) | Tiếp xúc tay, pixel ratio và cổng oval trong viewport |

## Kiểm chứng

- `npm run check:frontend`: TypeScript đạt, 106/106 bài kiểm tra đạt.
- `npm run build:frontend`: thành công; còn cảnh báo kích thước chunk
  Workspace/Three.js đã có từ trước, không có lỗi build.
- `npm run check:architecture`: 229 file nguồn, không vòng import.
- `npm run check:mcp`: smoke đạt; review 0 lỗi, 37 cảnh báo hiện có.
- Chrome, API fixture riêng trong phiên QA, không ghi database Dev:
  - 19 kiểm tra tại 1440/1366/390/360px: sáng/tối, một biểu cảm hiển thị,
    mũ là con của đầu, tay trên viền, không tràn ngang, reduced-motion,
    tắt chuyển động và tab ẩn.
  - 12 kiểm tra theo từng pha cổng bằng đồng hồ trình duyệt: vòng quay
    độc lập, thu nhỏ/mờ dần, cổng đích, nhập khi dịch chuyển, ID không trùng,
    về trạng thái nhìn thấy sau 600ms, tỳ tay trên chat và spam bật/tắt.
  - 10 kiểm tra gửi chat từ UI: pending → complete, lỗi HTTP → phục hồi,
    mở/đóng chat, trả về mép menu, kéo thả/rơi và không có uncaught page error.
  - Xem trực quan bốn biểu cảm, bản SVG phóng lớn và cả 16 frame phụ kiện.
    Sai lệch điểm tiếp xúc tay được đo dưới 0,02px ở các viewport đã kiểm.

Script/ảnh QA: `output/playwright/fox-rig-*` (được Git bỏ qua). Những HTTP
lỗi trong phiên QA có nguồn từ fixture chủ động trả lỗi và socket bị chặn;
kết quả UI này không phải kiểm chứng lại model AI hoặc backend thật.
