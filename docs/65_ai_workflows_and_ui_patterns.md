# Rà soát nghiệp vụ toàn dự án, nâng cấp Trợ lý AI và mẫu giao diện (06/12/2026)

Tài liệu này ghi lại kết quả rà soát nghiệp vụ toàn dự án, các cải thiện đã triển
khai cho Trợ lý AI theo định hướng của chủ dự án, và các mẫu giao diện lấy cảm
hứng từ dự án mã nguồn mở trên GitHub.

Nguyên tắc giữ nguyên: ReactJS (frontend) + Node.js (backend), cơ sở dữ liệu SQL
Server, thiết kế token `--pd-*`, hồ sơ bất biến, quyền học thuật theo vai trò và
enrollment, khảo sát anonymous aggregate-only.

## 1. Kết quả rà soát nghiệp vụ

Rà soát đi theo từng miền nghiệp vụ và phân loại thành lỗi nghiêm trọng (sai
nghiệp vụ / sai dữ liệu), lỗi trung bình (độ tin cậy, hiệu năng) và lỗi giao diện.

### 1.1. Trợ lý AI

| Vấn đề | Mức | Xử lý |
| --- | --- | --- |
| Bảng đối chiếu báo cáo chỉ tách 2 nhóm, thiếu "Dư thừa" và "Đánh giá cao" | Nghiêm trọng | `coverageTable` tách đủ 4 nhóm theo định hướng chủ dự án |
| `level` bị đảo ngược (độ bao phủ cao lại gắn cảnh báo) | Nghiêm trọng | Ngưỡng đảo lại: `< 40 → high`, `< 70 → warning` |
| Corpus tìm trùng chỉ đọc được với sinh viên, giảng viên/chuyên gia không có nội dung để đối chiếu | Nghiêm trọng | Mở phạm vi `role IN ('student','lecturer')` và đọc thêm `evaluation_requests` cho chuyên gia |
| Hai request đồng thời tạo trùng hội thoại | Trung bình | `WITH(UPDLOCK,HOLDLOCK)` trong transaction khi tạo hội thoại |
| Tin nhắn người dùng bị ghi trước khi phân tích, gây lệch hội thoại khi lỗi quyền | Trung bình | Chỉ ghi tin nhắn người dùng sau khi phân tích thành công |
| Bảng `ai_workload_checks` phình vô hạn khi mở lại trang nhiều lần | Trung bình | `MERGE` theo (người dùng, nhóm, mốc, ngày) |
| Không giới hạn số tài liệu Word tạo trong một ngày | Trung bình | Tối đa 20 tài liệu/ngày, trả 429 khi vượt |
| `POST /ai/documents` cho phép thiếu `requestId` | Trung bình | `requestId` bắt buộc |

### 1.2. Nhóm và cộng tác

| Vấn đề | Mức | Xử lý |
| --- | --- | --- |
| Kiểm tra sức chứa nhóm rồi thêm thành viên không nguyên tử | Trung bình | `WITH(UPDLOCK,HOLDLOCK)` khi kiểm tra sức chứa và thêm thành viên. Vẫn cho phép một sinh viên ở nhiều nhóm trong cùng lớp theo `docs/57` (mô hình nhóm không phân loại) |
| `GET /groups/:id/tasks` dùng N+1 query khi lấy người được giao | Trung bình | Gom một lần theo `task_id` rồi chia nhóm trong bộ nhớ |
| `contributionSnapshot` lọc lồng nhau trong vòng lặp (O(N²)) | Trung bình | Tính trước số người được giao theo từng nhiệm vụ bằng `Map` |

### 1.3. Yêu cầu góp ý chuyên gia

| Vấn đề | Mức | Xử lý |
| --- | --- | --- |
| Yêu cầu ở trạng thái `NeedMoreInformation` không nhận được `accept` → kẹt vòng | Nghiêm trọng | Cho phép `accept` từ `NeedMoreInformation` |

### 1.4. Giao diện

| Vấn đề | Mức | Xử lý |
| --- | --- | --- |
| Dùng token không tồn tại (`--pd-text-muted`, `--pd-text`) | Nghiêm trọng | Chuyển sang `--pd-ink-3`, `--pd-ink` |
| Khung trợ lý đè lên ô soạn tin ở màn nhắn tin trên mobile | Nghiêm trọng | Giảm chiều cao panel và chừa chỗ cho composer |
| Bảng bốn nhóm tràn ngang không cuộn được trên mobile | Trung bình | `.ai-assistant__table-wrap` cuộn ngang |
| Thiếu nhãn "cần tự kiểm tra" cho kết quả tự động | Trung bình | Mọi phản hồi có `requiresReview: true`, hiển thị banner trong bong bóng |
| Tablist không hỗ trợ phím mũi tên | Trung bình | `aria-selected`, `aria-controls`, `tabIndex`, điều hướng Left/Right |
| Bảng thiếu `caption` và `scope` | Trung bình | Bổ sung `caption`, `scope="col"`, `scope="row"` |
| Không có trạng thái kết nối rõ ràng | Nhỏ | Chỉ báo trạng thái trên đầu khung trợ lý |
| Lỗi mạng không có đường khôi phục | Nhỏ | `useOnlineStatus` + `ErrorState` có nút thử lại |

