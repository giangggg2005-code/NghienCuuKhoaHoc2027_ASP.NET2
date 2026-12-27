# 65 — Trợ lý AI cục bộ (BT-AI-01..11)

Cập nhật **25/12/2026**. Nguồn yêu cầu: `docs-yeucau/Các chức năng AI.docx`. Quyết định nền: [ADR-032](16_architecture_decision_records.md) — AI chạy **cục bộ qua Ollama**, không gửi dữ liệu ra dịch vụ ngoài.

## 1. Nguyên tắc bắt buộc

1. **Chỉ gợi ý.** Kết quả AI lưu ở `dbo.ai_runs`, tách khỏi dữ liệu nghiệp vụ. Không tự ghi đè báo cáo, điểm, nhiệm vụ, bình chọn, đóng góp. Mọi thao tác “áp dụng” phải do người dùng bấm, đi qua API nghiệp vụ hiện có với đầy đủ ACL/version/transaction, và người dùng thấy rõ nội dung trước khi gửi.
2. **Đúng phạm vi quyền.** Dùng `AiScope.Group` (thành viên đang ghi danh hoặc giảng viên phụ trách lớp, qua `GroupAccess.Check`) và `AiScope.Course`. AI không đọc rộng hơn người yêu cầu. Không dùng báo cáo/bài của nhóm khác làm mẫu cho sinh viên, trừ mục trong kho `ai_knowledge_items` do giảng viên/quản trị công bố.
3. **Khảo sát ẩn danh** chỉ phân tích tổng hợp; không nối phản hồi với danh tính hoặc lời mời.
4. **Không chấm điểm thay giảng viên.** BT-AI-10 chỉ đưa khoảng điểm tham khảo và nhận xét nháp; giảng viên nhập điểm qua luồng chấm hiện hành.
5. **Cục bộ.** `OLLAMA_BASE_URL` phải là loopback (kiểm ở `AiConfig`). Whisper và ffmpeg chạy trên máy chủ. Không gọi API đám mây.
6. **Minh bạch.** Kết quả ghi mô hình/quy tắc đã dùng, thời điểm, số trang/trích dẫn nguồn; nhãn “Gợi ý – cần tự kiểm tra”; người dùng bấm “Đã kiểm tra” hoặc “Bỏ qua” (`review_state`).
7. **Có phương án khi mô hình tắt.** Phần tính toán dựa trên quy tắc/thống kê (TF-IDF, tiến độ tuyến tính, số liệu nhiệm vụ) vẫn chạy với `engine = "rules"`; phần cần sinh văn bản báo `AI_UNAVAILABLE` (503).

## 2. Kiến trúc

