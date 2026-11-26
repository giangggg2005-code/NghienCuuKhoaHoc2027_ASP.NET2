# Đối chiếu yêu cầu và quản lý nhóm — 26/11/2026

## Kết luận và giới hạn

Đã đối chiếu **76 mục chức năng trong Word** với code, ma trận triển khai và kiểm thử hiện hành; các mục tiêu đề/role không được tính thành chức năng. Đã rà thêm các yêu cầu chủ dự án bổ sung tới mô hình học phần–lớp–học kỳ. Các phân hệ chính đã có triển khai ReactJS/Node.js/SQL Server và đạt hồi quy cục bộ. **Chưa có cơ sở kết luận “đáp ứng 100% và sẵn sàng vận hành thực tế”**: Gmail thật, video/Drive thật và nghiệm thu vận hành còn thiếu bằng chứng.

151 integration test đạt là số ca kiểm thử, không phải phần trăm yêu cầu, độ bao phủ mọi nhánh hoặc cam kết không còn lỗi. “Có API/UI; hồi quy đạt” trong bảng chỉ xác nhận chức năng hiện diện và các ca kiểm thử liên quan đã chạy đạt; chưa thay thế nghiệm thu từng tác vụ với giảng viên/sinh viên.

Nguồn đối chiếu: [bản chép Word Pxxx](31_user_functional_requirements_source.md), [ma trận từng mục và quyết định đã xác nhận](30_role_workflows_implementation.md), [prompt đề tài ban đầu](Codex_Prompt_Tai_Lieu_Project_Design_UEF.md), [nhóm thống nhất](46_course_group_hierarchy.md), [học phần/lớp/học kỳ](51_subjects_course_classes_and_semesters.md). Quy tắc 3–5 và các ngưỡng cấu hình là yêu cầu/cấu hình dự án, không tự nhận là quy chế chính thức UEF.

## Cách xử lý yêu cầu thay đổi

- Cây hiện hành: học phần → lớp học phần (thuộc một học kỳ) → nhóm → hoạt động/nhiệm vụ. Cùng học phần không tự chia sẻ quyền giữa các lớp.
- Một người có nhiều membership theo nhóm; chỉ một suất sinh viên Project hiệu lực trong mỗi lớp. Project giữ 3–5 suất sinh viên; nhóm lớp/ban cán sự/cộng tác dùng cấu hình phù hợp.
- Trưởng nhóm là quyền trong nhóm, không phải role đăng nhập thứ năm. Bốn role toàn hệ thống vẫn là student/lecturer/expert/admin; nhân sự là nhóm admin đã xác nhận.
- Lập nhóm với trưởng tạm thời → gom người → giảng viên duyệt → giữ hoặc bầu trưởng chính thức. Nội dung bầu trước duyệt của P047/P048/P064 đã được yêu cầu mới thay thế; không coi việc không cho bầu Draft là lỗi.
- Admin ban hành rubric; giảng viên nhập/công bố điểm cá nhân. Giữ lựa chọn đăng nhập cục bộ, khảo sát ẩn danh chỉ tổng hợp và gửi video lên Drive thủ công. SSO và tự upload Drive không thuộc phần đã được yêu cầu nối ngay.

## Ma trận yêu cầu Word

