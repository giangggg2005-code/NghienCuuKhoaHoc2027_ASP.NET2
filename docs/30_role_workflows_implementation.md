# 30 — Triển khai theo yêu cầu chức năng 19/11/2026

> **Rà soát 26/11/2026:** Đối chiếu 76 mục chức năng Word và yêu cầu bổ sung; khôi phục bàn giao trưởng tạm thời trước khi rời, xử lý lời mời trùng và đồng bộ yêu cầu tham gia. [Ma trận, kiểm thử và các điều kiện chưa nghiệm thu thực tế](52_requirements_and_group_workflow_audit.md). Không suy đạt 100% từ số ca kiểm thử.

> **Phân cấp mới 26/11/2026:** Học phần là danh mục độc lập; mỗi lớp học phần thuộc một học phần và một học kỳ. Ghi danh/nhóm/nhiệm vụ/điểm theo lớp; các ID courses cũ được giữ làm ID lớp. [Mô hình, quyền, schema 022 và API/UI hiện hành](51_subjects_course_classes_and_semesters.md) thay cách gộp học phần và lớp ở nội dung lịch sử phía dưới.

> **Cập nhật 26/11/2026:** Nhóm thống nhất trong học phần, nhiều tư cách thành viên; giảng viên duyệt thành lập trước, bầu trưởng nhóm tùy chọn sau. Cấu hình sĩ số/hoạt động theo loại nhóm, riêng Project giữ 3–5 suất sinh viên và một suất hiệu lực mỗi học phần. [Yêu cầu, trạng thái, quyền, schema 021 và API hiện hành](46_course_group_hierarchy.md) thay các quy tắc bầu trước duyệt/một nhóm cho mọi loại ở baseline cũ phía dưới.

**Chat và AI bình chọn 21/11/2026:** Giao diện theo ảnh mẫu, hội thoại/bảng tin, bốn loại bình chọn và trợ lý phân loại cục bộ; schema đến 017. [Luồng, quyền, API và kiểm chứng](39_group_chat_and_ai_polls.md).

**Cập nhật bảo mật/tài khoản 21/11/2026:** Chính sách theo đề tài, 28 tài khoản mẫu theo Word, khôi phục mật khẩu tạm ngẫu nhiên và SMTP thử nghiệm; schema đến 013. [Nguồn, luồng, API và kiểm chứng](37_privacy_accounts_and_password_recovery.md).

**Đường dẫn hiện hành 21/11/2026:** Website dùng /project-design/{vai-tro}/{man-chinh}/{man-con}; bốn vai trò có không gian riêng. /lam-viec là hợp đồng nội bộ/alias cũ. [Bản đồ URL, tương thích và kiểm chứng](36_role_based_web_routes.md).

## Phạm vi và nguồn hiện hành

[SOURCE] [Bản chép file Word](31_user_functional_requirements_source.md) và các xác nhận trực tiếp của chủ dự án ngày 19/11/2026. Đây là baseline hiện hành khi mâu thuẫn với docs/00–29 hoặc blueprint demo trước ngày này. Không coi các quy định này là văn bản chính thức của UEF.

[DECISION] Giữ ReactJS/Vite/TypeScript ở frontend/, Node.js/Express ở backend/, SQL Server Dev/Test riêng; local account nhiều role. Anonymous chỉ aggregate; chat/poll/task dùng chính nhóm Project Design. Mật khẩu tối thiểu 6 ký tự, có chữ hoa và ký tự đặc biệt. Hồ sơ chỉ hiện tài khoản đang đăng nhập; không có danh sách tài khoản/mật khẩu lưu để chọn lại.

[IMPLEMENTED] Code đã có cho các luồng trong bảng dưới. Kết quả local và điều kiện dịch vụ bên ngoài được ghi riêng; không đồng nghĩa nghiệm thu production. Gallery cũ /sinh-vien, /giang-vien, /cham tiếp tục là demo; các chức năng thật dùng /lam-viec và adapters/platform.ts. Không nối mock vào SQL.

## Vai trò và quyền

| Vai trò | Quyền và phạm vi |
|---|---|
| student | Học phần đã ghi danh, nhóm của mình, nhiệm vụ mình được giao; tự tạo khảo sát và yêu cầu chuyên gia; xem điểm đã công bố |
| leader | Quyền contextual trong membership; Draft quản lý nhóm/bầu; Active lập kế hoạch/task, Work/Topic poll, duyệt việc, báo cáo và bảng đóng góp |
| lecturer | Role toàn cục + enrollment giảng viên đúng học phần; duyệt nhóm/đề tài, giao mốc theo nhóm, xem ý kiến dự án đã chia sẻ, phản hồi báo cáo, nhập/chốt/công bố điểm |
| expert | Role do admin cấp, hồ sơ/lĩnh vực và yêu cầu được gán; Questions/Written/Video, không tự có quyền chấm điểm học phần |
| admin | Tài khoản, học kỳ/học phần/ghi danh, lĩnh vực, rubric nhà trường, khiếu nại và xuất điểm công bố; không tự được đọc chat, anonymous raw hay góp ý riêng |

Một người có thể nhiều role. Quyền admin không thay thế enrollment, membership hay assigned expert. Evaluator/reviewer trong gallery hoặc baseline cũ không phải role SQL đang hỗ trợ.

## Các quy tắc đã đồng bộ

