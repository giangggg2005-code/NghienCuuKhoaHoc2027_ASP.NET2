# Cấu trúc nhóm thống nhất trong học phần — 26/11/2026

> **Thay đổi 27/11/2026:** Không còn phân loại Project/Class/Council/Collaboration. Tên nhóm chỉ mô tả mục đích; mọi nhóm dùng chung chức năng và luồng mời thành viên. [Mô hình không phân loại, hợp đồng và kiểm chứng](57_untyped_group_model.md) thay các quy tắc theo loại ở phần lịch sử bên dưới.

> **Rà soát 26/11/2026:** Đối chiếu 76 mục chức năng Word và yêu cầu bổ sung; khôi phục bàn giao trưởng tạm thời trước khi rời, xử lý lời mời trùng và đồng bộ yêu cầu tham gia. [Ma trận, kiểm thử và các điều kiện chưa nghiệm thu thực tế](52_requirements_and_group_workflow_audit.md). Không suy đạt 100% từ số ca kiểm thử.

> **Phân cấp mới 26/11/2026:** Học phần là danh mục độc lập; mỗi lớp học phần thuộc một học phần và một học kỳ. Ghi danh/nhóm/nhiệm vụ/điểm theo lớp; các ID courses cũ được giữ làm ID lớp. [Mô hình, quyền, schema 022 và API/UI hiện hành](51_subjects_course_classes_and_semesters.md) thay cách gộp học phần và lớp ở nội dung lịch sử phía dưới.

## Đánh giá và phạm vi

Luồng người dùng cung cấp phù hợp đề tài “Hệ thống hỗ trợ quản lý và đánh giá quá trình thực hiện dự án trong học phần Project Design tại UEF”. Đây là yêu cầu của chủ dự án, không phải tuyên bố quy định chính thức của UEF. Thay thứ tự cũ bầu rồi duyệt bằng **lập nhóm → đủ điều kiện → giảng viên duyệt thành lập → giữ/bầu trưởng nhóm → vận hành hoạt động đã bật**.

Cây nghiệp vụ: Học kỳ → Học phần (Project Design 1, 2, 3) → Nhóm → Hoạt động và nhiệm vụ. Các trang tổng hợp nhóm/đề tài/dự án của học phần là góc nhìn tổng hợp, không phải học phần mới.

## Nhóm và thành viên

Dùng cùng project_groups/group_members với group_kind: Project (đề tài), Class (lớp), Council (ban cán sự), Collaboration (cộng tác). Loại nhóm bất biến sau tạo. Người dùng có vai trò theo từng nhóm; trưởng nhóm không phải role hệ thống thứ năm.

- Sinh viên tạo Project hoặc Collaboration; tự vào nhóm với quyền trưởng nhóm tạm thời, mời sinh viên ghi danh hoặc xét yêu cầu tham gia. Không tự thêm sinh viên khác mà không có sự đồng ý.
- Giảng viên phụ trách được tạo mọi loại; nhóm do giảng viên tạo kích hoạt ngay khi đủ sĩ số. Với Project, chọn 3–5 sinh viên ngay khi tạo; giảng viên không chiếm suất sinh viên và không được đưa vào bảng điểm/đóng góp cá nhân.
- Project giữ một suất nhóm đề tài hiệu lực mỗi sinh viên/học phần, 3–5 sinh viên khi chính thức. Đây là giới hạn kế thừa để bảo toàn sổ điểm; một người đồng thời tham gia Class, Council và nhiều Collaboration. Giới hạn này không áp lên nhóm lớp/cộng tác.
- Class đồng bộ sinh viên và giảng viên đang ghi danh; Council đồng bộ giảng viên và trưởng các Project đang Active. Không mời, xin vào hay xóa thành viên thủ công ở hai loại này. Đồng bộ không tự loại người đang ghi danh vì đạt giới hạn cấu hình; giảng viên điều chỉnh sĩ số nếu danh sách học phần tăng.
- Các nhóm ngoài Project có min/max rỗng (không giới hạn) hoặc 1–1000, min không vượt max. Đạt min không tự gửi duyệt: trưởng nhóm nhấn gửi duyệt sau khi kiểm tra thông tin.
- Các thao tác thêm người kiểm tra sức chứa, ghi danh, thành viên trùng và suất Project trong transaction SERIALIZABLE. Sửa thành viên làm tăng version; nhóm đang Submitted quay về Forming để kiểm tra và gửi lại.
- Giảng viên đọc hồ sơ học vụ theo ghi danh nhưng chỉ đọc chat nếu thật sự là thành viên nhóm. Có mặt trong nhóm lớp/ban cán sự không mở quyền chat của Project riêng. Admin kỹ thuật không có quyền học thuật mặc định.

