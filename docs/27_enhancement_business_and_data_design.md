# 27 — Thiết kế nghiệp vụ, dữ liệu và API nâng cấp

Ngày: **14/11/2026**. Đây là thiết kế triển khai theo [form](25_enhancement_request.md); audit ở [26](26_enhancement_audit_and_implementation_plan.md).

## 1. Quyết định đã được chủ dự án xác nhận

- SQL Server local, database ProjectDesign2027_Dev và ProjectDesign2027_Test riêng.
- Đăng nhập cục bộ; tài khoản nhiều vai trò. Admin cấp vai trò chuyên gia/giảng viên, không tự đăng ký quyền cao.
- Sinh viên sở hữu khảo sát anonymous chỉ xem/xuất aggregate, không được đọc từng phản hồi.
- Chat/bình chọn/nhiệm vụ gắn chính nhóm Project Design; giữ Active group 3–5. Nhóm Draft có thể hình thành và cộng tác trước khi được giảng viên kích hoạt.
- Không mặc định seed account/mật khẩu vào Dev. Test actors của integration chỉ nằm trong DB Test. Sau triển khai, chủ dự án đã yêu cầu riêng tài khoản/nhóm xem thử Dev để dùng giao diện; không tự tạo lại hoặc hardcode credential.

## 2. Use cases và phân quyền

| Actor | Use cases | Điều kiện scope |
|---|---|---|
| Khách | Đăng ký sinh viên; đọc/trả lời khảo sát Public đang mở | Không có API đọc kết quả hoặc metadata nội bộ |
| Sinh viên | Tạo/quản lý khảo sát của mình; chọn chuyên gia/gửi request; chat/vote; cập nhật own task | Chủ sở hữu, enrollment và membership hiện hành |
| Leader | Quản lý nhóm, mời thành viên cùng học phần, tạo/khóa poll, xác nhận quyết định, giao task, duyệt hoàn thành | Leader trong đúng group, không phải global role |
| Giảng viên | Xem/hỗ trợ nhóm thuộc học phần được giao, activate group 3–5 | Enrollment lecturer đúng course; không suy từ global role |
| Chuyên gia | Sửa profile/lĩnh vực của mình, xử lý request gửi đúng người, phản hồi/lịch hẹn | User có role expert, profile/user active và đúng expert_id |
| Admin | Account/role, course/enrollment, danh mục chuyên môn, trạng thái expert | Không tự có quyền raw anonymous, chấm điểm hoặc đọc private chat |

## 3. Business flow và state

```mermaid
flowchart TD
    Student["Sinh viên đăng nhập"] --> Draft["Tạo khảo sát + câu hỏi"]
    Draft --> Preview["Xem trước / chỉnh thứ tự"]
    Preview --> Publish["Phát hành / tạo link"]
    Publish --> Respond["Khách hoặc tài khoản trả lời theo access mode"]
    Respond --> Validate["Kiểm thời gian / câu hỏi / chống trùng"]
    Validate --> Save["Transaction lưu câu trả lời"]
    Save --> Aggregate["Thống kê theo quyền và ngưỡng privacy"]
    Aggregate --> Export["CSV aggregate; raw chỉ cho khảo sát định danh theo quyền"]
```

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Open: Owner phát hành
    Open --> Paused: Owner tạm dừng
    Paused --> Open: Owner tiếp tục trong thời hạn
    Open --> Closed: Owner đóng hoặc hết hạn
    Paused --> Closed: Owner đóng hoặc hết hạn
    Closed --> [*]
```

Schema câu hỏi không sửa sau Open. Clone tạo survey Draft mới. Khảo sát đã có dữ liệu được soft delete; không cascade mất response. Anonymous không liên kết response với user, session hoặc dedupe key; chống trùng và receipt lưu riêng, không chứa responseId. Browser-based duplicate restriction chỉ là best effort; Account mode dùng tài khoản để chặn một lần nhưng không nối user vào anonymous answer.

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Pending: Sinh viên gửi
    Pending --> Accepted: Chuyên gia nhận
    Pending --> Rejected: Chuyên gia từ chối có lý do
    Accepted --> InProgress: Bắt đầu / lưu draft phản hồi
    Accepted --> NeedMoreInformation: Yêu cầu bổ sung
    InProgress --> NeedMoreInformation: Yêu cầu bổ sung
    NeedMoreInformation --> Pending: Sinh viên bổ sung và gửi lại
    Accepted --> Scheduled: Hẹn video
    Scheduled --> InProgress: Ghi kết quả buổi trao đổi
    InProgress --> Completed: Gửi phản hồi đủ điều kiện
    Scheduled --> Completed: Ghi kết quả và hoàn thành
    Draft --> Cancelled: Người gửi hủy
    Pending --> Cancelled: Người gửi hủy
    Accepted --> Cancelled: Người gửi hủy có lý do
```

