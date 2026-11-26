# 34 — Đồng bộ giao diện cho tất cả vai trò

**Đường dẫn hiện hành 21/11/2026:** Website dùng /project-design/{vai-tro}/{man-chinh}/{man-con}; bốn vai trò có không gian riêng. /lam-viec là hợp đồng nội bộ/alias cũ. [Bản đồ URL, tương thích và kiểm chứng](36_role_based_web_routes.md).

Ngày 21/11/2026. [IMPLEMENTED] Theo yêu cầu chủ dự án, áp dụng bố cục rõ từng phần cho **student, lecturer, expert, admin**. Trưởng nhóm là quyền trong vai trò sinh viên; người có nhiều vai trò vẫn sử dụng được các chức năng tương ứng. Nguồn nghiệp vụ là [31](31_user_functional_requirements_source.md); các bản bố cục trước tại [32](32_ui_refinement_from_shopping_reference.md) và [33](33_academic_catalog_management.md).

## Phạm vi giao diện thật

Các màn đang dùng SQL ở **/lam-viec**. Những route gallery cũ là thư viện demo, không đại diện tài khoản hoặc phân quyền thật. Giữ ReactJS, Node.js/Express, SQL Server và schema đến 012.

| Vai trò | Bố cục và chức năng đã rà/chỉnh |
|---|---|
| Sinh viên | Học vụ chia Học phần của tôi / Xin ghi danh / Khiếu nại. Học phần hiển thị dạng thẻ với tìm mã/tên, vai trò ghi danh, khóa/mở và sắp xếp. Chi tiết học phần chia tổng quan/nhóm và đề tài. Nhiệm vụ chia nội dung/thực hiện, trao đổi, lịch sử; giữ lịch tuần thu gọn, danh sách và bộ lọc hiện có. Khảo sát/yêu cầu có lọc cơ bản/nâng cao |
| Sinh viên là trưởng nhóm | Các mục nhóm, kế hoạch, đề tài, báo cáo, ý kiến thu thập, đóng góp và điểm được tách rõ; giữ chức năng giao/duyệt việc, bình chọn và nộp theo quyền hiện hành. Tin nhắn vẫn dùng giao diện ba khung và các công cụ mở khi cần |
| Giảng viên | Học phần chia tổng quan/nhóm, sinh viên, đề tài, giao mốc. Nhóm có tìm tên/đề tài, trạng thái, đã/chưa chọn đề tài; sinh viên có tìm tên/email/nhóm, đã/chưa vào nhóm và sắp xếp. Hồ sơ học vụ nhóm chia sáu mục, giữ quyền duyệt/chấm theo enrollment |
| Chuyên gia | Chi tiết yêu cầu chia nội dung/xử lý, phản hồi, lịch phỏng vấn khi có video và lịch sử. Hồ sơ chuyên gia chia công tác, chuyên môn/giới thiệu, tiếp nhận/hình ảnh. Bộ lọc yêu cầu và danh bạ có phần nâng cao. Giảng viên chỉ xem yêu cầu được chia sẻ không thấy khung xử lý dành cho người tạo/chuyên gia được gán |
| Quản trị | Giữ ba nhóm quản lý tài khoản và danh mục học kỳ/học phần mới. Lĩnh vực có danh sách tìm/lọc/sắp xếp/phân trang, thêm/sửa chỉ mở khi cần. Ghi danh lô, bảng tiêu chí và trả lời khiếu nại được thu gọn; danh sách yêu cầu ghi danh, tiêu chí, khiếu nại có tìm/lọc |
| Mọi tài khoản | Tổng quan chỉ ra các vai trò thực của tài khoản; menu/hồ sơ và layout dùng chung. Thông báo có lọc nội dung, đã/chưa đọc, ngày, sắp xếp, thao tác đánh dấu đã đọc và cập nhật số chưa đọc trên thanh trên |

Không thêm role, không dùng lựa chọn giao diện để cấp quyền. Sinh viên không thấy danh sách sinh viên toàn học phần; giảng viên chỉ có phần đó khi API trả isTeacher. Admin không tự có quyền vào nhóm/chat hoặc chấm điểm. Người có lecturer và expert nhận đồng thời hai phạm vi quyền, không bị buộc chọn một vai trò giả.

## Component và tương tác dùng chung

- [ModuleSections](../frontend/src/workspace/module-sections.tsx): nút điều hướng có trạng thái aria-pressed, aria-controls và vùng nội dung có tên. Mục hiện tại lưu trong query riêng: studySection, courseSection, groupSection, requestSection, taskSection.
- Chỉ mount nội dung khi mở lần đầu; sau đó ẩn/hiện để giữ bản nháp khi chuyển mục. Link cũ và query không hợp lệ về mục mặc định. Nội dung ẩn không nằm trong luồng bàn phím.
- [ToolsPanel](../frontend/src/workspace/shared.tsx) giữ nội dung sau lần mở; đóng/mở công cụ không làm mất form. Việc rời trang hoặc tải lại bản ghi vẫn theo luồng riêng của từng màn, không khẳng định tự lưu bản nháp lên server.
- [LocalCollection](../frontend/src/workspace/local-collection.tsx) chỉ dùng với **mảng đầy đủ đã được server giới hạn quyền**, rồi mới lọc/sắp xếp và chia trang 20 dòng. Những API đã phân trang như tài khoản, khảo sát, yêu cầu, chuyên gia, thông báo vẫn lọc trên server trước paging.
- Tìm cục bộ hỗ trợ tiếng Việt có/không dấu, Đ/đ, nhiều từ và dấu câu theo nghĩa literal; sắp xếp tên hỗ trợ số tự nhiên. Không sửa mảng dữ liệu nguồn. Đổi điều kiện về trang đầu; dữ liệu bị xóa làm trang hiện tại được giới hạn lại.
- Bộ lọc mặc định đóng; nâng cao mở riêng; giữ chip đã áp dụng khi đóng. Ngày/nhóm/lĩnh vực/chính sách ít dùng chuyển vào nâng cao tùy màn. Lọc nhiệm vụ chính vẫn luôn thấy theo yêu cầu trước.
- Khung bảng cuộn trong vùng, form và nút chuyển mục xuống dòng trên mobile. Dùng design token; hiệu ứng và prefers-reduced-motion theo UI kit hiện có.
- Điều khiển phiên phỏng vấn video tiếp tục nằm ngoài phần bị chuyển mục; đổi mục yêu cầu không unmount VideoInterview hoặc tự yêu cầu camera/micro.