| Lớp | Tệp | Vai trò |
|---|---|---|
| Cấu hình | `Ai/AiConfig.cs` | `AI_ENABLED`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL` (mặc định `qwen2.5:7b`), `OLLAMA_VISION_MODEL` (`qwen3.5:0.8b`), `AI_TIMEOUT_SECONDS` (mặc định 300 giây; `qwen2.5:7b` đo được ~7 token/giây trên máy phát triển, chạy nửa CPU/nửa GPU), `AI_CONTEXT_TOKENS`, `AI_MAX_OUTPUT_TOKENS` (trần token mỗi câu trả lời, mặc định 1500), `WHISPER_MODEL_PATH`, `WHISPER_LANGUAGE`, `FFMPEG_PATH` |
| Mô hình | `Ai/OllamaClient.cs` | `ChatJson` (JSON Schema qua `format`), `ChatText`, `Status`; hàng đợi 1 yêu cầu, timeout, lỗi 503/504/502 |
| Lược đồ | `Ai/AiSchema.cs` | Dựng JSON Schema cho đầu ra có cấu trúc |
| Lưu vết | `Ai/AiStore.cs` | `Execute` (cache theo digest đầu vào), `Start/Complete/Fail` (chạy nền), `Review`, `Alert` (cảnh báo + Socket.IO `ai:alert`) |
| Quyền | `Ai/AiScope.cs` | Nhóm/lớp, công tắc AI theo lớp, cấp độ PD1–PD3 |
| Tài liệu | `Ai/DocumentText.cs` | PDF (PdfPig), DOCX/PPTX (OpenXML), TXT; số trang, tiêu đề mục, đặc trưng slide |
| Văn bản | `Ai/TextTools.cs` | Bỏ dấu, tách từ + bigram, TF-IDF/cosine, chia đoạn theo trang, so khác đoạn văn |
| Route | `Ai/AiRoutes.cs` | `/api/v1/ai/status`, `/ai/runs/{id}`, `/ai/runs/{id}/review`, `/ai/alerts…`, `/ai/courses/{id}/settings`, rồi `Ai/Features/*.cs` |
| Frontend | `frontend/src/features/ai/` | `AiWorkspace` (/lam-viec/tro-ly-ai), `components.tsx` (khung kết quả), `panels/*Panel.tsx` |
| Schema | `backend-dotnet/migrations/025_ai_assistants.sql` | `ai_runs`, `ai_alerts`, `ai_conversations`, `ai_messages`, `ai_knowledge_items`, `ai_course_settings` |

Deep link tới một chức năng: `aiFeaturePath(key, { nhom, ...thamSố })` → `/lam-viec/tro-ly-ai?chuc-nang=<key>&nhom=<groupId>&…`.

Ghép với bản Trợ lý AI tổng hợp (docs/68–69) ngày 27/12/2026: `/lam-viec/tro-ly-ai` render `AiAssistantHub` (`workspace/ai-assistant-hub.tsx`). Màn BT-AI-01..11 ở trên là chế độ mặc định của sinh viên/giảng viên; URL có `workspace`, `tab=phong-van`, `session`/`requestId`, `reportId`, `taskId`, `groupId` (không kèm `chuc-nang`) hoặc vai trò chuyên gia mở chế độ "Trợ lý tổng hợp" hai cột. Dock BT-AI-03 không còn nút nổi riêng: các mảnh `CourseAlertBubbles`, `CourseAssistantBody`, `CourseAssistantOverlay` (`features/ai/assistant/AssistantDock.tsx`) được khung nhân vật `workspace/ai-assistant.tsx` dùng làm chế độ "Hỏi đáp học phần" (chỉ khi `courseRole` là student/lecturer; ẩn ở màn `chuc-nang=context-assistant`). Bong bóng 2 cảnh báo, ghim 1 cảnh báo, chế độ toàn màn hình chat + Canvas và Socket.IO `ai:alert` giữ nguyên hành vi.

## 3. Đặc tả chức năng

| Mã | Khóa | Đầu vào | Đầu ra (gợi ý) | Người dùng |
|---|---|---|---|---|
| BT-AI-01 | `report-review` | Phiên bản báo cáo (`report_versions` + tệp đính kèm), đề bài là mô tả/kết quả mong đợi của mốc | Thiếu/lệch/dư so với đề bài kèm vị trí (trang/mục), gợi ý sửa và đoạn bổ sung nháp trên khung biên tập mở rộng (cờ “tự kiểm tra”, không ghi đè); tóm tắt cho giảng viên (mục tiêu, cách làm, số liệu, kết luận + số trang) và điểm thay đổi so với lần nộp trước | SV nhóm, GV phụ trách |
| BT-AI-02 | `topic-advisor` | Đề tài đề xuất (tên, vấn đề, giải pháp, mục tiêu, công nghệ); kho `topics` các kỳ | Độ khó, tính thực tế, khả năng sinh lợi, giải pháp có giải quyết vấn đề không; mức trùng lặp với đề tài cũ (TF-IDF, liệt kê đề tài gần nhất), điểm còn bỏ ngỏ, hướng khác biệt, nhóm nhiệm vụ trọng tâm | SV, GV |
| BT-AI-03 | `context-assistant` | Trang đang mở, câu hỏi, kho tài liệu học phần, hồ sơ nhóm trong phạm vi quyền | Trả lời súc tích kèm nguồn; cảnh báo bài nộp; thao tác/chuyển màn; bong bóng tối đa 2 cảnh báo mới nhất, khung nhỏ ghim 1 cảnh báo, chế độ mở rộng 2 khung (chat + Canvas); báo thiếu thông tin và gợi ý bước tiếp theo | SV, GV |
| BT-AI-04 | `poll-coordinator` | Tin nhắn/nội dung trao đổi; phương án thắng của bình chọn phân công; yêu cầu nhiệm vụ, cấp độ PD, mốc do GV đặt | Phân loại 1 trong 4 nhóm (Bầu trưởng nhóm, Phân công nhiệm vụ, Chọn đề tài, Quyết định chung) + phương án nháp; cặp (Người phụ trách – Đầu việc); checklist theo mốc kèm thời hạn nội bộ gợi ý | SV (trưởng nhóm áp dụng) |
| BT-AI-05 | `survey-insights` | Câu trả lời tự luận của khảo sát nhóm; phản hồi chuyên gia | Cụm chủ đề + tỉ lệ + cảm xúc; góp ý chuyên gia tách riêng; đoạn tổng hợp số liệu và đề xuất cải tiến; danh sách phản hồi lạc đề/kém chất lượng để rà soát | Chủ khảo sát, GV phụ trách nhóm (cùng quyền màn thống kê hiện có; kết quả riêng theo người yêu cầu, không chia sẻ qua nhóm) |
| BT-AI-06 | `slide-review` | Tệp slide PDF/PPTX; báo cáo của nhóm | Từng trang: nhồi chữ, thiếu hình/biểu đồ, lệch bố cục, mạch dẫn dắt; đối chiếu luận điểm với báo cáo, cảnh báo lệch/sót | SV, GV |
| BT-AI-07 | `interview-transcript` | Tệp ghi âm/video phỏng vấn chuyên gia | Bản chép lời có mốc thời gian, tách lượt nói (gợi ý vai), nhận xét chính, việc cần sửa/bổ sung (đầu vào BT-AI-04) để nhóm xác nhận | SV, GV |
| BT-AI-08 | `progress-risk` | Mốc, nhiệm vụ, tiến độ, bài đã nộp, kết quả BT-01/05/06/07, đề cương (BT-02), cấp độ PD, trao đổi nhóm | Nguy cơ trễ/dồn việc cuối kỳ, điểm nghẽn (việc chờ việc), nguyên nhân, gợi ý tách/chia lại việc; tóm tắt nút thắt cho GV; cảnh báo qua BT-03 | SV, GV |
| BT-AI-09 | `contribution-draft` | Nhiệm vụ đã giao (BT-04), bài nộp, minh chứng, đánh giá chéo, tin nhắn | Bảng dự thảo: đầu việc đã làm, chất lượng, tỉ lệ đóng góp gợi ý, ghi chú dẫn chứng, cờ lệch với tự đánh giá; xuất CSV; trưởng nhóm chỉnh rồi nộp qua luồng đóng góp hiện có | SV (trưởng nhóm), GV xem |
| BT-AI-10 | `grade-forecast` | Kết quả BT-01/05/06/07, rubric học phần, cấp độ PD, bài mẫu (kho) | Khoảng điểm tham khảo theo tiêu chí + dẫn chứng; tiêu chí kéo điểm; nhận xét nháp cho GV | SV nhóm, GV |
| BT-AI-11 | `recommendations` | Đề cương (BT-02), lỗi báo cáo (BT-01), điểm nghẽn (BT-08), hồ sơ chuyên gia, kho tài liệu | Xếp hạng chuyên gia kèm lý do; tài liệu/biểu mẫu/bài mẫu sát vướng mắc | SV, GV |

## 4. Giới hạn đã biết

- Mô hình mặc định `qwen2.5:7b` (đổi từ `qwen2.5:3b` ngày 25/12/2026 theo yêu cầu chủ dự án để câu chữ tiếng Việt tốt hơn; chậm hơn bản 3b). Câu chữ vẫn là gợi ý, người dùng cần kiểm tra. Có thể đổi `OLLAMA_MODEL` khi máy chủ có tài nguyên khác.
- PPTX không render được ảnh trên máy chủ; thẩm định thị giác dùng ảnh trang khi nộp slide dạng PDF, còn PPTX dùng đặc trưng bố cục (số chữ, hình, biểu đồ, vùng phủ).
- Whisper không tự nhận diện người nói; lượt nói được tách theo khoảng lặng/ngữ cảnh và gắn vai gợi ý để người dùng sửa.
- Cấp độ PD lấy theo giảng viên đặt (`ai_course_settings`), nếu chưa đặt thì suy từ mã/tên học phần.

## 5. Định dạng tệp tải lên — 25/12/2026

`FileService.DetectType` nhận diện tệp theo nội dung (không theo tên). Ngoài PNG/JPEG/PDF như trước, hệ thống nhận thêm các định dạng mà BT-AI-01/06/07 cần:

| Nhóm | Định dạng | Cách kiểm |
|---|---|---|
| Văn bản/slide | DOCX, PPTX | Gói ZIP có `[Content_Types].xml` và `word/document.xml` hoặc `ppt/presentation.xml`. Chỉ đọc tên mục, không giải nén. Gói có `vbaProject.bin` (macro) hoặc gói Office khác bị từ chối. |
| Âm thanh | MP3, WAV, M4A, OGG | `ID3`/frame sync, `RIFF…WAVE`, `ftyp M4A`, `OggS` |
| Video | MP4, WEBM, MOV | `ftyp` (brand khác M4A), EBML `1A45DFA3`, brand `qt` |

- Kiểu MIME trình duyệt khai báo phải khớp với kiểu nhận diện được (chấp nhận các bí danh phổ biến, ví dụ `audio/x-m4a`, `audio/x-wav`).
- Mọi tệp vẫn: tối đa 50 MB, lưu Quarantined, quét bằng máy quét rồi mới thành Clean, private theo ACL hiện hành.
- Route tải về vẫn chỉ cho hiển thị inline với ảnh; các loại khác trả về dạng tải xuống, kèm `nosniff` và CSP sandbox.
- Bản ghi phỏng vấn dài nên xuất MP3/M4A bitrate thấp để vừa 50 MB.
- Kiểm chứng: `UploadTypeTests` (xUnit). Mã lỗi khi sai định dạng vẫn là `FILE_TYPE` 422.