- Tài khoản bị khóa bị chặn; chỉ sau khi mật khẩu đúng mới hiển thị hướng dẫn liên hệ admin. Mật khẩu sai luôn báo chung.
- Tệp tối đa **50.000.000 byte (50 MB)**. Giữ whitelist PDF/PNG/JPEG, MIME/signature, private storage và quét Defender; chỉ Clean được đính kèm/tải.
- Học kỳ có năm học, khoảng thời gian và version. Không xóa học kỳ có học phần. Học phần mới bắt buộc thuộc học kỳ; thời gian chọn đề tài và hạn cuối nằm trong thời gian học phần. Tổng tỷ trọng quá trình/cuối kỳ bằng 1.
- Chỉ soft-delete học phần trước ngày bắt đầu, có lý do/audit và thông báo cho người đã ghi danh. Không xóa vật lý dữ liệu lịch sử.
- Ghi danh từng người hoặc dán/tải email CSV/TXT; không tạo ngầm tài khoản. Trả riêng email chưa đăng ký và sai role. Có yêu cầu xin ghi danh và admin duyệt.
- Một membership hiệu lực/học phần; lời mời 3 ngày, nhận lời/capacity atomic. Draft được chat và bầu trưởng nhóm; một phiếu/người, tự bầu được, hòa bầu lại. Trưởng nhóm tạm thời vẫn quản lý trước khi bầu.
- Giảng viên duyệt nhóm đủ 3–5 đã bầu trước khi nhóm làm việc/chọn đề tài. Thông tin nhóm và kick chỉ khi Draft. Active không kick/rời; sau kết thúc được rời và vẫn đọc hồ sơ cuối kỳ.
- Lưu approved_at và cohort course_end_member để phân biệt nhóm được duyệt, người đã rời trước duyệt và thành viên lúc kết thúc. Hết học phần chặn chat/giao việc/bình chọn mới; học vụ chỉ đọc với sinh viên. Giảng viên đúng enrollment có thể hoàn tất phản hồi/chấm/công bố sau thời điểm cuối kỳ nếu admin chưa khóa học phần.
- Topic poll sole winner tạo Pending; giảng viên Approved/RevisionRequested/Rejected, trả lại có lý do. Approved khóa nội dung và kiểm max_groups bằng transaction; không xóa đề tài đã dùng.
- Giảng viên giao milestone Progress/Final cho tất cả hoặc tập nhóm được chọn. Leader chia task có thời gian, expectedOutput, workload và assignees. Có timeline nhóm/cá nhân và cảnh báo sắp/quá hạn chống gửi trùng.
- Work poll có optionPlans: khi khóa với sole winner, hệ thống atomically tạo decision/task cho người đã chỉ định. Bình chọn thảo luận chưa có kế hoạch vẫn hỗ trợ bước leader xác nhận giao việc. Hòa không tự giao việc. Leader/Topic polls không tạo task.
- Nhiệm vụ nhiều assignee chỉ PendingReview khi mọi người nộp. Leader complete/reject; lưu số lần yêu cầu sửa, submittedAt/resultNote/late và task_revisions trước/sau chỉnh công việc.
- Báo cáo đã nộp giữ nguyên. Chỉ tạo phiên bản tiếp khi giảng viên yêu cầu sửa. File có ACL đúng group; nộp trễ theo allowLate, có cờ late.
- Ý kiến đã thu thập gồm khảo sát gắn nhóm và phản hồi chuyên gia đã công bố gắn nhóm. Yêu cầu/khảo sát cá nhân chưa gắn nhóm không tự được chia sẻ. Anonymous luôn chỉ aggregate kể cả giảng viên/admin; raw của khảo sát có định danh chỉ theo ACL.
- Admin ban hành rubric; tổng weight bằng 1, mỗi max dương. Mỗi bản điểm giữ rubric và các giá trị tiêu chí đã dùng.
- Điểm tiêu chí chuẩn hóa về thang 10, tổng theo trọng số rubric cho quá trình/cuối kỳ; điểm nhóm theo tỷ trọng học phần do admin cấu hình. Dùng BigInt fixed-point, chuẩn raw 9 chữ số, midpoint AwayFromZero; UI 2 chữ số. Ví dụ kiểm thử 40/35/25, max 10, 8/7/9 → 7,90. Đây là ví dụ kiểm thử, không phải tỷ trọng mặc định của trường.
- Điểm cá nhân 0–10 do giảng viên nhập; không tự nhân tỷ lệ đóng góp. Bản cũ đã công bố còn được đọc tới khi phiên bản mới công bố; sinh viên chỉ thấy bản công bố mới nhất và điểm mình. peerGrades phải do admin bật mới xem điểm thành viên khác.
- Đóng góp tính từ khối lượng việc được chia, bỏ Draft/Cancelled. Task nhiều người chia đều workload cho assignees; phần hoàn thành được ghi riêng. Tính toàn học phần hoặc từng milestone. Chọn cách chia đều là diễn giải kỹ thuật có thể cấu hình lại nếu người dùng yêu cầu cách chia khác.
- Mỗi bảng đóng góp có snapshot và version, Proposed/Agreed/Submitted/NotAgreed; xác nhận có danh tính thành viên. Thảo luận trong chat, xác nhận bằng thao tác rõ ràng trên bảng. Thay đổi công việc sau lập bảng đòi phiên bản/xác nhận mới.
- Bảng điều chỉnh có lý do; chỉ đổi khối lượng, giữ công việc, kết quả poll và lịch sử. Chỉ gửi bảng agreed; đến hạn tự gửi bản agreed hoặc tính bản NotAgreed. Không tự gửi điều chỉnh chưa xác nhận. Bản đã gửi không đổi tỷ lệ.
- Expert có hồ sơ/ảnh/lĩnh vực/lịch rảnh, accepting; inbox, accept/reject/need-info, draft/final response, activity. Chủ yêu cầu đánh giá hữu ích một lần 1–5 sau final; profile có completedCount/usefulnessAverage; không ảnh hưởng điểm học phần.
- Video có lịch xác nhận/chống trùng. Blank meetingUrl dùng phòng web; HTTPS Meet/Teams/Zoom là tùy chọn ngoài. Hai bên đồng ý ghi hình trước join. Server giới hạn phiên tối đa 15 phút và kiểm quyền/consent mỗi signaling; client dừng media khi hết giờ/kết thúc/mất kết nối. Nội dung phỏng vấn khóa sau buổi.
- Bản ghi composite có hai camera và một track âm thanh trộn, tải về máy. Người dùng đưa video lên Google Drive, cấp quyền cho giảng viên, dán link Drive/Docs vào báo cáo. Không tự upload Drive hoặc tự công khai quyền tệp.
- Thông báo in-app và email_outbox ghi cùng transaction. SMTP TLS có retry/lease, chỉ lưu mã lỗi. Test DB không tự chạy scheduler/mailer khi mở server preview; integration gọi job có kiểm soát.