## Xét duyệt và trưởng nhóm

status tiếp tục dùng Draft/Active/Archived. approval_state: Forming/Submitted/ChangesRequested/Approved. Giảng viên có thể duyệt nhóm đủ sĩ số trực tiếp hoặc trả bổ sung kèm lý do ít nhất 5 ký tự; review/configuration kiểm version chống ghi đè. Học phần kết thúc/khóa không nhận thêm hoạt động vận hành.

leader_state: Temporary/Official/Electing. Khi duyệt thành lập, trưởng nhóm hiện tại thành chính thức. Bầu cử là tùy chọn sau Active nếu bật leaderElection; chỉ trưởng nhóm được mở, một cuộc bầu đang mở mỗi nhóm. Trong lúc bầu, trưởng hiện tại vẫn điều phối. Mỗi người một phiếu, không đổi phiếu. Một người thắng duy nhất, còn là thành viên hợp lệ thì nhận quyền; hòa/không phiếu/ứng viên mất tư cách giữ người cũ và cho phép mở bầu lại. Không thay created_by và không coi người tạo là trưởng nhóm vĩnh viễn.

Class/Council cập nhật thành viên theo nguồn học phần khi truy cập/danh sách; Socket kiểm lại phiên, quyền và tư cách hiện tại trước mỗi sự kiện gửi ra. Trưởng Project cũ mất quyền Council từ lần truy cập/sự kiện tiếp theo, không tiếp tục nhận nội dung chỉ vì còn kết nối Socket cũ.

## Hoạt động

Tám cờ: chat, polls, leaderElection, topics, tasks, reports, surveys, expert. Project mặc định bật tất cả; loại khác mặc định chat/polls/tasks. Người tạo cấu hình khi Draft chưa Submitted, giảng viên phụ trách cấu hình nhóm đang hoạt động. Bầu/chọn đề tài phụ thuộc polls; reports phụ thuộc tasks. Không tắt hoạt động đã có dữ liệu, kể cả bình chọn Work/Topic liên quan.

Giao diện chỉ hiện mục đã bật. Backend kiểm cả URL trực tiếp và tài nguyên task/poll/bài nộp được truy ngược về nhóm. Chat dùng cho điều phối ngay khi Draft nếu đã bật; mọi bình chọn, nhiệm vụ, chọn đề tài, nộp báo cáo bắt đầu sau duyệt. Ngoại lệ học thuật cũ vẫn giữ: giảng viên được hoàn thiện điểm sau ngày kết thúc nếu học phần chưa bị khóa. Chấm điểm/đóng góp chỉ dành cho Project; các nhóm khác không tự có bảng điểm học phần.

Bình chọn Work liên kết nhiệm vụ; Topic tạo yêu cầu chọn đề tài chờ giảng viên duyệt; General lưu quyết định chung. AI cục bộ chỉ gợi ý loại trong tập hoạt động được phép, không tự bầu hoặc tự tạo quyết định.

## API và dữ liệu

Migration mới 021_unified_course_groups.sql; không sửa migration 001–020. Thêm metadata nhóm, FK bảo toàn loại thành viên, project_seat và unique suất Project; bảng group_join_requests có một yêu cầu Pending/người/nhóm.

- POST /api/v1/groups: courseId, name, description, kind, minMembers/maxMembers, activities, memberIds (chỉ giảng viên khi tạo Project).
- POST /groups/:id/submit-approval; POST /groups/:id/review {decision: approve|revise, version, note}; /activate giữ tương thích, kiểm đủ sĩ số và giảng viên.
- PUT /groups/:id/configuration {version,minMembers,maxMembers,activities}.
- GET /academic/courses/:id/available-groups chỉ trả tên/mô tả/sĩ số nhóm tuyển thành viên trong học phần đã ghi danh; không trả chat/danh sách định danh.
- POST /groups/:id/join-requests {note}; GET /groups/:id/join-requests và POST /groups/:id/join-requests/:requestId/review {accept} dành cho quản lý nhóm.
- Chat inbox hỗ trợ student và lecturer, ràng buộc thành viên thực tế theo role đang chọn. Nhiệm vụ cá nhân lọc đúng người được giao và ghi danh của role hiện tại.

