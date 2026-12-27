# Trợ lý AI — tổng hợp tính năng (03/12/2026)

Tài liệu này gom lại toàn bộ tính năng Trợ lý AI của hệ thống quản lý và đánh giá
Project Design: nhân vật trợ lý nổi, khung chat, không gian hai cột mở rộng, đối
chiếu nội dung với đề yêu cầu, tìm nội dung trùng với đề tài cũ, đánh giá chất
lượng ghi hình phỏng vấn, đối chiếu khối lượng công việc và dự báo tiến độ.

Mọi kết quả trả về là **gợi ý cục bộ, cần người dùng tự kiểm tra**. Trợ lý không
chấm điểm, không tự sửa bảng đóng góp, không kết luận về nội dung buổi phỏng vấn và
không gửi dữ liệu ra ngoài hệ thống.

## 1. Nguyên tắc

- [SOURCE] Trợ lý chạy hoàn toàn trên máy chủ của hệ thống bằng quy tắc xác định,
  so khớp từ khoá và độ tương đồng cosine dựa trên TF-IDF. Không gọi dịch vụ LLM
  bên ngoài, không dùng lịch sử người dùng để huấn luyện.
- Mọi phản hồi có `provider: "local"` và `requiresReview: true`.
- Chỉ số ghi hình do trình duyệt đo; máy chủ chỉ so sánh với ngưỡng.
- Dữ liệu khảo sát anonymous và quyền riêng tư học thuật giữ nguyên như hiện hành.

## 2. Vị trí trong giao diện

| Thành phần | Đường dẫn | Nội dung |
| --- | --- | --- |
| Nhân vật + khung chat nổi | mọi màn trong workspace | Nút trợ lý ở góc dưới bên phải |
| Trang Trợ lý AI | `/lam-viec/tro-ly-ai` | URL chuẩn: `/project-design/{sinh-vien,giang-vien,chuyen-gia}/tro-ly-ai`. Từ 27/12/2026 là chế độ "Trợ lý tổng hợp" của trang hợp nhất (docs/36, docs/65): mở khi có `workspace`/`tab=phong-van`/`session`/`requestId`/`reportId`/`taskId`/`groupId` hoặc ở vai trò chuyên gia; sinh viên/giảng viên không kèm tham số vào màn BT-AI theo nhóm và đổi chế độ bằng công tắc đầu trang |
| Mục menu | header | "Trợ lý AI" cho sinh viên, giảng viên, chuyên gia |

Nhân vật bám vào khung chat (cùng viền, bo góc dưới khớp). Khung chat mở rộng
chuyển sang bố cục hai cột: bên trái nội dung đang xem, bên phải khung chat.

Vai trò được phép: `student`, `lecturer`, `expert`. Quản trị viên không vào
trang này (theo `allowedRoles` trong `shared/navigation.js`).

## 3. Khả năng trả lời

| Khóa | Ý nghĩa | Nguồn dữ liệu |
| --- | --- | --- |
| `report-coverage` | Đối chiếu báo cáo với đề yêu cầu, tách 4 nhóm | `dbo.report_versions`, `backend-dotnet/src/ProjectDesign.Api/Ai/Hub/AssistantRequirements.cs` (port từ `backend/src/ai/requirements.js`) |
| `duplicate` | Tìm nội dung trùng với đề tài đã có | corpus báo cáo/đề tài cùng lớp |
| `interview-missing` | Báo phần nội dung phỏng vấn còn thiếu | `dbo.video_sessions` + `INTERVIEW_REQUIREMENTS` |
| `recording-quality` | Nhiễu âm thanh, nhiễu ảnh, dấu hiệu phỏng vấn thật | chỉ số đo phía trình duyệt |
| `workload` | Khối lượng đã ghi vs phần đã hoàn thành | `contribution_snapshot` + `dbo.tasks` |
| `deadline` | Dự báo khả năng kịp hạn | `assessDeadlineRisk` (mốc tuyến tính) |

Bốn nhóm khi đọc báo cáo:

1. **Đáp ứng yêu cầu** — phần đã có nội dung theo tiêu chí.
2. **Lệch đề** — tiêu chí chưa có hoặc chỉ đạt dưới ngưỡng.
3. **Dư thừa** — câu không liên quan tới tiêu chí nào.
4. **Đánh giá cao** — phần có độ bao phủ tốt, nên giữ và làm nổi bật.

## 4. API

### Trợ lý