Submitted là sự kiện gửi trong activity log trước Pending. Phản hồi Completed chỉ đọc; lưu draft không công bố cho sinh viên. Lịch video chỉ quản lý ngày/giờ, xác nhận hoặc đề xuất lại, HTTPS meeting link và kết quả; không tự tạo dịch vụ video call.

```mermaid
flowchart LR
    Group["Membership nhóm dự án"] --> Chat["Lưu tin / realtime sau commit"]
    Chat --> Search["Tìm kiếm server + mở context tin"]
    Group --> Poll["Leader tạo poll"]
    Poll --> Vote["Một ballot/người; chọn một/nhiều theo cấu hình"]
    Vote --> Close["Leader khóa hoặc worker đóng sau hạn"]
    Close --> Snapshot["Snapshot kết quả bất biến"]
    Snapshot --> Tie{"Có kết luận hợp lệ?"}
    Tie -->|"Hòa / không phiếu"| Discuss["Thảo luận hoặc poll mới"]
    Tie -->|"Có phương án thắng"| Confirm["Leader xác nhận"]
    Confirm --> Tasks["Transaction tạo task + assignees + notification"]
```

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Assigned: Leader giao
    Assigned --> Accepted: Người nhận tiếp nhận
    Accepted --> InProgress: Người nhận bắt đầu
    InProgress --> PendingReview: Người nhận nộp kết quả
    PendingReview --> Completed: Leader duyệt
    PendingReview --> Rejected: Leader yêu cầu sửa
    Rejected --> InProgress: Người nhận sửa
    Draft --> Cancelled: Leader hủy
    Assigned --> Cancelled: Leader hủy
    Accepted --> Cancelled: Leader hủy
    InProgress --> Cancelled: Leader hủy