Các path trên đều dưới /api/v1. UI tiếp tục /project-design/{vai-tro}/{giao-dien}/{giao-dien-con}, ReactJS/Node.js/SQL Server. Không thay anonymous aggregate-only, file Clean/50 MB, lịch sử bài nộp và bảo vệ SMTP.

## Nội dung trình bày và đổi tên

Nguồn dữ liệu khởi tạo dùng họ tên đầy đủ, tên nhóm theo chủ đề, mã PD1/PD2/PD3 theo học kỳ và tên tài liệu phù hợp nội dung. Không nhúng “Mẫu”, “xem thử”, “minh họa” vào tên và mô tả nghiệp vụ mới. Địa chỉ .invalid và cờ is_sample/isDemo vẫn giữ trong dữ liệu kỹ thuật để tránh gửi email nhầm; không biến nội dung dựng sẵn thành kết quả nghiên cứu đã xác thực.

CLI `npm run demo:refresh-labels -- --database ProjectDesign2027_Dev --allow-dev` chỉ cập nhật bản ghi nguồn đã biết khi giá trị đang lưu khớp nội dung cũ trong manifest. Không thêm bản ghi, không reset database, không đổi email/mật khẩu/quyền, không ghi đè nội dung người dùng đã sửa. Ghi audit cột đã đổi; chạy lại không đổi thêm. Không gửi email trong thao tác này. Nội dung PDF/tệp lịch sử đã nộp giữ nguyên bytes và hash.

## Kiểm chứng

Kiểm tra API với SQL Server Test riêng: nhiều nhóm cùng học phần, suất Project, tạo Class/Council, đồng bộ và thu hồi quyền, thứ tự duyệt/bầu, hòa phiếu/chuyển trưởng, version, giới hạn đồng thời, tắt hoạt động/URL trực tiếp, quyền giảng viên và admin; chạy hồi quy khảo sát ẩn danh, bài nộp, điểm, thông báo và chat. Build/typecheck, unit, MCP và trình duyệt kiểm tra riêng. Kết quả cuối cùng ghi sau khi chạy thực tế, không suy từ tài liệu.

## Liên kết frontend/backend

`npm run dev` tại Git root chạy đồng thời React/Vite và Node API. Giao diện tạo/duyệt/cấu hình nhóm gửi các trường đúng hợp đồng SQL; các vai trò dùng cùng cookie/CSRF và X-Project-Role. Đã kiểm tra từ giao diện sinh viên tạo Collaboration và gửi duyệt, giảng viên duyệt, tạo Class có thành viên tự đồng bộ, gửi tin nhắn rồi tải lại vẫn có dữ liệu. Trường hợp chỉ bật chat bỏ gọi API polls để không làm lỗi toàn khung chat. Điện thoại 390×844 không tràn ngang.

## Kết quả thực thi 26/11/2026

- SQL Test: toàn bộ 142/142 integration đạt; gồm 8 kiểm thử nhóm thống nhất và các hồi quy về khảo sát, điểm, bài nộp, mail, quyền/URL/Socket. Sau chỉnh dữ liệu khởi tạo để không bầu khi còn Draft, 13 kiểm tra dữ liệu và integration liên quan đạt.
- Build React/Node/MCP và check đạt. Playwright tạo Collaboration → gửi duyệt → giảng viên duyệt, tạo Class tự đồng bộ 9 thành viên, gửi và tải lại tin nhắn, cấu hình chỉ chat, desktop/mobile 390×844.
- Migration 021 đã áp dụng Test và Dev. CLI nhãn Dev đổi 283 giá trị đang khớp nội dung cũ; chạy lần hai đổi 0. Không reseed, không reset tài khoản. Nhóm/học phần “xem thử” cũ đổi thành tên và mã nghiệp vụ; cờ bảo vệ thư, danh tính/email và mật khẩu giữ nguyên.
- `npm run dev` đã khởi động React 5173 + Node 5080. GET /api/v1/system/status qua Vite trả authenticationConfigured=true, databaseConfigured=true. Các chức năng dữ liệu dùng SQL Server, không nối gallery vào API.
- Dev hiện dùng SMTP capture; chưa xác minh gửi Gmail thật khi thiếu cấu hình gửi. SSO UEF vẫn ngoài phạm vi kết nối hiện hành.