## 2. Nâng cấp Trợ lý AI theo định hướng chủ dự án

### 2.1. So khớp nội dung phỏng vấn với đề tài

`assessInterviewFit({ answers, topic, references })` trong `backend/src/ai/engine.js`:

- Tính `topicCoverage` (phần đề tài được đề cập trong câu trả lời) và
  `answerCoverage` (phần câu trả lời bám đề tài), rồi lấy `fitScore` là trung
  bình hai tỉ lệ.
- So khớp cosine với corpus nội dung phỏng vấn cũ để phát hiện trùng ý.
- Trả về `directions` là hướng triển khai cụ thể: `align-topic`, `name-features`,
  `expand-answer`, `differentiate`, `keep`.
- API `GET /ai/interviews/:id/fit` đọc đề tài đã đăng ký của nhóm
  (`topic_selections` + `topics`) và nội dung trao đổi đã lưu, trả kèm
  `topicTitle`, `hasTopic` để frontend không phải tự suy đoán.

Kết quả luôn `requiresReview: true`: trợ lý **không** kết luận nội dung phỏng
vấn, chỉ gợi ý để người dùng mở rộng hoặc làm rõ.

### 2.2. Đối chiếu khối lượng công việc

- Nguồn chuẩn là tỉ lệ đã ghi trong bảng đóng góp; đối chiếu với tỉ lệ khối
  lượng đã hoàn thành tính từ nhiệm vụ.
- Trạng thái: `aligned` (±10 điểm), `understated` (làm nhiều hơn tỉ lệ ghi),
  `overstated` (tỉ lệ ghi cao hơn thực tế).
- API `GET /ai/groups/:id/workload` chỉ đọc; không sửa tỉ lệ đóng góp.

### 2.3. Dự báo khả nối kịp hạn

`assessDeadlineRisk` dùng mốc tuyến tính có giải thích (đã dùng ở
`docs/42` cho cảnh báo tiến độ), áp cho từng nhiệm vụ trong
`GET /ai/interviews`/`POST /ai/messages` với `taskId`. Thiếu ngày bắt đầu thì
không suy đoán.

### 2.4. Chất lượng ghi hình và phỏng vấn thật

- Chỉ số đo trong trình duyệt (`frontend/src/workspace/offline-interview.tsx`):
  nhiễu âm thanh qua Web Audio API, độ sáng và nét khung hình qua Canvas, nhiễu
  màu, chuyển động, tỉ lệ có nội dung, số lần đổi người nói.
- Máy chủ **chỉ so ngưỡng** (`assessRecordingQuality`), không đọc video.
- Sửa lỗi cảnh báo sai: chỉ đánh giá những chỉ số thực sự có trong đầu vào
  (kiểm tra bằng `has(key)`). Khi không đo được chỉ số nào, kết luận là
  `unknown` chứ không phải `unlikely`.
- Video tải lên kiểm tra chữ ký nhị phân, giới hạn 50 MB, quét an toàn, không
  gửi đi để phân tích ngoài.

### 2.5. Tài liệu Word từ nội dung trao đổi

- `POST /ai/interviews/:id/document` và `POST /ai/documents` dựng `.docx` bằng
  `backend/src/ai/word-builder.js` (không phụ thuộc thư viện nặng).
- Nội dung gồm: câu hỏi, câu trả lời, tổng kết (nếu có) và bảng đối chiếu với
  nội dung cần có.
- Khi nội dung trao đổi thiếu, API trả `missing` để frontend nhắc bổ sung.

### 2.6. Hai hình thức phỏng vấn

| Hình thức | Mã | Bắt buộc |
| --- | --- | --- |
| Họp trực tuyến qua web (tự ghi hình) | `Video` | Lịch hẹn, phiên web |
| Phỏng vấn trực tiếp (ngoại tuyến) | `VideoOffline` | **Bắt buộc** tải lên tệp video; file nội dung trao đổi là tuỳ chọn |

### 2.7. Thông báo nhỏ của nhân vật trợ lý

- `dbo.ai_notices` sinh khi nhiệm vụ được duyệt hoàn thành (topic
  `task-completed`) và khi chỉ số ghi hình bất thường (topic `recording-quality`).
- Nhân vật hiện huy hiệu số chưa đọc; khung chat mở ra hiện **bong bóng cảnh báo
  chủ động** cho thông báo chưa đọc có chủ đề `recording-quality`, kèm nút mở
  hồ sơ liên quan.