## Thông báo và ngoại lệ

GET **/api/v1/notifications** hỗ trợ search (tối đa 160), status=read/unread, from/to ISO có offset, sort=newest/oldest, page/pageSize. Trả items, total của tập sau lọc, filteredUnread, unread tổng của người đang đăng nhập và paging. GET trả no-store.

Khoảng ngày là [from,to); frontend bao trọn ngày kết thúc địa phương bằng đầu ngày kế tiếp. Ngày/enum/query thừa sai trả 422; ô lọc không hợp lệ được báo trước khi gửi khi kiểm được trên client.

POST **/api/v1/notifications/:id/read** giữ session/CSRF và user_id trong UPDATE. Đọc lặp không thay thời điểm lần đầu; tài khoản khác không đánh dấu thay được. Bộ lọc và số tổng đều giới hạn user_id, không lộ thông báo của người khác. Đánh dấu trên UI phát notifications:updated để tải lại số chưa đọc ở thanh trên.

Danh sách rỗng, lọc không có kết quả, trang vượt phạm vi và lỗi tải đều có thông báo/đặt lại/thử lại phù hợp. Hồ sơ chuyên gia có nút thử lại khi lỗi. Quyền role/enrollment/ownership/state/version vẫn được kiểm server; không thay công thức điểm, trạng thái nhóm hoặc privacy khảo sát.

## Mã và kiểm chứng

Mã theo vai trò: [học vụ](../frontend/src/workspace/academics.tsx), [các danh sách học phần](../frontend/src/workspace/course-workspace.tsx), [hồ sơ nhóm](../frontend/src/workspace/academic-group.tsx), [nhiệm vụ](../frontend/src/workspace/tasks.tsx), [chuyên gia](../frontend/src/workspace/experts.tsx), [quản trị](../frontend/src/workspace/admin.tsx), [thông báo](../frontend/src/workspace/notifications.tsx), [API thông báo](../backend/src/platform/router.js).

Kiểm chứng local 21/11/2026:

- Build/check React, Node và MCP đạt. Frontend 18/18; backend 21/21; SQL integration 69/69. MCP smoke: 11 tool, 2 prompt, 89 resource; review 83 file, 0 lỗi và 0 cảnh báo.
- Chrome/Test rà 140 màn/trạng thái: sinh viên 38, trưởng nhóm 38, giảng viên kiêm chuyên gia 30, chuyên gia độc lập 16, admin 18. Có desktop 1440 px, mobile 390 px và các mục học phần/nhóm/nhiệm vụ/yêu cầu. Không ghi nhận page error, lỗi API hoặc tràn ngang trong các lượt này. Nhãn nhiệm vụ quá hạn là trạng thái nghiệp vụ, không phải lỗi tải.
- Unit kiểm tìm tiếng Việt/dấu câu và sắp xếp không làm đổi dữ liệu nguồn. SQL kiểm lọc trước phân trang, số chưa đọc, dữ liệu người khác, đánh dấu đọc và đầu vào sai.
- Thao tác Chrome/Test xác nhận: bản nháp giao mốc giữ khi chuyển mục; bản nháp khiếu nại giữ khi đóng/mở ToolsPanel; tìm không dấu “hoang nam” khớp Hoàng Nam; đánh dấu thông báo làm số chưa đọc giảm từ 1 xuống 0.
- Các kiểm tra và ảnh nằm ở output/playwright; dùng tài khoản/fixture Test hiện có và thêm một thông báo QA trong Test. Không seed hoặc thay dữ liệu nghiệp vụ Dev.

Không suy ra kiểm chứng production, Gmail thật hoặc mọi thiết bị từ kết quả local.

## Rà soát theo nghiệp vụ — 21/11/2026

Giữ ReactJS/Node.js; giảm chức năng/bộ lọc không áp dụng, đồng bộ metadata quyền và kiểm tra tài khoản đơn/đa vai trò. [35 — Rà soát mức phù hợp](35_project_fit_review.md).

## Điều hướng một hàng — 26/11/2026

Workspace chỉ một header trên cùng: tìm kiếm, tin nhắn, chuông và menu tài khoản/đổi role. Thanh dọc chứa nghiệp vụ; không render lại Danh mục/Tổng quan/Học phần hay thanh vai trò thứ hai. Cảnh báo/Báo cáo về sidebar, Tin nhắn/Thông báo/Tài khoản chỉ trên header. [Quy tắc và kiểm chứng](49_single_header_and_navigation_ownership.md).

Vai trò hiện tại trong avatar chỉ là nhãn; các vai trò khác có liên kết chuyển khu vực.