## Màn hình thật

| Đường dẫn | Nội dung |
|---|---|
| /lam-viec | Dashboard theo scope, survey/task, học vụ; expert có KPI yêu cầu/mức hữu ích; admin có KPI quản trị |
| /lam-viec/hoc-vu | Học phần của tôi, xin ghi danh, khiếu nại |
| /lam-viec/hoc-vu/hoc-phan/:id | Danh sách sinh viên kể cả chưa có nhóm, nhóm, đề tài và giao milestone |
| /lam-viec/hoc-vu/nhom/:id | Kế hoạch/lịch trình, đề tài, báo cáo/phiên bản, ý kiến, đóng góp/điều chỉnh và điểm |
| /lam-viec/quan-tri-hoc-vu | Học kỳ, học phần, ghi danh hàng loạt/phê duyệt, rubric, khiếu nại, SMTP status và CSV điểm |
| /lam-viec/tai-khoan | Tài khoản đang đăng nhập và tên hiển thị; không account chooser |
| /lam-viec/tin-nhan/:id | Chat nhóm, lịch sử/tìm kiếm, unread và liên kết task/poll |
| /lam-viec/nhom/:id/binh-chon | Bầu trưởng nhóm, chọn đề tài hoặc biểu quyết công việc có phương án giao việc |
| /lam-viec/yeu-cau/:id | Xử lý yêu cầu chuyên gia, lịch, draft/final, video, bản ghi và đánh giá hữu ích |

