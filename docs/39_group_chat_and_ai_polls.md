# 39 — Nhóm chat và trợ lý AI cho bình chọn

Cập nhật **21/11/2026**, theo yêu cầu trực tiếp và ảnh tham khảo Zalo của chủ dự án. Giữ **ReactJS + Node.js/Express + SQL Server**; chỉ dùng chính nhóm Project Design. Nguồn nghiệp vụ học phần vẫn là [30](30_role_workflows_implementation.md) và [31](31_user_functional_requirements_source.md). Các thiết lập dưới đây là chức năng của sản phẩm, không phải quy định chính thức của UEF.

## Chức năng hiện hành

| Phần | Hành vi |
|---|---|
| Hội thoại | Tin nhắn realtime, gửi lại an toàn, tải lịch sử, tìm từ khóa/người gửi/khoảng ngày, mở ngữ cảnh; đọc và đang nhập |
| Tương tác | Trả lời trích dẫn, @ nhắc thành viên, biểu cảm trong nội dung, năm loại cảm xúc, sửa/thu hồi tin của mình trong 24 giờ |
| Bảng tin | Thông tin/thành viên, tin ghim, ghi chú/nhắc hẹn, bình chọn, ảnh, tệp PDF, liên kết; mở bằng nút, mobile chiếm khung hội thoại |
| Quản lý | Trưởng nhóm giới hạn gửi/sửa tin, ghim và ghi chú; thành viên tự tắt nhắc tên/nhắc hẹn và ghim cuộc trò chuyện |
| Bình chọn | Tạo ngay trong chat hoặc trang bình chọn; hộp hai cột theo ảnh, chủ đề tối đa 200 ký tự, thêm/bỏ phương án, thời hạn, hẹn giờ mở, nút Hủy/Tạo và xác nhận |
| Thiết lập bình chọn | Ghim, chọn nhiều, đổi phiếu trước hạn, cho thêm phương án với quyết định chung, kết quả trực tiếp/sau khóa, ẩn kết quả tới khi bỏ phiếu, ẩn danh tính với thành viên |
| AI | Nút trợ lý thu gọn; phân loại nội dung do người tạo nhập, giải thích giới hạn/trạng thái, người tạo áp dụng và chỉnh đề xuất trước khi đăng |

Không có nút giả cho gọi nhóm/ghi hình, sticker bên ngoài, Excel hoặc link tham gia công khai. Gọi phỏng vấn chuyên gia đã có luồng riêng. Tệp giữ whitelist PDF/PNG/JPEG và tối đa 50 MB sau quét; ảnh tham khảo Excel không thay quy tắc tệp của dự án. Không tự xóa lịch sử học tập hay cho phép kick/rời nhóm Active theo quyền của một ứng dụng chat phổ thông. Quản lý thành viên chuyển tới trang nhóm hiện có.

## Loại bình chọn và kết quả

| Loại | Điều kiện | Khi khóa với người/phương án thắng duy nhất |
|---|---|---|
| Leader — Bầu trưởng nhóm | Nhóm Draft chưa bầu xong; người giữ quyền tạm tạo; một phiếu/người, không đổi | Đổi quyền trưởng nhóm atomic nếu ứng viên còn là thành viên |
| Topic — Chọn đề tài | Nhóm Active; đúng cửa sổ chọn đề tài, danh sách thuộc học phần | Tạo lựa chọn Pending để giảng viên duyệt; không giao nhiệm vụ |
| Work — Phân công nhiệm vụ | Nhóm Active; trưởng nhóm thiết lập kế hoạch và người nhận | Tạo quyết định/task/assignee/thông báo cùng transaction, không trùng khi khóa lại |
| General — Quyết định chung | Nhóm Active; lịch họp, công cụ, màu sắc hoặc phương án chung | Lưu snapshot kết quả; không đổi trưởng nhóm, chọn đề tài hoặc tự tạo nhiệm vụ |

Work có hai cách: chọn người nhận **một nhiệm vụ chung**, hoặc chọn phương án với **kế hoạch công việc riêng**. Với cách đầu, mỗi thành viên được đưa ra bình chọn là một phương án, cùng nội dung/hạn nhiệm vụ; người thắng là assignee. Với cách sau, trưởng nhóm xem và xác nhận từng kế hoạch. Work chưa có kế hoạch tiếp tục cho trưởng nhóm xác nhận nhiệm vụ sau khi đóng.

Hòa hoặc không có phiếu: không chuyển quyền hoặc giao việc; nhóm cần bình chọn lại. Hết hạn scheduler tự đóng và phát sự kiện realtime; trưởng nhóm được khóa sớm sau xác nhận. Thời hạn phải sau lúc mở, trong tương lai lúc tạo và không vượt ngày kết thúc học phần; không có chế độ vô hạn vượt học phần. Nhóm/học phần đóng thì lịch sử vẫn đọc được và các thao tác ghi bị chặn trên server.

