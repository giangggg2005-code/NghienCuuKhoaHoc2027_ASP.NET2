# 67 — Triển khai đặc tả Trợ lý AI Phỏng vấn v2 (09/12/2026)

Nguồn: `Thiet_Ke_Tro_Ly_AI_Phong_Van_ProjectDesign_UEF-v2.docx` do chủ dự án gửi.
Toàn văn đã trích trong [ai-interview-spec-source.txt](ai-interview-spec-source.txt).
Đặc tả là gợi ý thiết kế; các quyết định dưới đây chỉ giữ phần phù hợp với hệ thống
Project Design hiện hành (ReactJS + Node.js/Express + SQL Server).

## 1. Nguyên tắc áp dụng

- Giữ nguyên stack, route theo vai trò, ACL học vụ, schema và privacy khảo sát.
- Không thêm thư viện UI/biểu đồ/animation ngoài; biểu đồ là HTML/SVG thuần.
- Mọi màu dùng token `--pd-*`; không emoji làm icon; tôn trọng
  `prefers-reduced-motion`.
- Không số liệu giả: thiếu dữ liệu/cấu hình thì hiện trạng thái trống trung thực
  (`Chưa cấu hình`), không suy đoán phần trăm hay điểm.
- Không tự chấm điểm, không tự sửa tỷ lệ đóng góp, không lộ dữ liệu riêng tư.

## 2. Đã có trong hệ thống (từ trước 09/12/2026)

| Hạng mục | Hiện trạng |
|---|---|
| Nhân vật AI xuyên trang | `AiCompanionAvatar`, `AiCompanionProvider`, `AiAssistant` nổi góc dưới phải, thu nhỏ tại trang tin nhắn |
| Không gian 2 cột | `/lam-viec/tro-ly-ai` chia nội dung/chat, chat nhúng qua portal, giữ lịch sử khi chuyển trang |
| Phỏng vấn offline | Tải video 50 MB sau khi chọn → đồng ý → tải lên; chỉ gửi chỉ số đo được |
| Phỏng vấn online | Pre-flight 10 giây (micro, độ sáng, hủy/thử lại) trước khi vào phòng WebRTC |
| Tài liệu Word | Bốn phần: thông tin buổi phỏng vấn, tổng kết, nội dung trao đổi, nhận xét/đối chiếu |
| Selective Diff Merge | `v1` bất biến; chỉ nhận trích đoạn nguyên văn từ nguồn; `v2+` nối `parent_document_id`, khóa lạc hậu trả 409 |
| Phân tích văn bản | Câu hỏi dẫn dắt/gộp ý/đóng; chỉ số âm thanh, người nói, tính xác thực luôn `unknown` |
| Hội thoại AI | SQL theo tài khoản, ngữ cảnh báo cáo/phỏng vấn/nhiệm vụ; AI cục bộ theo quy tắc |

## 3. Bổ sung 09/12/2026

- **Migration 028** áp dụng được cho Dev/Test: sửa lô SQL để runner hiện hành
  (một batch, không cần `GO`), thêm cột `parent_document_id`, `version`, khóa
  ngoại và chỉ mục; chạy lại idempotent bằng kiểm tra tồn tại.
- **Bộ biểu đồ mở rộng** trong `frontend/src/ui/Charts.tsx`: `Sparkline`,
  `BulletChart`, `BurndownChart`, `CumulativeFlowChart`, `AcademicGanttChart`,
  `CalendarHeatmap`, `RadarChart`, `SankeyDiagram`, `FunnelChart`,
  `InteractiveDonut`, `SemiCircleGauge`, `DivergingLikertBar`,
  `ScatterRiskMatrix`. Helper thuần ở `chart-utils.ts` có test riêng.
- **InteractiveProcessMap** (`ui/ProcessMap.tsx`) thay nút tiến độ đơn giản trong
  không gian nhiệm vụ của Trợ lý AI; nhánh/vòng quay lại chỉ hiện khi dữ liệu có.
- **Trạng thái phỏng vấn**: `InterviewVerifyGrade`, `InterviewSessionState`,
  `DiffBlockDecision`, `INTERVIEW_VERIFY_META`, `INTERVIEW_SESSION_META` trong
  `domain/status.ts`; chip `InterviewStatusChip`.
- **Icon nét mới**: video, mic, waveform, diffMerge, radar, gantt, sankey,
  heatmap, funnel, printer, downloadDocx, spark, bookmark, faceBlur.
- **Phân bố khảo sát ẩn danh**: khối "Phân bố câu trả lời (ẩn danh)" trong thống
  kê khảo sát, chỉ dùng payload tổng hợp đã có, thang 1–5 vẽ Likert, còn lại dùng
  thanh ngang kèm số đếm; không truy vết được cá nhân.
- **Identity header**: thay logo UEF tải từ Internet bằng wordmark chữ "PD · UEF"
  và icon `arrowRight` thay ký tự mũi tên.

## 4. Không áp dụng / giới hạn trung thực

- **Không thêm `docx`/`ffmpeg`/Python worker hay LLM API**: đặc tả hình dung
  pipeline đo âm thanh/hình ảnh thật; máy hiện tại không có mô hình, và việc gửi
  dữ liệu ra LLM ngoài trái với quy tắc dự án. Âm thanh, người nói, tính xác thực
  vẫn là `unknown`; phần đo được (thời lượng, độ sáng, độ nét, chuyển động) do
  trình duyệt đo và máy chủ chỉ so ngưỡng.
- **Chunked resumable upload 5 MB + IndexedDB buffer**: chưa làm; hiện tải một tệp
  qua endpoint hiện hành sau khi đồng ý. Đây là phần mở rộng kỹ thuật cần hợp
  đồng lưu trữ và kiểm thử trình duyệt riêng.
- **SSE `/events/stream`**: chưa làm; trạng thái được tải lại theo yêu cầu thay
  vì đẩy sự kiện realtime.
- **RAG ẩn danh, persona pre-test, highlight reels, cross-session coding**:
  chưa làm vì cần kho tri thức đã ẩn danh và hợp đồng dữ liệu được duyệt; giao
  diện chỉ hiện phần dữ liệu thật đang có.
- **Bảng CSDL 7 bảng của đặc tả**: không thay schema hiện hành; dùng các bảng
  `ai_*`, `evaluation_*` đã có để giữ tương thích.
- **12 biểu đồ trong mọi màn**: đã bổ sung component và helper; chỉ gắn vào chỗ có
  dữ liệu thật (nhiệm vụ, khảo sát ẩn danh); không dựng KPI/bảng giả để lấp đủ.

## 5. Kiểm chứng

- `npm.cmd run check:architecture` đạt (không vòng import).
- `npm.cmd --prefix frontend run typecheck` đạt; `npm.cmd --prefix frontend test`
  đạt 58/58 (gồm 6 test helper biểu đồ và 3 test danh mục biểu đồ).
- `npm.cmd run build:frontend` đạt.
- `npm.cmd run check:mcp` đạt 0 lỗi, còn 7 cảnh báo `percent-progress` là tỷ lệ
  chuyển đổi phễu và tỷ lệ phân bố Likert kèm số đếm (không phải phần trăm tiến
  độ chung).
- Integration AI trên `ProjectDesign2027_Test`: tạo/tải/phiên bản bất biến/xung
  đột phiên bản và ACL chủ sở hữu/admin/người ngoài đều đạt.
