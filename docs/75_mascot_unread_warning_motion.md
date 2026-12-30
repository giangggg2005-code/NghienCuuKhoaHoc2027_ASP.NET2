# 75 — Sửa cảnh báo chưa đọc khóa chuyển động cáo (30/12/2026)

Chủ dự án báo nhân vật không chạy/nhảy. Tái hiện trên workspace thật với phiên
kiểm thử đã có: `data-mascot-state=warning`, `data-pet-paused=ai`, sprite đã tải,
reduced motion tắt, không có tùy chọn tắt di chuyển. Đo trong 1,2 giây không có
dịch chuyển.

Nguyên nhân: các thông báo ghi hình chưa đọc/cảnh báo học phần được gộp vào
biểu cảm `warning`, rồi `mascotState !== idle` dùng làm điều kiện dừng vật lý.
Vì thông báo vẫn chưa đọc, điều kiện này giữ cáo ở góc mãi dù không có yêu cầu
AI đang xử lý hoặc bị lỗi.

## Sửa đổi

- `frontend/src/workspace/ai-assistant.tsx`: tách `responseState` của hội thoại
  khỏi cảnh báo tồn đọng. Máy di chuyển chỉ ưu tiên trạng thái của phản hồi
  AI thực tế. Thông báo vẫn hiển thị qua bong bóng, huy hiệu và menu; không
  đánh dấu đã đọc, ẩn hay xóa dữ liệu để làm nhân vật chạy.
- `frontend/src/features/ai-interview/CompanionQuickMenu.tsx`: bổ sung gợi ý
  đóng chat/menu và đưa chuột ra ngoài để nhân vật tiếp tục đi dạo.

Mở chat, hover/focus, thao tác menu, kéo thả, tab ẩn, reduced motion và công
tắc tắt chuyển động vẫn giữ quy tắc tạm dừng trước đó. Phản hồi xử lý/lỗi/
cảnh báo thực tế và nhịp hoàn thành ngắn vẫn được ưu tiên. Không sửa backend,
API, tài nguyên ảnh, tùy chọn đã lưu hoặc dependency.

## Kiểm chứng

- Workspace thật: cảnh báo vẫn còn, `data-pet-paused=false`, `data-roaming=true`
  và `data-pet-render=game`; đo được dịch chuyển hơn 140px. Kiểm tra các frame
  chạy khác nhau, nhảy/rơi/tiếp đất và kéo-thả không mở chat: 4 kiểm tra qua.
- Phiên QA riêng với thông báo chưa đọc và phản hồi API mô phỏng: 11 kiểm tra
  qua, gồm giữ thông báo hiển thị, tạm dừng khi chat mở/AI xử lý/lỗi, nhịp hoàn
  thành, tiếp tục sau khi trả lời/retry, reduced motion và giữ lựa chọn tắt
  di chuyển sau refresh.
- Nhánh nhảy ở browser dùng random điều khiển tạm thời để kiểm chứng quỹ đạo
  và frame; đã khôi phục sau phép kiểm, không sửa random ứng dụng thật.
- `npm run check:frontend`: TypeScript và 78/78 test qua.
- `npm run build:frontend`: thành công; cảnh báo bundle >500kB vẫn có.
- MCP review: 252 tệp, 0 lỗi, 31 cảnh báo ở phần khác như trước.

Script và ảnh `mascot-motion-*`, `mascot-warning-*` trong output/playwright
được Git bỏ qua. Không seed/reset DB, đánh dấu thông báo thật đã đọc hay gửi
câu hỏi kiểm thử mới vào API thật trong lượt này.