| Method | Path | Công dụng |
| --- | --- | --- |
| `GET` | `/ai/conversations` | Danh sách hội thoại |
| `POST` | `/ai/conversations` | Mở hội thoại theo ngữ cảnh |
| `GET` | `/ai/conversations/:id/messages` | Lịch sử tin nhắn |
| `POST` | `/ai/conversations/:id/messages` | Gửi câu hỏi, nhận trả lời có bảng |
| `GET` | `/ai/notices` | Thông báo nhỏ của trợ lý |
| `POST` | `/ai/notices/:id/read` | Đánh dấu đã đọc |

### Phân tích

| Method | Path | Công dụng |
| --- | --- | --- |
| `GET` | `/ai/reports/:id/coverage` | Đối chiếu báo cáo + tìm đề tài trùng |
| `GET` | `/ai/groups/:id/workload` | Đối chiếu khối lượng công việc |
| `GET` | `/ai/interviews/:id/transcript` | Nội dung trao đổi, câu hỏi/câu trả lời, video |
| `GET` | `/ai/interviews/:id/recordings` | Danh sách tệp minh chứng |
| `GET` | `/ai/interviews/:id/recordings/:attachmentId/download` | Tải video phỏng vấn |
| `POST` | `/ai/interviews/:id/quality` | Đánh giá chỉ số ghi hình |
| `GET` | `/ai/interviews/:id/fit` | Đối chiếu nội dung phỏng vấn với đề tài và bộ nội dung cũ, trả hướng triển khai |
| `POST` | `/ai/interviews/:id/document` | Tạo tài liệu Word từ nội dung trao đổi |
| `GET` | `/ai/documents/:id/download` | Tải tài liệu Word đã tạo |

### Phỏng vấn trực tiếp

| Method | Path | Công dụng |
| --- | --- | --- |
| `POST` | `/evaluation-requests/:id/offline-recording` | Tải lên video (bắt buộc) hoặc file ghi chú (tuỳ chọn) |
| `GET` | `/evaluation-requests/:id/offline-recording` | Danh sách tệp minh chứng |

## 5. Hai hình thức phỏng vấn

| Hình thức | Mã | Yêu cầu |
| --- | --- | --- |
| Họp trực tuyến qua web | `Video` | Lịch hẹn, tự ghi hình trong phiên web |
| Phỏng vấn trực tiếp (ngoại tuyến) | `VideoOffline` | **Bắt buộc** tải lên tệp video; file nội dung trao đổi là tuỳ chọn |

Video được kiểm tra theo chữ ký nhị phân (MP4/WebM), giới hạn 50 MB, quét
an toàn trước khi tải. Không có phụ đề hội thoại tự động từ mô hình ngoài; nội
dung trao đổi do người dùng nhập, máy chủ tách câu hỏi/câu trả lời bằng quy tắc.

Máy chủ tách theo dòng trước rồi mới tách câu, nên nhãn `Câu hỏi:`, `Trả lời:`,
`Tổng kết:` không bị tách rời khỏi nội dung. Dòng bắt đầu bằng "Tổng kết",
"Tóm tắt", "Summary" hoặc "Kết luận" được tách riêng thành phần tổng kết, không
tính là câu trả lời của người được phỏng vấn.

Nội dung trao đổi của phỏng vấn trực tiếp lưu ở `dbo.evaluation_transcripts`
(migration 027) vì không có phiên ghi hình web; họp trực tuyến vẫn dùng
`dbo.video_sessions`.

## 6. Đánh giá chất lượng ghi hình

Chỉ số đo trong trình duyệt (`frontend/src/workspace/offline-interview.tsx`):

| Chỉ số | Nguồn | Ngưỡng cảnh báo |
| --- | --- | --- |
| `noiseLevel` | biên độ âm thanh nền | > 0.15 (nặng > 0.30) |
| `brightness` | trung bình độ sáng khung hình | < 0.15 hoặc > 0.90 |
| `sharpness` | biên độ gradient | < 0.20 (mờ) |
| `frameNoise` | sai khác trung bình giữa các kênh màu | > 0.20 (nặng > 0.40) |
| `motionRatio` | khác biệt khung hình liên tiếp | < 0.02 khi video > 30 giây |
| `speechRatio` | tỉ lệ khung có nội dung | < 0.15 khi video > 30 giây |
| `speakerChanges` | số lần đổi người nói | dùng cho dấu hiệu phỏng vấn thật |

Kết luận "phỏng vấn thực" là **gợi ý** dựa trên ba dấu hiệu (có lời thoại, có
chuyển động, có đổi người nói): `likely` / `possible` / `unlikely`.

Video tải lên **không** được gửi đi để phân tích ngoài; máy chủ chỉ nhận các
con số chỉ số.

## 7. Đối chiếu khối lượng công việc

- Chuẩn: tỉ lệ đã ghi trong bảng đóng góp (`contribution_snapshot`).
- Đối chiếu: tỉ lệ khối lượng đã hoàn thành tính từ `dbo.tasks` /
  `dbo.task_assignees`.