Cho thêm phương án chỉ áp dụng General để tránh thêm ứng viên/đề tài/người nhận không hợp lệ. Tối đa 20 phương án; thêm trùng trả phương án hiện có; thêm và bỏ phiếu được khóa transaction cùng nhóm/bình chọn. Không sửa/xóa phương án đã đăng. Tối đa 3 tin ghim (giảm từ 10 khi gộp nhánh cộng sự 27/12/2026), 10 bình chọn ghim và 100 ghi chú đang lưu mỗi nhóm.

## AI cục bộ: phạm vi và cách đánh giá

`backend/src/collaboration/poll-assistant.js` dùng **Multinomial Naive Bayes** với từ và cặp từ, Laplace smoothing, chuẩn hóa tiếng Việt có/không dấu; model `pd-intent-nb-1`. Bộ huấn luyện cố định 76 câu do dự án soạn: Leader 18, Work 18, Topic 17, General 23; nguồn tại `poll-intents.js`. Không dùng lịch sử trò chuyện hoặc dữ liệu người học để huấn luyện.

Đây là mô hình phân loại ý định nhỏ, **không phải LLM sinh nội dung**. Chỉ phân tích đoạn người tạo chủ động gửi; không gửi dữ liệu/API key tới nhà cung cấp AI, không tự tạo option/đề tài/người dùng hoặc suy ra hạn/giao việc từ tên trong văn bản. Thành viên/đề tài lấy từ SQL đúng scope; kế hoạch/hạn do người tạo nhập và duyệt.

Ngưỡng từ chối gợi ý: ít từ đã biết, điểm đầu dưới 0,55, chênh với nhãn thứ hai dưới 0,18, phủ định hoặc nhiều mục đích quan trọng trong cùng câu. Điểm trên thang 100 là điểm tương đối của mô hình, chưa hiệu chỉnh như xác suất đúng. Người dùng luôn có thể chọn thủ công; server kiểm quyền/trạng thái độc lập kết quả AI.

Bộ 16 câu giữ riêng trong unit test phân loại đúng **14/16** tại lần kiểm tra, không là benchmark sản xuất. Nội dung lạ/ngắn/đa nghĩa có thể nhận diện sai. AI không tham gia chấm điểm, tỷ lệ đóng góp, quyết định chuyên gia hoặc cấp quyền.

## Dữ liệu và API

Migration **015–017**, nối tiếp 014; không sửa migration đã áp dụng:

- Chat: reply/edit/recall/version/hash trên `chat_messages`; `chat_reactions`, `chat_mentions`, `chat_pins`, `chat_settings`, `chat_preferences`, `chat_notes`.
- Poll: General và các thiết lập hiển thị/thêm phương án/ghim; `client_id` + command hash và unique index chống tạo trùng.
- Nội dung ghi chú, tin nhắn, phiếu nằm trong database riêng tư; audit chỉ ghi actor/action/id/version/quyền, không chép nội dung chat.

Tất cả đường dẫn bên dưới có tiền tố `/api/v1`, yêu cầu session/role-context hiện hành; phương thức ghi có CSRF. API ngoài scope trả 404, thiếu quyền 403, stale/state conflict 409, validation 422, rate limit 429.

| API | Chức năng |
|---|---|
| GET/PATCH `/groups/:id/chat-settings` | Quyền nhóm/version và cờ writable tính theo server; PATCH chỉ leader |
| PATCH `/groups/:id/chat-preferences` | muted/pinned của chính tài khoản, không đổi người khác |
| GET `/groups/:id/chat-board` | Tin ghim, ghi chú và read receipts cùng nhóm |
| GET `/groups/:id/chat-resources?kind=media|files|links` | Danh mục đã chia sẻ, phân trang, bỏ tin đã thu hồi |
| POST `/groups/:id/messages` | `{clientId,body,attachmentId?,replyToId?,mentionIds?}`; replay nguyên nội dung trả tin cũ |
| GET/PATCH `/groups/:id/messages/:messageId` | Đọc một tin; sửa `{body,version}` của chính mình |
| POST `/groups/:id/messages/:messageId/recall` | `{version}`; xóa nội dung/attachment khỏi tin, cảm xúc/mention/ghim |
| PUT `/groups/:id/messages/:messageId/reaction` | `{reaction,active}` đặt/bỏ idempotent; DTO mine riêng từng người |
| PUT `/groups/:id/messages/:messageId/pin` | `{pinned}`; kiểm quyền ghim, scope và quota |
| POST `/groups/:id/chat-notes` | `{clientId,title,body?,remindAt?}`; replay/hash, hạn trong học phần |
| DELETE `/groups/:id/chat-notes/:noteId` | `{version}`; người tạo hoặc leader hủy ghi chú/nhắc chưa gửi |
| POST `/groups/:id/poll-assistant` | `{text}` → nhãn/điểm/needsChoice/blocked/allowedKinds; chỉ leader và còn writable |
| POST `/groups/:id/polls` | Hợp đồng cũ + General, clientId tùy chọn, pinned, allowAddOptions, hideResultsUntilVote, anonymousVoters |
| POST `/polls/:id/options` | `{label}`, chỉ General được phép và đang mở |
| PUT `/polls/:id/pin` | `{pinned}`, leader của nhóm |
| GET/vote/close/confirm `/polls/:id` | Giữ API hiện có; thêm canManage, option taskPlan, myVote và voters theo chính sách |