```

Overdue là cờ tính từ due_at và trạng thái, không làm mất trạng thái nghiệp vụ. Trạng thái cũ của UI demo vẫn được giữ; workflow thật dùng nhãn riêng và adapter thật.

## 4. ERD logic

```mermaid
erDiagram
    USERS ||--o{ USER_ROLES : has
    USERS ||--o{ ENROLLMENTS : enrolled
    COURSES ||--o{ ENROLLMENTS : offers
    COURSES ||--o{ PROJECT_GROUPS : contains
    PROJECT_GROUPS ||--o{ GROUP_MEMBERS : has
    USERS ||--o{ GROUP_MEMBERS : joins
    PROJECT_GROUPS ||--o{ CHAT_MESSAGES : discusses
    PROJECT_GROUPS ||--o{ POLLS : votes
    POLLS ||--o{ POLL_OPTIONS : offers
    POLLS ||--o{ POLL_BALLOTS : receives
    POLL_BALLOTS ||--o{ POLL_VOTE_ITEMS : chooses
    POLLS ||--o| GROUP_DECISIONS : confirms
    GROUP_DECISIONS ||--o{ TASKS : creates
    TASKS ||--o{ TASK_ASSIGNEES : assigns
    TASKS ||--o{ TASK_ACTIVITY : records
    USERS ||--o{ SURVEYS : owns
    SURVEYS ||--o{ SURVEY_QUESTIONS : asks
    SURVEY_QUESTIONS ||--o{ SURVEY_OPTIONS : offers
    SURVEYS ||--o{ SURVEY_RESPONSES : receives
    SURVEY_RESPONSES ||--o{ SURVEY_ANSWERS : contains
    USERS ||--o| EXPERT_PROFILES : has
    EXPERT_PROFILES ||--o{ EXPERT_EXPERTISE : covers
    EXPERTISE_CATEGORIES ||--o{ EXPERT_EXPERTISE : classifies
    USERS ||--o{ EVALUATION_REQUESTS : requests
    EXPERT_PROFILES ||--o{ EVALUATION_REQUESTS : handles
    EVALUATION_REQUESTS ||--o{ EVALUATION_RESPONSES : answers
    EVALUATION_REQUESTS ||--o{ EXPERT_APPOINTMENTS : schedules
    USERS ||--o{ NOTIFICATIONS : receives
```

Không có quan hệ từ anonymous SurveyResponses sang Users/Session/DedupeKey. Attachments là kho private dùng chung, gắn entity qua liên kết có kiểm quyền; metadata không chứa public storage URL. Không tạo hai loại membership cho chat và project group.

## 5. API surface dự kiến, prefix /api/v1

| Phần | API |
|---|---|
| Identity | GET auth/csrf; POST auth/register, auth/login, auth/logout; GET me |
| Admin | GET/PATCH admin/users; CRUD admin/courses; quản lý enrollment và expertise categories |
| Nhóm | GET/POST groups; GET/PATCH groups/:id; invitations; accept/decline; remove member; leave; activate |
| Survey | GET/POST surveys; GET/PATCH/DELETE surveys/:id; clone/preview/publish/pause/close; responses/statistics/export |
| Public survey | GET public-surveys/:slug; POST public-surveys/:slug/responses |
| Chuyên gia | GET experts/categories; GET/PUT expert-profile; GET experts/:id; GET/POST evaluation-requests |
| Request | GET/PATCH evaluation-requests/:id; transition; response draft/submit; appointments; activity |
| Chat | GET/POST groups/:id/messages; search; messages/:messageId/context |
| Poll | GET/POST groups/:id/polls; GET polls/:id; vote; close; confirm-decision |
| Task | GET/POST groups/:id/tasks; GET my-tasks; PATCH tasks/:id; transition; comments/activity |
| File | Upload private, status và authorized download; không mount storage như static |
| Notification | GET notifications; POST notifications/:id/read |

Đường dẫn thực tế và payload được cập nhật theo từng module khi triển khai; bảng này không phải tuyên bố endpoint đã chạy.

## 6. Transaction, realtime và background jobs

- Các query dùng parameters; migration version/checksum, khóa schema và target whitelist dev/test; không drop DB hoặc sửa migration đã áp dụng.
- Session lưu SQL, cookie HttpOnly/SameSite; CSRF cho mutation tài khoản, scrypt password hash, throttle auth. Secrets ở env bị Git bỏ qua.
- Membership/capacity, submit response, close/snapshot poll, confirm decision + tasks/notification và submit expert response dùng transaction.
- Unique ballot, message client id, decision per poll và command idempotency chặn gửi lặp; stale version trả conflict.
- Socket chỉ join room sau khi kiểm membership. Tin lưu trước khi emit; reconnect tải từ SQL cursor; khi revoke membership phải rời room.
- Worker kiểm deadline từ SQL; startup kiểm lại những poll đã hết hạn. Vote vẫn kiểm thời gian ngay trong transaction kể cả worker chưa tick.
- Full-text SQL chưa cài: search ở server có scope/filter/pagination; đo và nâng cấp index/full-text khi cần, không tải toàn bộ tin để tìm phía client.
- Scanner local đã phát hiện Windows Defender đang chạy. Upload vào quarantine, quét thực tế, chỉ Clean được tải/đính kèm; lỗi scanner giữ tệp không tải được.
- CSV chống công thức spreadsheet; thống kê từ SQL, không dùng mẫu số public không xác định hoặc số liệu hard-code.

## 7. Triển khai theo migration và kiểm thử

- 001_identity: users, roles, SQL sessions, audit, notification.
- Migration tiếp theo thêm course/group và domain; không sửa 001 sau khi đã áp dụng.
- Kiểm trên DB Test riêng bằng HTTP và SQL; fixture không được seed vào DB Dev.
- Auth đã kiểm thực tế: session/CSRF, role escalation bị chặn, admin grant expert, logout revokes session.
- Các module còn lại phải có tests thành công, validation, ownership, duplicate/concurrency và E2E trước nghiệm thu.

## Trạng thái thực thi 14/11/2026

Thiết kế trên được hiện thực bằng migration 001–004 và module React/Node. Nháp request chỉ student owner đọc; nháp response và tệp expert chưa công bố chỉ expert đọc. Đổi lịch xác nhận thay thế lịch cũ cùng request và chặn trùng request khác. Quyền bị thu hồi áp dụng ở group detail, personal queue và Socket. Mô tả endpoint, cấu hình, giới hạn và bằng chứng kiểm tra cuối ở [docs/28](28_enhancement_implementation_and_operations.md).