Các tên ở cột cuối là file `<tên>.test.js` trong [thư mục integration](../backend/test/integration). Mỗi mã P được gán đúng một dòng trong bảng; nguồn có nội dung chi tiết từng mục, còn bảng này ghi kết quả rà hiện tại. Danh sách module giúp tìm code; đường dẫn đầy đủ của từng yêu cầu đã có trong [ma trận triển khai](30_role_workflows_implementation.md#truy-vết-từng-mục-word).

| Mã P | Nội dung cần có | Kết quả rà | Module chính | Kiểm thử liên quan |
|---|---|---|---|---|
| P003, P004, P005, P006, P007, P008 | Tài khoản chung: đăng ký, mật khẩu, đăng nhập/ra, khóa, hồ sơ hiện tại | Có API/UI; hồi quy đạt | auth/routes.js; workspace/Workspace.tsx | account-security, academics, flows, profile |
| P009, P078 | Thông báo trong web và Gmail | Web/outbox/SMTP thử nghiệm đạt; Gmail thật chưa nghiệm thu | notifications/mail.js; notifications/settings.js | notifications, gmail, academics |
| P010 | Tệp riêng, đúng loại, tối đa 50.000.000 byte, quét trước sử dụng | Có API/UI; hồi quy đạt | files/service.js | flows, submissions |
| P011, P040, P084 | Tổng quan và thống kê theo vai trò, nhóm/đề tài/thời gian; số liệu chuyên gia | Có API/UI; hồi quy đạt | academics/dashboard.js; platform/overview-reports.js | academics, insights |
| P013, P014, P015, P016, P017, P018 | Học kỳ/lớp, ghi danh đơn/hàng loạt/xin vào, ngày/khóa/xóa/version | Có API/UI; cập nhật học phần–lớp theo yêu cầu mới | academics/admin.js; academics/catalog-service.js; academics/subjects.js | catalog, subject-classes, academics |
| P019, P020, P021, P022 | Tìm tài khoản, cấp/thu hồi role, khóa/mở, giữ admin cuối | Có API/UI; hồi quy đạt | platform/accounts.js | flows, insights, account-security |
| P023, P024 | Danh mục chuyên môn và rubric do admin ban hành | Có API/UI; hồi quy đạt | experts/profiles.js; academics/grades.js | flows, academics |
| P025 | Admin kỹ thuật không tự được đọc chat, khảo sát ẩn danh, góp ý/điểm riêng | Có kiểm soát server; ca từ chối đạt | groups/access.js; surveys/service.js; academics/grades.js | chat, flows, academics, demo |
| P026 | Xuất CSV điểm công bố và xử lý khiếu nại | Có API/UI; hồi quy đạt | academics/grades.js; academics/routes.js | academics |
| P028, P029, P030, P031 | Giảng viên xem lớp/roster, đề tài, nhóm lập/chờ duyệt và duyệt đủ sĩ số | Có API/UI; lớp được phân công là phạm vi quyền | academics/topics.js; groups/workflow.js | academics, group-workflows, subject-classes |
| P032, P069 | Giảng viên giao mốc cho nhóm; trưởng nhóm chia kế hoạch/khối lượng | Có API/UI; hồi quy đạt | academics/reports.js; collaboration/tasks.js | academics, submissions |
| P033, P045, P070 | Chọn/đề xuất/duyệt đề tài, lý do, quota và trạng thái khóa | Có API/UI; hồi quy đạt | academics/topics.js | academics, project-fit |
| P034 | Theo dõi kế hoạch, hạn và cảnh báo sớm thấp hơn tiến độ kế hoạch | Có API/UI; thuật toán có giải thích, không suy từ ngày thiếu | collaboration/progress-alerts.js; notifications/deadlines.js | progress-alerts, project-fit |
| P035, P056 | Tạo/chia sẻ khảo sát bên ngoài và xem ý kiến/thống kê | Có API/UI; khảo sát ẩn danh chỉ tổng hợp | surveys/routes.js; surveys/service.js | flows, insights, demo |
| P036, P060, P074 | Nộp báo cáo, nhận xét/yêu cầu sửa, giữ phiên bản và quy tắc trễ | Có API/UI; hồi quy đạt | academics/reports.js | academics, submissions |
| P037, P038, P039, P059, P061, P073 | Rubric, đóng góp/xác nhận/điều chỉnh, điểm nhóm/cá nhân và công bố | Có API/UI; giảng viên nhập điểm cá nhân, không tự nhân tỷ lệ | academics/grades.js; academics/adjustments.js | academics, demo |
| P041 | Giảng viên không có membership không chat/bầu/chỉnh nhiệm vụ nhóm | Có kiểm soát server và Socket; ca từ chối đạt | groups/access.js; collaboration/realtime.js | group-workflows, web-routing, academics |
| P042 | Kết thúc lớp: lưu trữ nhóm, chỉ đọc, chốt đóng góp dự phòng | Có job và kiểm thử thời gian/khóa; lịch sử giữ lại | notifications/deadlines.js | academics, chat, progress-alerts |
| P046, P065 | Mời đúng sinh viên cùng lớp, hạn 3 ngày, sĩ số/ngăn trùng suất Project | Có API/UI; bổ sung lỗi lời mời trùng rõ ràng | groups/routes.js; groups/configuration.js | group-workflows, flows, academics |
| P047, P048, P053, P071 | Bầu trưởng nhóm/chọn đề tài/phân việc/việc khác; khóa, hòa, đổi phiếu | Có API/UI; thời điểm bầu thay bằng sau duyệt theo yêu cầu mới | collaboration/polls.js; academics/poll-tasks.js | group-workflows, chat, academics, flows |
| P049, P063, P064, P066, P067, P068 | Lập nhóm, trưởng tạm thời, sửa, bàn giao/rời, xóa thành viên khi hợp lệ | Có API/UI; P067 được khôi phục trong đợt rà này | groups/routes.js; groups/workflow.js; workspace/groups.tsx | group-workflows, flows |
| P050, P051, P052 | Chat/tệp, tìm lịch sử và ngữ cảnh, danh sách hội thoại/chưa đọc | Có API/UI + Socket; hồi quy quyền và thu hồi membership đạt | collaboration/chat.js; collaboration/realtime.js | chat, flows, group-workflows |
| P054, P055, P072 | Lịch/kế hoạch, nhiệm vụ nhiều người, kết quả/minh chứng, duyệt/trả sửa | Có API/UI; bản nộp riêng và lịch theo lớp | collaboration/tasks.js; collaboration/submissions.js | flows, academics, submissions, my-task-courses |
| P057, P058, P076, P077, P079, P080, P081, P083 | Chọn chuyên gia/lĩnh vực, hồ sơ/lịch, inbox, nhận/từ chối/hỏi thêm, trả lời/bài viết, lịch sử/đánh giá hữu ích | Có API/UI; bản nháp/final và quyền riêng được kiểm tra | experts/profiles.js; experts/requests.js; experts/service.js | flows, academics, insights |
| P082 | Phỏng vấn video 15 phút, đồng ý ghi hình, lịch, tệp ghi/Drive | Có giao diện/signaling/consent; thiết bị, mạng Internet và quyền Drive thật chưa nghiệm thu | experts/video.js; workspace/video.tsx | academics, flows, web-routing |

## Quản lý nhóm: lỗi tìm thấy và đã sửa

1. **Bàn giao trước khi rời nhóm bị mắc kẹt (P067).** Project mặc định bật bầu trưởng nhóm, nhưng PATCH cũ cấm chuyển quyền khi bật bầu và bầu Draft lại bị khóa đúng yêu cầu mới. Bổ sung thao tác bàn giao trưởng tạm thời trên trang thành viên và `POST /api/v1/groups/:id/transfer-leader` với `{memberId, version}`. Chỉ trưởng hiện tại, nhóm Draft, lớp còn mở; người nhận phải là thành viên hiệu lực, tài khoản/role/ghi danh còn hợp lệ. Khóa giao dịch, kiểm version, cập nhật đúng một trưởng, giữ người tạo/lịch sử và gửi thông báo cho người nhận. Submitted trở về Forming để gửi duyệt lại; người cũ thành thành viên và có thể rời theo quy tắc hiện có. Nhóm Active không được dùng thao tác này để bỏ qua bầu.
2. **Lời mời trùng chỉ trả xung đột chung.** Giữ 409 nhưng trả mã `INVITATION_PENDING` và hướng dẫn chờ phản hồi trong hạn 3 ngày; không phát thêm thông báo. Lời mời hết hạn được thu hồi trước khi mời mới. Hai lần mời đồng thời chỉ tạo một Pending.
3. **Hai luồng tuyển thành viên không đồng bộ.** Chấp nhận lời mời trước đây vẫn để yêu cầu xin vào Pending; duyệt yêu cầu cũng để lời mời cũ Pending. Việc thêm thành viên nay chốt yêu cầu thành Accepted, ghi người xét/thời điểm, thu hồi lời mời cạnh tranh trong cùng transaction. Nếu vào bằng lời mời, chính lời mời đã dùng được ghi Accepted. Luồng nhận lời mời khóa bản ghi nhóm trước hồ sơ tuyển thành viên, cùng thứ tự với duyệt xin vào; có ca chạy đồng thời cả hai đường. Không nhân đôi membership hoặc version khi retry quyết định đã hoàn tất.
4. **Câu chữ sau bàn giao.** Hướng dẫn nói trưởng tạm thời điều phối, không tiếp tục khẳng định người tạo luôn là trưởng. Form sửa thông tin gửi version; PATCH tương thích vẫn chỉ cho Draft và kiểm người nhận như endpoint mới.

Code chính: [workflow](../backend/src/groups/workflow.js), [routes](../backend/src/groups/routes.js), [giao diện thành viên](../frontend/src/workspace/groups.tsx), [trạng thái nhóm](../frontend/src/workspace/group-configuration.tsx). Không thêm migration, không seed/reset Dev hoặc đổi mật khẩu/tài khoản người dùng.

## Tình huống nhóm đã kiểm chứng

| Tình huống | Kết quả/bằng chứng |
|---|---|
| Project, lớp, ban cán sự, cộng tác cùng cấu trúc | Tạo/cấu hình/đồng bộ có test; giáo viên không chiếm suất sinh viên Project |
| Một sinh viên ở nhiều loại nhóm/cùng môn khác lớp | Cho phép đúng phạm vi; không nhân quyền lớp A sang B |
| Đủ/thiếu/vượt sĩ số; hai lệnh thêm đồng thời | Kiểm trong transaction; không vượt cấu hình; Project không trùng suất |
| Mời sai lớp, trùng, hết hạn, từ chối, nhận lại | Từ chối hoặc trả kết quả phù hợp; không thêm thành viên hai lần |
| Duyệt lại, sửa cấu hình cũ/version cũ | Kiểm version/trạng thái; giữ lịch sử, không tắt hoạt động đã có dữ liệu |
| Bàn giao tạm thời và rời nhóm | API Project/cộng tác và Playwright thao tác thật đạt; người cũ mất quyền trưởng, người nhận điều phối được |
| Người nhận hết ghi danh/bị khóa; người ngoài/giảng viên không là trưởng; lớp khóa | Bị chặn; giao dịch lỗi không đổi trưởng/version |
| Nhóm Active, bầu hòa/không hợp lệ hoặc thắng duy nhất | Không bàn giao Draft; hòa giữ trưởng, thắng hợp lệ đổi quyền; ban cán sự đồng bộ |
| Không là thành viên hoặc vừa bị thu hồi | Không nhận chat/Socket, dữ liệu cá nhân hoặc task của nhóm |
| Giảng viên không là thành viên/admin kỹ thuật | Quyền học thuật đúng lớp; không tự được đọc chat/bầu như thành viên |
| Hoạt động bị tắt, chưa duyệt hoặc lớp hết hạn | UI/API/service cùng chặn; giữ các luồng đọc lịch sử được phép |

Chi tiết ca kiểm thử: [group-workflows](../backend/test/integration/group-workflows.test.js), [flows](../backend/test/integration/flows.test.js), [chat](../backend/test/integration/chat.test.js), [academics](../backend/test/integration/academics.test.js), [quyền lớp](../backend/test/integration/subject-classes.test.js), [role và Socket](../backend/test/integration/web-routing.test.js).

## Phần còn cần kiểm chứng trước khi gọi là vận hành thực tế

| Hạng mục | Đã có | Điều kiện còn thiếu |
|---|---|---|
| Gmail thật — P009/P078 | Cấu hình mã hóa, verify/gửi thử, outbox/retry, HTML, lịch sử và test SMTP | Chủ dự án chưa cấu hình xong SMTP_USER/SMTP_PASS. Cần verify và xác nhận thư vào hai hộp thư đã được cho phép. Capture/SMTP thử nghiệm không chứng minh Gmail đã giao thư |
| Video/Drive — P082 | Phòng web, lịch/consent/15 phút, signaling, giao diện ghi/tải video và link Drive | Hai người thử camera/microphone và bản ghi có tiếng/hình qua Internet; TURN/TLS khi triển khai; giảng viên thực sự mở được tệp Drive được chia sẻ. Kiểm link đúng định dạng không chứng minh quyền truy cập Drive |
| Nghiệm thu người dùng — NFR-05 | Có label, validation, responsive và kiểm browser các luồng chính | Chạy kịch bản đủ bốn role với người dùng, kiểm bàn phím/trình đọc màn hình; chưa có biên bản UAT đầy đủ |
| Hiệu năng — NFR-03 | Phân trang/bộ lọc và race tests | Chưa chạy bài tải theo mục tiêu 50 nhóm/250 sinh viên/30 phiên; chưa có p95 đo thực tế |
| Khôi phục/vận hành — FR-018/NFR-07 | Có [runbook](12_deployment_and_mlops.md), SQL/file tách khỏi code | Chưa diễn tập restore DB + file + khóa, chưa duyệt RPO/RTO, retention và cấu hình host/TLS/giám sát production |
| AI hỗ trợ | Phân loại ý định bình chọn cục bộ, checklist gợi ý, cảnh báo tiến độ theo baseline tuyến tính | Không cam kết AI đúng mọi cách diễn đạt. Người tạo xác nhận trước đăng; không tự chấm điểm. Không có yêu cầu AI/ML bắt buộc trong đề tài gốc |

Các nội dung NFR có nhãn đề xuất trong tài liệu thiết kế cần được chủ nghiệp vụ duyệt trước pilot; chúng không được biến thành quy định trường hoặc thành kết quả đã chạy. Review và kiểm thử hiện tại không thay thế kiểm thử xâm nhập hay bảo đảm không có lỗ hổng.

## Bằng chứng thực thi trong đợt rà

- Tái hiện ba vấn đề bằng ca kiểm thử trước sửa: endpoint bàn giao chưa có; lời mời trùng trả CONFLICT; yêu cầu xin vào vẫn Pending sau nhận lời mời. Sau sửa, năm ca kiểm thử mới bao gồm nhiều trường hợp quyền/trạng thái/retry được thêm vào suite nhóm.
- Toàn bộ SQL Test: **151/151 đạt**, chia hai batch tuần tự 97 + 54; không chạy scheduler/mailer khi mở QA preview. Suite quản lý nhóm có **13/13 ca đạt**.
- Build React/Node/MCP, typecheck; **31 frontend unit + 39 backend unit đạt**. MCP smoke **11 tool/2 prompt/123 resource**, review **111 file, 0 lỗi, 0 cảnh báo**.
- Playwright trên SQL Test: đăng nhập, mở nhóm Submitted, chọn và xác nhận bàn giao; kiểm trưởng mới/người cũ và Forming, rời nhóm bằng người cũ, đăng nhập người nhận và thấy quyền điều phối/thông báo. Desktop 1440×1000, mobile 390×844 không tràn ngang ở trang được kiểm. Ảnh và log trong output/playwright, được Git bỏ qua. Không coi đây là test toàn bộ thiết bị/trình duyệt.
- Bản chép Word được giữ nguyên. Báo cáo này bổ sung kết quả kiểm chứng; thông tin “đã có API/UI” và số test tại các tài liệu cũ là mốc lịch sử.

Kiểm tra cuối: diff không có lỗi khoảng trắng; 815 liên kết tài liệu nội bộ hợp lệ; kiểm UTF-8, JSON cấu hình/package, mẫu bí mật và artifact không phát hiện vấn đề trong phạm vi rà. Đây là kiểm tra theo mẫu, không phải bằng chứng tuyệt đối không chứa dữ liệu nhạy cảm. Web Dev vẫn chạy ở http://127.0.0.1:5173, API/SQL cấu hình thành công; QA Test và trình duyệt đã dừng sau kiểm tra.