API JSON dùng /api/v1. Các nhóm API mới: /academic/admin/semesters, /academic/admin/courses, /academic/admin/enrollment-requests, /academic/admin/rubrics, /academic/admin/appeals, /academic/admin/grades.csv; /academic/courses/:id/* và /academic/groups/:id/*; /evaluation-requests/:id/rating và /evaluation-requests/:id/video/*. Session cookie HttpOnly + CSRF và ACL áp dụng trên server; không coi menu ẩn là bảo mật.

## Truy vết từng mục Word

P063 nhắc lại quyền kế thừa sinh viên của trưởng nhóm, không phải một role SQL mới. “Có API/UI” là trạng thái code; chứng cứ kiểm thử và điều kiện dịch vụ xem phần sau.

| Mã nguồn | Nội dung | Trạng thái | Vị trí chính |
|---|---|---|---|
| [P003](31_user_functional_requirements_source.md#p003) | Đăng ký tài khoản sinh viên | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/auth/routes.js) |
| [P004](31_user_functional_requirements_source.md#p004) | Quy tắc mật khẩu  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/auth/routes.js) |
| [P005](31_user_functional_requirements_source.md#p005) | Đăng nhập  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/auth/routes.js) |
| [P006](31_user_functional_requirements_source.md#p006) | Đăng xuất | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/auth/routes.js) |
| [P007](31_user_functional_requirements_source.md#p007) | Tài khoản bị khóa  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/auth/routes.js) |
| [P008](31_user_functional_requirements_source.md#p008) | Hồ sơ cá nhân  | Đúng xác nhận: chỉ tài khoản đang đăng nhập; không lưu account/password chooser | [Source](../backend/src/auth/routes.js) |
| [P009](31_user_functional_requirements_source.md#p009) | Thông báo trong hệ thống (có nút thông báo ) | Có inbox/SMTP outbox; Gmail thật chờ cấu hình cục bộ | [Source](../backend/src/notifications/mail.js) |
| [P010](31_user_functional_requirements_source.md#p010) | Tệp đính kèm  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/files/service.js) |
| [P011](31_user_functional_requirements_source.md#p011) | Trang dashboard  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/dashboard.js) |
| [P013](31_user_functional_requirements_source.md#p013) | Học kỳ | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/admin.js) |
| [P014](31_user_functional_requirements_source.md#p014) | Thêm, sửa, xóa , khóa học phần | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/admin.js) |
| [P015](31_user_functional_requirements_source.md#p015) | Xem học phần và tài khoản thuộc nó .  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/groups/routes.js) |
| [P016](31_user_functional_requirements_source.md#p016) | Ghi danh từng tài khoản Hệ thống phải cho phép quản trị viên tìm một tài khoản the… | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/groups/routes.js) |
| [P017](31_user_functional_requirements_source.md#p017) | Ghi danh cả danh sách  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/admin.js) |
| [P018](31_user_functional_requirements_source.md#p018) | Tự xin vào học phần  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/admin.js) |
| [P019](31_user_functional_requirements_source.md#p019) | Tìm tài khoản | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/platform/router.js) |
| [P020](31_user_functional_requirements_source.md#p020) | Cấp vai trò chuyên gia riêng  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/platform/router.js) |
| [P021](31_user_functional_requirements_source.md#p021) | Cấp và thu hồi vai trò khác  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/platform/router.js) |
| [P022](31_user_functional_requirements_source.md#p022) | Khóa và mở tài khoản  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/platform/router.js) |
| [P023](31_user_functional_requirements_source.md#p023) | Danh mục lĩnh vực chuyên môn  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/experts/profiles.js) |
| [P024](31_user_functional_requirements_source.md#p024) | Bảng tiêu chí của nhà trường | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/admin.js) |
| [P025](31_user_functional_requirements_source.md#p025) | Giới hạn quyền của quản trị viên  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/groups/access.js) |
| [P026](31_user_functional_requirements_source.md#p026) | Xuất điểm và khiếu nại | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/admin.js) |
| [P028](31_user_functional_requirements_source.md#p028) | Xem thông tin học phần | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/routes.js) |
| [P029](31_user_functional_requirements_source.md#p029) | Giao đề tài | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/topics.js) |
| [P030](31_user_functional_requirements_source.md#p030) | Xem nhóm chờ duyệt thành lập  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/groups/routes.js) |
| [P031](31_user_functional_requirements_source.md#p031) | Duyệt nhóm chính thức  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/groups/routes.js) |
| [P032](31_user_functional_requirements_source.md#p032) | Giao nhiệm vụ cho nhóm  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/reports.js) |
| [P033](31_user_functional_requirements_source.md#p033) | Duyệt đề tài | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/topics.js) |
| [P034](31_user_functional_requirements_source.md#p034) | Theo dõi kế hoạch và nhiệm vụ | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/notifications/deadlines.js) |
| [P035](31_user_functional_requirements_source.md#p035) | Xem ý kiến đã thu thập | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/routes.js) |
| [P036](31_user_functional_requirements_source.md#p036) | Phản hồi báo cáo | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/reports.js) |
| [P037](31_user_functional_requirements_source.md#p037) | Chấm điểm nhóm tổng | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/grades.js) |
| [P038](31_user_functional_requirements_source.md#p038) | Xem bảng đóng góp đã thống nhất | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/grades.js) |
| [P039](31_user_functional_requirements_source.md#p039) | Chia điểm từng thành viên | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/grades.js) |
| [P040](31_user_functional_requirements_source.md#p040) | Tổng hợp kết quả  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/dashboard.js) |
| [P041](31_user_functional_requirements_source.md#p041) | Giới hạn của giảng viên  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/groups/access.js) |
| [P042](31_user_functional_requirements_source.md#p042) | Tự khóa nhóm sau cuối kỳ  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/service.js) |
| [P045](31_user_functional_requirements_source.md#p045) | Xem đề tài và chọn  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/topics.js) |
| [P046](31_user_functional_requirements_source.md#p046) | Nhận lời mời vào nhóm  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/groups/routes.js) |
| [P047](31_user_functional_requirements_source.md#p047) | Khi nhóm còn chờ duyệt | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/collaboration/service.js) |
| [P048](31_user_functional_requirements_source.md#p048) | Bầu trưởng nhóm | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/collaboration/polls.js) |
| [P049](31_user_functional_requirements_source.md#p049) | Rời nhóm  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/groups/routes.js) |
| [P050](31_user_functional_requirements_source.md#p050) | Nhóm chat | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/collaboration/chat.js) |
| [P051](31_user_functional_requirements_source.md#p051) | Tìm lịch sử trò chuyện  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/collaboration/chat.js) |
| [P052](31_user_functional_requirements_source.md#p052) | Tin chưa đọc | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/collaboration/chat.js) |
| [P053](31_user_functional_requirements_source.md#p053) | Tham gia bình chọn | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/collaboration/polls.js) |
| [P054](31_user_functional_requirements_source.md#p054) | Xem kế hoạch- công việc được giao  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/routes.js) |
| [P055](31_user_functional_requirements_source.md#p055) | Nộp việc | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/collaboration/tasks.js) |
| [P056](31_user_functional_requirements_source.md#p056) | Tạo khảo sát | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/surveys/routes.js) |
| [P057](31_user_functional_requirements_source.md#p057) | Xin góp ý chuyên môn | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/experts/service.js) |
| [P058](31_user_functional_requirements_source.md#p058) | Mức hữu ích | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/experts/video.js) |
| [P059](31_user_functional_requirements_source.md#p059) | Xem và trao đổi bảng đóng góp | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/grades.js) |
| [P060](31_user_functional_requirements_source.md#p060) | Xem báo cáo của nhóm | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/reports.js) |
| [P061](31_user_functional_requirements_source.md#p061) | Xem kết quả học phần | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/grades.js) |
| [P063](31_user_functional_requirements_source.md#p063) | Trưởng nhóm làm được mọi việc của thành viên thường. | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/groups/access.js) |
| [P064](31_user_functional_requirements_source.md#p064) | Lập nhóm | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/groups/routes.js) |
| [P065](31_user_functional_requirements_source.md#p065) | Thêm thành viên | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/groups/routes.js) |
| [P066](31_user_functional_requirements_source.md#p066) | Xem và sửa thông tin nhóm  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/groups/routes.js) |
| [P067](31_user_functional_requirements_source.md#p067) | Khi rời nhóm  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/groups/routes.js) |
| [P068](31_user_functional_requirements_source.md#p068) | Đưa thành viên ra khỏi nhóm | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/groups/routes.js) |
| [P069](31_user_functional_requirements_source.md#p069) | Lập kế hoạch | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/collaboration/tasks.js) |
| [P070](31_user_functional_requirements_source.md#p070) | Đề xuất đề tài mới | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/topics.js) |
| [P071](31_user_functional_requirements_source.md#p071) | Bình chọn | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/collaboration/polls.js) |
| [P072](31_user_functional_requirements_source.md#p072) | Xem tiến độ và duyệt việc | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/collaboration/tasks.js) |
| [P073](31_user_functional_requirements_source.md#p073) | Bảng đóng góp | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/adjustments.js) |
| [P074](31_user_functional_requirements_source.md#p074) | Nộp báo cáo  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/academics/reports.js) |
| [P076](31_user_functional_requirements_source.md#p076) | Hồ sơ cá nhân  | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/experts/profiles.js) |
| [P077](31_user_functional_requirements_source.md#p077) | Danh sách yêu cầu | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/experts/requests.js) |
| [P078](31_user_functional_requirements_source.md#p078) | Thông báo | Có inbox/SMTP outbox; Gmail thật chờ cấu hình cục bộ | [Source](../backend/src/notifications/mail.js) |
| [P079](31_user_functional_requirements_source.md#p079) | Tiếp nhận | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/experts/requests.js) |
| [P080](31_user_functional_requirements_source.md#p080) | Trả lời câu hỏi | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/experts/requests.js) |
| [P081](31_user_functional_requirements_source.md#p081) | Góp ý bằng bài viết | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/experts/requests.js) |
| [P082](31_user_functional_requirements_source.md#p082) | Phỏng vấn video | WebRTC/ghi hình/tải đạt QA local; Drive do người dùng upload/chia sẻ; TURN cấu hình theo môi trường | [Source](../backend/src/experts/video.js) |
| [P083](31_user_functional_requirements_source.md#p083) | Lịch sử xử lý | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/experts/requests.js) |
| [P084](31_user_functional_requirements_source.md#p084) | Thống kê hoạt động | Có API/UI; đối chiếu kiểm thử theo phân hệ | [Source](../backend/src/experts/video.js) |

## Database và nâng cấp

Migrations 001–004 giữ nguyên checksum. Các migration 005–011 bổ sung học vụ, video consent, kế hoạch task trong poll, cảnh báo deadline, lịch sử điều chỉnh, cohort và ngày duyệt nhóm. Đã áp dụng cho ProjectDesign2027_Dev và ProjectDesign2027_Test; không đụng database khác.

Học phần legacy chưa có semester/date cần admin cập nhật; API chấm điểm từ chối học phần chưa cấu hình. Các giá trị mặc định legacy không được coi là chính sách UEF. Không seed Dev hoặc tạo admin/password mặc định.

Chạy từ Git root:

~~~powershell
npm.cmd run db:setup
npm.cmd run admin:create
npm.cmd run dev:backend
npm.cmd run dev:frontend
~~~

admin:create là lệnh tương tác do người vận hành chạy khi cần admin đầu tiên. Không commit .env, storage, output, dist, node_modules hoặc .vscode cá nhân. Migration chỉ đi tiếp; rollback code cần tương thích schema trước khi thực hiện, không drop dữ liệu để “reset”.

## Cấu hình dịch vụ

Trong backend/.env cục bộ:

~~~dotenv
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=
SMTP_PASS=
SMTP_FROM=
APP_PUBLIC_URL=http://127.0.0.1:5173
WEBRTC_ICE_SERVERS=[]
~~~

SMTP_PASS là app password do chủ tài khoản cấu hình trên máy, không gửi vào chat hoặc Git. Sau thay đổi .env khởi động lại backend. Không có SMTP credentials thì inbox vẫn hoạt động, email chờ ở outbox; không đánh dấu Sent giả. Admin xem aggregate trạng thái gửi ở tab Gửi thư.

Kiểm tra lần triển khai: chưa có SMTP_USER/SMTP_PASS, nên **chưa xác minh Gmail thật**. Đã kiểm thử render nội dung, recipient/link, cập nhật Sent và retry/error code bằng transport thử trên Test DB.

Camera/micro cần localhost hoặc HTTPS. WEBRTC_ICE_SERVERS nhận JSON cấu hình STUN/TURN của môi trường; không nhúng secrets SMTP trong frontend. QA video dùng Chrome với media giả lập trên cùng máy; kết nối NAT/TURN ngoài Internet và quyền xem Drive của giảng viên cần kiểm chứng ở môi trường triển khai. Link Drive chỉ được kiểm tra định dạng HTTPS/host, không có quyền đại diện giảng viên để chứng thực ACL Google Drive.

## Kiểm chứng local

Kết quả đợt nâng cấp theo Word ngày 19/11/2026 (trước bổ sung lịch cá nhân):

- Build React/Node/MCP và typecheck đạt; foundation **8/8**; MCP smoke **11 tool, 2 prompt, 65 resource**; review **59 file, 0 lỗi, 0 cảnh báo**.
- SQL/HTTP/Socket integration: **49/49 đạt**, chạy riêng ProjectDesign2027_Test; gồm enrollment/scope, topic quota đồng thời, report versions, contribution adjustment/history, fixed-point score/publication/privacy, task auto-assignment, expert final feedback/rating, video consent/signaling/freeze, mail render/retry và đóng nhóm cuối kỳ/rời nhóm.
- Browser admin: đăng nhập thật trên Test DB, tạo học kỳ qua form và mở các phần quản trị. Mobile 390×844: scrollWidth=390, không tràn ngang; nộp báo cáo qua dialog thành công, thấy phiên bản 1 và nội dung đã lưu.
- Browser media: hai tài khoản với hai Chrome contexts; cả hai camera 640×480, readyState 4, audio/video tracks live. Tệp tải về **2.508.611 byte**, VP8/Opus WebM, **960×360**, một audio track; giải mã/seek và kiểm pixel cả hai nửa ảnh đạt. Audio giải mã: 101,04 giây, 48 kHz, stereo, RMS ≈ 0,122 (có tín hiệu). Lỗi gắn stream cục bộ đã được sửa bằng callback ref.
- Artifact chỉ ở output/playwright/ và .playwright-cli/ đã ignore. Không có ảnh/video/tài khoản QA trong commit.
- Không tuyên bố đã deploy production, đã gửi Gmail thật hoặc đã kiểm quyền Drive ngoài hệ thống khi chưa có bằng chứng.


## Bổ sung Việc của tôi — 20/11/2026

[SOURCE] Yêu cầu trực tiếp của chủ dự án: lịch giống thời khóa biểu ở trên, danh sách đầy đủ ở dưới, mặc định tuần hiện tại và ưu tiên hạn chót sắp tới.

[IMPLEMENTED] Trang /lam-viec/nhiem-vu có lịch **Thứ Hai–Chủ Nhật**, trục **00:00–24:00**, chế độ Tuần/Ngày, ngày chọn, thời gian trước/sau và nút về hiện tại. Mỗi thẻ nằm đúng ngày/giờ hạn chót, hiển thị tên, nhóm và trạng thái, mở được chi tiết. Thẻ trùng hoặc gần giờ tách làn; lịch cuộn trong khung và giữ tiêu đề/cột giờ. Ngày/tuần được tính bằng lịch địa phương của trình duyệt rồi gửi khoảng UTC [start, end) cho server.

Danh sách và lịch có bộ lọc độc lập. Danh sách có **tất cả / hoàn thành / chưa hoàn thành / sắp đến hạn hôm nay**, phân trang sau khi lọc và sắp xếp trên server:

- Hạn chót từ hiện tại trở đi: tăng dần, gần nhất trước.
- Hạn chót đã qua: sau toàn bộ việc sắp tới, giảm dần, gần đây trước.
- Hoàn thành là Completed; chưa hoàn thành loại Completed và Cancelled. Việc đã hủy vẫn có trong Tất cả.
- Sắp đến hạn hôm nay: chưa hoàn thành/chưa hủy, hạn từ thời gian server hiện tại đến trước nửa đêm tiếp theo trong múi giờ IANA của trình duyệt; loại cả việc đã quá hạn trong ngày. Mặc định API là Asia/Ho_Chi_Minh. Danh sách làm mới mỗi phút/khi trở lại cửa sổ; lịch có nút làm mới riêng.

| API | Hợp đồng |
|---|---|
| GET /api/v1/my-tasks/calendar?start=ISO&end=ISO | Trả đủ nhiệm vụ được giao trong [start,end), không cắt theo phân trang; khoảng hợp lệ lớn hơn 0, tối đa 8 ngày để chứa tuần qua DST |
| GET /api/v1/my-tasks?filter=all&timeZone=Asia%2FHo_Chi_Minh&page=1&pageSize=20 | filter: all/completed/incomplete/due-today; giữ status chính xác cho client cũ; response có asOf và summary tổng không phụ thuộc bộ lọc |

Cả hai API giữ scope sinh viên được giao việc, membership và enrollment đang hiệu lực; không lộ Draft, việc của người khác hoặc việc nhóm ngoài phạm vi. Không thêm migration, seed Dev hoặc thay đổi dữ liệu nghiệp vụ để hiển thị lịch.

Kiểm thử bổ sung: 5 ca frontend về tuần/tháng/năm, local midnight, DST, trùng giờ, 00:00/23:59; 3 ca backend về query và nửa đêm IANA. Integration SQL kiểm lịch hơn 20 việc, loại Draft/assignee khác, trạng thái/quá hạn, biên exclusive end, thứ tự toàn bộ trước phân trang và enrollment bị thu hồi. Suite integration dùng --test-concurrency=1 vì các file cùng thao tác một database Test và chạy job toàn cục; fixture từng ca vẫn cô lập bằng id riêng.

Kiểm chứng bổ sung ngày 20/11/2026: build React/Node/MCP và check đạt; frontend 5/5, backend 11/11; MCP 11 tool, 2 prompt, 68 resource, review 62 file không lỗi/cảnh báo. Chrome Test DB: đổi tuần/ngày, chọn ngày, bốn filter, 33 việc qua hai trang, giữ lịch khi lọc, mở chi tiết, 23:59 sai số vị trí dưới 1 px, trạng thái trống/lỗi/thử lại. Mobile 390×844: scrollWidth=390 ở cả ngày và tuần; cuộn nội bộ hoạt động, không có thẻ chồng nhau. Dữ liệu và ảnh QA chỉ ở Test/output đã ignore.


## Dữ liệu mẫu để xem đầy đủ chức năng — 20/11/2026

[SOURCE] Chủ dự án yêu cầu bổ sung dữ liệu tĩnh để xem các chức năng. Việc nạp mẫu vào Dev được thực hiện bằng CLI rõ ràng theo yêu cầu này; server không tự seed khi khởi động.

Bộ mẫu dùng API và SQL hiện tại của /lam-viec. Các tài khoản được nhận diện qua hộp thư dự trữ pd-demo.invalid và có nhãn **Dữ liệu mẫu** trên giao diện. Tài khoản mẫu vẫn tuân thủ role, enrollment, membership, ownership và trạng thái; trưởng nhóm là quyền trong nhóm.

| Tài khoản chính | Vai trò / nội dung xem thử |
|---|---|
| sinhvien@pd-demo.invalid | Sinh viên: lịch nhiệm vụ, khảo sát/thống kê, yêu cầu chuyên gia, chat, báo cáo và điểm cá nhân đã công bố |
| truongnhom@pd-demo.invalid | Trưởng nhóm: phân công/duyệt việc, bình chọn, kế hoạch, báo cáo và bảng đóng góp |
| giangvien@pd-demo.invalid | Giảng viên + expert: duyệt nhóm/đề tài, giao mốc, phản hồi báo cáo, xem góp ý đã công bố, nhập/công bố điểm và hồ sơ chuyên gia |
| chuyengia@pd-demo.invalid | Chuyên gia: inbox nhiều trạng thái, câu hỏi/bài viết, lịch phỏng vấn, phản hồi nháp/cuối và đánh giá hữu ích |
| quantri@pd-demo.invalid | Quản trị: tài khoản, học kỳ/học phần, ghi danh, lĩnh vực, rubric, khiếu nại và xuất điểm |

Có thêm tài khoản thành viên, người chờ ghi danh, chuyên gia kinh doanh và tài khoản khóa để xem các tình huống tương ứng. CLI sinh mật khẩu local; không có mật khẩu demo cố định trong source.

Từ Git root:

~~~powershell
# Tạo đúng bộ mẫu trong Dev khi chủ dự án yêu cầu.
npm.cmd run demo:seed -- --database ProjectDesign2027_Dev --allow-dev --with-files --credentials-file storage/demo-accounts.json
~~~

Đường dẫn credentials-file được tính từ backend/ do npm gọi CLI tại đó. Danh sách đăng nhập/mật khẩu cục bộ nằm trong backend/storage/demo-accounts.json đã Git ignore. Không đưa tệp này vào commit. Có thể bỏ credentials-file để chỉ xem mật khẩu trên terminal lúc tạo mới; DEMO_PASSWORD cho phép đặt mật khẩu local qua môi trường. Chạy lại giữ nguyên mật khẩu, tiến độ và các bản ghi đã tạo; không refresh ngày hoặc khôi phục các thay đổi người xem thử đã thực hiện.

Phạm vi mẫu đã nạp: **14 tài khoản, 3 học kỳ, 4 học phần, 5 nhóm, 36 nhiệm vụ, 8 bình chọn, 6 khảo sát/113 phản hồi, 3 hồ sơ chuyên gia/5 lĩnh vực, 16 yêu cầu góp ý, 3 lịch hẹn, 4 bản báo cáo, 4 bảng đóng góp và 2 bản điểm**. Nhóm có Draft/Active/Archived, các nhiệm vụ có đầy đủ trạng thái, hạn hôm nay/trùng giờ/00:00/23:59/quá hạn/tuần tới. Chat có 55 tin văn bản và một tin đính kèm để tìm kiếm/lật lịch sử. Có đề tài/nhóm chờ duyệt, đơn ghi danh và yêu cầu hỗ trợ đang chờ.

- Anonymous chỉ có thống kê tổng hợp; câu trả lời không chứa respondent_id. Khảo sát mẫu đủ số lượng cho các biểu đồ vượt ngưỡng bảo vệ nhóm nhỏ.
- Điểm công bố nằm ở học phần lịch sử, điểm nháp ở học phần hiện tại. Sinh viên chỉ xem điểm cá nhân của mình; giảng viên đúng học phần mới thấy bản nháp.
- Thông báo mẫu hiển thị trong ứng dụng. Không xếp email gửi tới hộp thư mẫu dự trữ; outbox của người dùng khác giữ luồng hiện tại.
- Bốn PDF mẫu được tạo và đi qua upload/Defender bình thường, chỉ gắn/tải khi Clean. PDF có chữ DỮ LIỆU MẪU (bản không dấu trong nội dung PDF). Nếu môi trường khác thiếu scanner, CLI ghi trạng thái tệp chưa sẵn sàng, không tự gán Clean.
- Lịch sử video chỉ chứa nội dung minh họa; không kèm bản ghi video, link Drive hoặc bằng chứng cuộc gọi thực tế. Lịch hẹn tương lai vẫn tuân thủ thời gian/consent khi tham gia.
- CLI chỉ nhận đúng ProjectDesign2027_Dev/Test, cần --allow-dev cho Dev, từ chối production và database khác. Một transaction + khóa theo namespace bảo đảm nạp một lần; không sửa tài khoản hay dữ liệu cũ ngoài bộ mẫu.

Kiểm chứng bộ mẫu trên Dev: 54 màn hình/trạng thái của năm vai trò mở thành công; lịch sinh viên có 21 thẻ/28 việc phù hợp, mobile 390 px không tràn ngang; biểu mẫu công khai và thống kê 40 phản hồi hoạt động, tải được bốn PDF có chữ ký định dạng hợp lệ, xuất CSV điểm thành công. SQL Test có thêm 3 ca về dữ liệu theo scope, privacy và rerun; suite tích hợp 53/53 đạt. Build/check cuối: frontend 5/5, backend 19/19 và SQL integration 53/53; MCP smoke 11 tool/2 prompt/68 resource, review 62 file không lỗi/cảnh báo. Danh sách yêu cầu chuyên gia mặc định mở inbox gửi đến cho tài khoản expert không có role student; các trạng thái mới có nhãn tiếng Việt.

## Tài liệu liên quan

[Source Word](31_user_functional_requirements_source.md), [yêu cầu](01_requirements.md), [kiến trúc](04_system_architecture.md), [dữ liệu](06_dataset_and_data_pipeline.md), [API](13_api_and_interface_contracts.md), [bảo mật](14_security_privacy_and_responsible_ai.md), [kiểm thử](11_testing_strategy.md), [ADR](16_architecture_decision_records.md), [vận hành bản trước](28_enhancement_implementation_and_operations.md).

## Sắp xếp giao diện và hồ sơ cá nhân — 20/11/2026

[SOURCE] Chủ dự án yêu cầu thu gọn giờ trống trong lịch, chia giao diện thành từng khung dễ nhìn, menu ẩn/hiện, hồ sơ đầy đủ và nhóm chat theo bố cục Zalo phù hợp Project Design.

[IMPLEMENTED] Workspace /lam-viec dùng khung chung cho bốn role, menu chia nhóm theo phạm vi; desktop có nút thu gọn/mở rộng, mobile mở drawer. Chỉ tùy chọn thu gọn được lưu localStorage, không lưu tài khoản hoặc mật khẩu. Tìm chức năng, tìm/lọc khảo sát, chuyên gia, yêu cầu và quyền tài khoản mở bằng nút; nhóm bộ lọc nhiệm vụ theo yêu cầu trước vẫn hiển thị. Tổng quan hiện dữ liệu/hành động phù hợp role, các vùng nội dung dùng Card có tiêu đề và khoảng cách thống nhất.

Lịch nhiệm vụ mặc định thu gọn các giờ không có việc trong khoảng ngày/tuần đang xem. Khoảng ẩn có dấu phân cách, nút **Hiện đủ 24 giờ** khôi phục toàn bộ trục. Giữ nguyên ngày và phút hạn chót, tất cả nhiệm vụ, làn chống chồng và lối mở chi tiết. Vùng bù chiều cao bảo đảm thẻ cuối giờ không đè khoảng thu gọn.

Tin nhắn nhóm có danh sách hội thoại bên trái, header nhóm, tin nhắn theo ngày/người gửi và khung soạn cố định phía dưới. Nút tìm kiếm mở bảng từ khóa và công cụ nâng cao; nút thông tin mở thành viên cùng liên kết nhiệm vụ/bình chọn/tài liệu. Mobile hiển thị danh sách hoặc hội thoại, có nút quay lại. Giữ HTTP catch-up, lật lịch sử, Socket.IO, trạng thái kết nối thật và ACL nhóm; không giả lập trạng thái đã đọc. Chức năng phân công/bình chọn vẫn thực hiện trong nhóm Project Design theo quyền trưởng nhóm.

Hồ sơ tài khoản được tách thành ảnh/tóm tắt, thông tin cá nhân, học tập/công tác và liên hệ/giới thiệu. Có họ tên, điện thoại, ngày sinh, giới tính, mã sinh viên/nhân sự, khoa/phòng ban, ngành/chuyên môn, lớp, niên khóa, đơn vị, chức danh, địa chỉ liên hệ và giới thiệu. Chỉ họ tên bắt buộc; email và vai trò chỉ đọc. Các trường khác tùy chọn; không thu thập CCCD, mật khẩu hoặc tài khoản đã lưu để làm đầy giao diện. Bộ mẫu có dữ liệu hồ sơ giả ghi rõ nhãn, CLI chạy lại chỉ thêm hồ sơ còn thiếu.

| API / schema | Hợp đồng hiện hành |
|---|---|
| Migration 012_personal_profiles.sql | Thêm dbo.user_profiles quan hệ 1–1 với users, version, updated_at và avatar_id; migration 001–011 giữ nguyên |
| GET /api/v1/auth/profile | Hồ sơ của chính phiên đăng nhập, cache-control no-store |
| PATCH /api/v1/auth/profile | CSRF, trường hợp lệ và version; 409 khi phiên bản cũ. Cập nhật hồ sơ + tên + audit trong transaction. Tương thích request cũ chỉ có name; không nhận userId/role/email để tự cấp quyền |
| POST /api/v1/attachments rồi PATCH avatarId | Ảnh PNG/JPEG tối đa 5 MB, chủ sở hữu đúng và scan Clean. Bind user-avatar; không URL công khai |
| GET /api/v1/attachments/:id/download | Chủ sở hữu hoặc thành viên nhóm hợp lệ đọc ảnh đại diện hiện tại. Hai người phải có membership/enrollment còn hiệu lực; admin không tự có quyền ảnh của mọi người. Gỡ/thay ảnh thu hồi truy cập qua nhóm vào ảnh cũ |

Thông tin liên hệ/ngày sinh/địa chỉ không thêm vào DTO thành viên/tin nhắn. Audit chỉ ghi tên trường thay đổi, không ghi nội dung hồ sơ. Trình duyệt nhận avatarId của người gửi/thành viên trong scope hiện tại; ảnh thiếu/bị thu hồi tải thất bại thì trở về chữ viết tắt.

Kiểm chứng bản bố cục này: build/check đạt; frontend 8/8, backend 19/19, SQL integration 56/56; MCP smoke 11 tool/2 prompt/70 resource, review 64 file không lỗi/cảnh báo. Rà 70 màn hình/trạng thái của năm tài khoản đại diện không có page error/API error. Lịch Dev giữ đủ 21 thẻ, chiều cao trục từ 2.244 px xuống 897 px khi thu gọn. Test DB: lưu/tải lại hồ sơ và ảnh qua scanner thành công; hai tài khoản gửi/nhận trực tiếp, tìm từ khóa và mở ngữ cảnh; lật lịch sử 30 lên 52 tin giữ vị trí đọc (chênh dưới 1 px). Chat mobile 390×844 không tràn ngang, vùng đọc khoảng 474 px và khung soạn nằm trong màn hình. Artifact/tài khoản kiểm thử ở output/storage đã ignore; không tác động dữ liệu nghiệp vụ thật.

## Hoàn thiện giao diện — 21/11/2026

[IMPLEMENTED] Bộ lọc thu gọn, biểu đồ theo dữ liệu/phân quyền, quản lý tài khoản theo ba nhóm; Nhân sự là admin hiện có. Hợp đồng API, quyền riêng tư, ngoại lệ và bằng chứng thực thi: [32 — Hoàn thiện giao diện và tham khảo Shopping](32_ui_refinement_from_shopping_reference.md).

## Danh mục học vụ — 21/11/2026

Đã tách danh sách, chi tiết và form học kỳ/học phần; bổ sung lọc cơ bản/nâng cao, paging, ngoại lệ thời gian/trùng/version/khóa/xóa. Hợp đồng và kiểm chứng hiện hành: [33 — Quản lý học kỳ/học phần](33_academic_catalog_management.md).

## Đồng bộ các vai trò — 21/11/2026

Bố cục học vụ, nhiệm vụ, chuyên gia, quản trị và thông báo đã đồng bộ cho bốn role; hợp đồng thông báo và kiểm chứng hiện hành tại [34 — Giao diện tất cả vai trò](34_all_role_interface_consistency.md).

## Rà soát theo nghiệp vụ — 21/11/2026

Giữ ReactJS/Node.js; giảm chức năng/bộ lọc không áp dụng, đồng bộ metadata quyền và kiểm tra tài khoản đơn/đa vai trò. [35 — Rà soát mức phù hợp](35_project_fit_review.md).