- Lệch trong ngưỡng ±10 điểm phần trăm: `aligned`. Lệch lớn hơn: `understated`
  (đã hoàn thành nhiều hơn tỉ lệ ghi) hoặc `overstated` (tỉ lệ ghi cao hơn thực tế).
- Kết quả lưu vào `dbo.ai_workload_checks` để tra cứu, không sửa dữ liệu gốc.

## 8. Thông báo nhỏ của nhân vật trợ lý

- Sinh khi nhiệm vụ được duyệt hoàn thành (`dbo.ai_notices`, topic `task-completed`)
  và khi chỉ số ghi hình có dấu hiệu bất thường (topic `recording-quality`).
- Nội dung phải là việc người dùng cần xem; không gửi thư.
- Nhân vật hiện huy hiệu đếm số thông báo chưa đọc.

## 9. Schema

- `025_ai_assistant_hub.sql`: `ai_conversations`, `ai_messages`, `ai_assessments`,
  `ai_recording_metrics`, `ai_notices`, `ai_documents`.
- `026_ai_offline_interview_and_workload.sql`:
  - `evaluation_requests.mode` nhận thêm `VideoOffline` (ràng buộc cũ được thay,
    không sửa migration đã áp dụng).
  - `evaluation_recordings`: tệp minh chứng phỏng vấn trực tiếp.
  - `ai_workload_checks`: kết quả đối chiếu khối lượng công việc.
- `027_offline_interview_transcript.sql`: `evaluation_transcripts` lưu nội dung
  trao đổi của phỏng vấn trực tiếp (câu hỏi, câu trả lời, tổng kết).

## 10. Kiểm chứng

- `backend/test/ai-engine.test.js`: chuẩn hóa, 4 nhóm đối chiếu, tìm trùng, chất
  lượng ghi hình, đối chiếu khối lượng, dự báo hạn.
- `frontend/test/web-routes.test.js`: URL chuẩn và giới hạn vai trò của trang Trợ lý AI.
- `npm run check` (typecheck + test + MCP review), `npm run check:architecture`.

### 10.1 Sửa lỗi "Hệ thống đang gặp sự cố" — 07/12/2026

Rà soát toàn dự án (frontend + backend) sau khi người dùng báo giao diện
hiện thông báo *"Hệ thống đang gặp sự cố"*. Nguyên nhân nằm ở hai truy vấn
SQL sai trong `backend/src/ai/assistant.js`, cả hai đều trả HTTP 500:

1. `GET /api/v1/ai/conversation` — câu `SELECT TOP(200) ... OFFSET 0 ROWS FETCH
   NEXT 200 ROWS ONLY`. SQL Server không cho phép `TOP` kèm `OFFSET/FETCH` trong
   cùng một câu (`A TOP can not be used in the same query or sub-query as an
   OFFSET`). Đã bỏ `TOP(200)`, giữ phân trang bằng `OFFSET/FETCH`.
2. `GET /api/v1/ai/interviews/:id/fit` — hai cột không tồn tại:
   `evaluation_transcripts` không có cột `id` (khoá chính là `request_id`) và
   `topics` không có cột `created_at` (bảng không có cột thời gian nào). Đã đổi
   thành `v.request_id AS id` và sắp theo `s.updated_at` của `topic_selections`.

Phía frontend hiển thị thông báo này qua `ErrorState kind="server"` trong
`frontend/src/ui/Feedback.tsx`; `Load` trong `frontend/src/workspace/shared.tsx`
 ánh xạ mọi lỗi 5xx (khác 401/403/404/409/422) vào `kind="server"`.

Kiểm chứng sau khi sửa: tất cả route AI (`/ai/conversation` theo cả bốn scope,
`/ai/notices`, `/ai/messages` theo bốn ý định, `/ai/groups/:id/workload`,
`/ai/interviews/:id/{recordings,transcript,fit}`, `/ai/documents`,
`/ai/interviews/:id/{quality,document}`) trả 200/201; không còn `EREQUEST`
trong log máy chủ; `npm run check` đạt 100% (architecture 207 file, 55/55 test
backend, 49/49 test frontend, MCP review 147 file 0 lỗi 0 cảnh báo).

## 11. Ngoài phạm vi

- Không phát hiện giấu lập sinh trị liệu hay xác thực giọng nói.
- Không tự động tạo phần trình bày, hình ảnh hoặc nội dung báo cáo.
- Không tự chấm điểm, không tự sửa tỉ lệ đóng góp.
- Không tích hợp dịch vụ LLM bên ngoài; mọi mở rộng trong tương lai phải được
  yêu cầu rõ ràng và cập nhật tài liệu này.