Socket: `chat:message`, `chat:changed`, `chat:board`, `chat:read`, `chat:typing`, `poll:changed`; typing xác thực lại session/generation/role/enrollment/membership và giới hạn tần suất. DTO message/receipt chuyển BIGINT SQL thành số JSON nhất quán với giới hạn cursor API. Reconnect tải lại các tin gần nhất; bản nháp composer được giữ.

## Quyền riêng tư và ngoại lệ

- Admin/giảng viên/chuyên gia không được đọc chat chỉ nhờ role; phải là student thành viên có enrollment phù hợp. Không mở scope học thuật của họ.
- Bật “Ẩn người bình chọn” chỉ che danh tính với thành viên; hệ thống vẫn lưu phiếu theo user để kiểm một phiếu/người. Đây không phải khảo sát ẩn danh không liên kết tài khoản. UI nói rõ điều này. Khi tắt, người bỏ phiếu thấy cảnh báo trước khi gửi. Danh sách người bỏ phiếu chỉ trả khi kết quả đã được phép hiển thị; dữ liệu khảo sát aggregate-only giữ nguyên.
- Tin nhắc tên/nhắc hẹn chỉ chứa tiêu đề thông báo chung và link về nhóm; không đưa nội dung chat vào email. muted chặn hai loại thông báo này. Capture/Gmail giữ cấu hình và phạm vi đã cho phép ở [38](38_gmail_from_shopping_reference.md).
- Recall làm mất nội dung ở kết quả tìm kiếm/tệp/ghim/trích dẫn; người khác không tải tệp chỉ còn gắn với tin đã thu hồi. Người tải trước hoặc chủ tệp có thể vẫn giữ bản riêng; không hứa xóa dữ liệu khỏi thiết bị người nhận.
- Nội dung và link render bằng text node, chỉ http/https, không `innerHTML`; bí mật và lịch sử không đưa vào AI, log hoặc Git.
- Phiếu/nhắc hẹn/tin được ghi nhận atomic, version chống lost update; tạo poll, gửi tin, ghi chú có chống replay. Chốt đồng thời không tạo nhiệm vụ trùng. Không tự seed dữ liệu Dev khi mở web.

## Kiểm chứng và vận hành

- Build frontend/backend/MCP đạt. Unit frontend **23/23**, backend **32/32** (gồm 3 kiểm tra mô hình, tập giữ riêng 14/16).
- SQL/HTTP/Socket: **109/109** test tích hợp đạt, gồm **17** test chat/AI bổ sung, replay đồng thời, stale/version, thu hồi tệp, ngoài thời gian học phần và Socket. MCP smoke 11 tool/2 prompt/102 resource; review **92 file, 0 lỗi/0 cảnh báo**.
- Browser: hai tài khoản thật trong **database Test**, tạo General qua form/switch/confirm, thành viên thêm phương án/bỏ phiếu, AI gợi ý Work, khóa → My Tasks, realtime, quote/edit; desktop và mobile 390px, không tràn ngang. Ảnh/log để ở output/playwright, không commit.
- Dùng migration Dev/Test rồi chạy React/Node theo README. Backend Dev có scheduler; preview/Test không tự chạy jobs/mailer. Không cần API key AI. Không gửi Gmail thật cho tác vụ này.

URL: `/project-design/sinh-vien/tin-nhan/:groupId`; không thêm website/role mới. Thư viện UI kit vẫn là demo, dữ liệu thật đi qua platform adapter.

### Hàng đợi thông báo trên kết nối SQL tái sử dụng

Đã tái hiện lỗi SQL 650 ở Dev khi kết nối giữ SERIALIZABLE sau transaction: READPAST không hỗ trợ mức cô lập này ([Microsoft — READPAST](https://learn.microsoft.com/en-us/sql/t-sql/queries/hints-transact-sql-table?view=sql-server-ver17#readpast)). Bỏ hint READPAST khỏi câu UPDATE cấp lease; vẫn giữ cập nhật atomic, UPDLOCK/ROWLOCK, hạn lease và attempts. Worker chờ khóa thay vì bỏ qua hàng đang khóa, phù hợp quy mô hàng đợi hiện tại. Kiểm thử SQL trên bảng tạm riêng, trong transaction SERIALIZABLE, xác nhận chỉ claim một lần; không gửi email thật hoặc sửa outbox dữ liệu Dev để kiểm thử.

## Khung chat rộng — 26/11/2026

Trang tin nhắn tràn chiều rộng phần nội dung; danh sách hội thoại co giãn, panel thông tin/tìm kiếm nằm cạnh hoặc nổi theo container 1100px. Sidebar thu gọn và mobile không che ô soạn tin. Không thay API/quyền hoặc loại nhóm. [Bố cục và kiểm chứng](48_wide_group_messenger_layout.md).