- Thông báo nhỏ không gửi thư.

### 2.8. Gợi ý câu hỏi nhanh

`SuggestionChips` trong `frontend/src/ui/Basics.tsx`: các chip gợi ý theo phạm vi
ngữ cảnh (`general`, `report`, `interview`, `task`), chỉ hiện khi lịch sử hội
thoại còn trống và tự ẩn sau câu hỏi đầu tiên. Chip gửi thẳng, không điền sẵn vào
ô nhập.

## 3. Mẫu giao diện lấy cảm hứng từ dự án mã nguồn mở

Các nguồn dưới đây chỉ dùng để **tham khảo nguyên tắc thiết kế**; không sao chép
mã, không lấy asset, không đưa dependency mới. Toàn bộ hiện thực dùng token
`--pd-*` sẵn có của dự án và tuân thủ `docs/61` (mọi chuyển động tắt khi
`prefers-reduced-motion: reduce`).

| Nguồn tham khảo | Nguyên tắc lấy | Áp dụng trong dự án |
| --- | --- | --- |
| [coros-hq/lume](https://github.com/coros-hq/lume) | Widget trợ lý nổi có điểm bám, gợi ý nhanh khi người dùng còn bỏ ngỏ | `SuggestionChips`, mascot bám khung chat, bong bóng cảnh báo chủ động |
| [hasral/dashral](https://github.com/hasral/dashral) | Bảng điều khiển với bảng cuộn ngang an toàn, badge trạng thái | `.ai-assistant__table-wrap`, `caption`/`scope`, chỉ báo trạng thái kết nối |
| [michaelpelagio9830/chatterkit](https://github.com/michaelpelagio9830/chatterkit) | Khung chat có dialog semantics, quản lý focus, `aria-live` | `role="dialog"`, Escape đóng, trả focus về nút nhân vật, `aria-live="polite"` |
| [shadcn-ui/ui](https://github.com/shadcn-ui/ui) | Tablist điều hướng bằng phím mũi tên, trạng thái focus rõ | `role="tablist"`, `aria-selected`, `tabIndex`, Left/Right |
| [radix-ui/primitives](https://github.com/radix-ui/primitives) | Nguyên tắc composable primitive, focus ring nhất quán | `outline` theo `--pd-focus`, tách `SuggestionChips` thành primitive dùng lại được |
| [picocss/pico](https://github.com/picocss/pico) | Thiết kế dựa trên token CSS, không hardcode màu | Bổ sung token còn thiếu, thay hex/rgba cứng bằng token `--pd-*` |
| [tabler/tabler-icons](https://github.com/tabler/tabler-icons) | Bộ icon nhất quán, dùng `currentColor` | `frontend/src/ui/Icon.tsx` giữ icon nội tuyến theo token màu hiện có |

Ghi chú: các liên kết trên là nguồn tham khảo nguyên tắc. Mọi mã trong dự án là
mã viết mới theo quy ước của dự án.

## 4. Token bổ sung

`frontend/src/styles/tokens.css` bổ sung các token còn thiếu được dùng sai chỗ:
`--pd-primary-ink`, `--pd-primary-a12`, `--pd-accent-a30`, `--pd-slot-pending`,
`--pd-seat-empty`, `--pd-segmented-bg`. Các giá trị hex/rgba cứng trong
`ui.css` được thay bằng token ngữ nghĩa.

## 5. Kiểm chứng

- `npm run check` gồm: `check:architecture`, typecheck frontend, test frontend,
  test backend, smoke + review MCP. Kết quả: 55/55 test backend pass, MCP
  review 0 lỗi 0 cảnh báo.
- `npm run test:integration` chạy trên `ProjectDesign2027_Test`.
- `frontend/test/web-routes.test.js` kiểm tra URL chuẩn của trang Trợ lý AI và
  giới hạn vai trò.
- `backend/test/ai-engine.test.js` kiểm tra chuẩn hóa, bốn nhóm đối chiếu, tìm
  trùng, chất lượng ghi hình, đối chiếu khối lượng, dự báo hạn và so khớp
  phỏng vấn với đề tài.

## 6. Ngoài phạm vi

- Không phát hiện giấu lập sinh trị liệu hay xác thực giọng nói.
- Không tự động tạo phần trình bày, hình ảnh hoặc nội dung báo cáo.
- Không tự chấm điểm, không tự sửa tỉ lệ đóng góp.
- Không tích hợp dịch vụ LLM bên ngoài; mọi mở rộng trong tương lai phải được
  yêu cầu rõ ràng và cập nhật `docs/64` cùng tài liệu này.
- Không dùng dữ liệu khảo sát anonymous cho bất kỳ mục đích phân tích nào khác.
