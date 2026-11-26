# 33 — Quản lý học kỳ và học phần theo danh mục

> **Phân cấp mới 26/11/2026:** Học phần là danh mục độc lập; mỗi lớp học phần thuộc một học phần và một học kỳ. Ghi danh/nhóm/nhiệm vụ/điểm theo lớp; các ID courses cũ được giữ làm ID lớp. [Mô hình, quyền, schema 022 và API/UI hiện hành](51_subjects_course_classes_and_semesters.md) thay cách gộp học phần và lớp ở nội dung lịch sử phía dưới.

Ngày 21/11/2026. [IMPLEMENTED] Theo yêu cầu chủ dự án: áp dụng cách chia phần, danh sách, bộ lọc và rà ngoại lệ của quản lý sản phẩm vào **Project Design**. Nguồn nghiệp vụ vẫn là [Word P013–P017](31_user_functional_requirements_source.md) và [luồng hiện hành](30_role_workflows_implementation.md); tham khảo Shopping tại [32](32_ui_refinement_from_shopping_reference.md).

## Bố cục và sử dụng

Vào **Quản trị học vụ → Học kỳ / Học phần** bằng tài khoản admin. Danh sách có tiêu đề, nút thêm, hàng thống kê và bảng có phân trang; form thêm/sửa ở trang riêng. Chi tiết chia khung thông tin, thiết lập, ghi danh, lịch sử và thao tác vòng đời. Không đưa lại form dài lên đầu danh sách.

- Bộ lọc đóng mặc định; nút mở/ẩn có aria-expanded. Trong khung mở, điều kiện thường dùng tách khỏi **Lọc nâng cao**.
- Sửa điều kiện tạo bản nháp, chỉ truy vấn khi chọn **Áp dụng bộ lọc**. Đóng khung vẫn giữ chip điều kiện và nút đặt lại; có thể bỏ riêng từng chip.
- Áp dụng/đặt lại điều kiện và đổi số dòng đưa về trang đầu. Điều kiện, trang và số dòng lưu trên URL; quay từ chi tiết về giữ danh sách đã chọn.
- Mặc định 20 dòng; chọn 10/20/50/100. Bảng rộng cuộn trong khung, không làm tràn trang mobile. Trạng thái có chữ đi kèm màu.
- Có tải lại danh sách/chi tiết, skeleton, báo lỗi và thử lại; không có kết quả khác với trang vượt phạm vi. Nếu danh mục học kỳ/năm học tải lỗi, có thông báo và nút thử lại riêng.
- Thống kê tính trên toàn bộ tập sau lọc, trước phân trang; không tính từ các hàng đang nhìn thấy. Giai đoạn do giờ UTC server quyết định.
- Form chia phần nhận diện, thời gian, tỷ trọng/chính sách và khung rà soát. Tỷ trọng mới để trống, không tự coi một giá trị mẫu là quy định UEF.
- Nút quay lại/hủy khi có thay đổi hỏi xác nhận bỏ bản nháp; reload/đóng tab có beforeunload. Đây không phải cơ chế chặn mọi link điều hướng bên trong ứng dụng.

## Các bộ lọc

| Danh mục | Thường dùng | Nâng cao |
|---|---|---|
| Học kỳ | Tìm tên/năm học; năm học; sắp diễn ra/đang diễn ra/đã kết thúc; đã/chưa có học phần; sắp xếp | Mốc lọc theo khoảng đang diễn ra/ngày bắt đầu/ngày kết thúc; từ/đến ngày; số học phần tối thiểu/tối đa |
| Học phần | Tìm mã/tên; học kỳ; năm học; giai đoạn kể cả chưa cấu hình; không khóa/đang khóa; có/chưa có ghi danh hiệu lực; sắp xếp | Mốc thời gian kể cả hạn báo cáo cuối kỳ; từ/đến ngày; cho nộp trễ; quyền xem điểm thành viên; số sinh viên tối thiểu/tối đa; hiện có/đã xóa/tất cả |
| Ghi danh trong chi tiết học phần | Tìm tên/email; sinh viên/giảng viên; ghi danh hiệu lực/đã ngừng | Tài khoản hoạt động/khóa |

Học kỳ sắp xếp theo bắt đầu mới/cũ, tên A–Z/Z–A, nhiều học phần. Học phần sắp xếp mới tạo, mã A–Z/Z–A, tên, bắt đầu sớm/muộn, kết thúc sớm, nhiều sinh viên. Có các khoảng nhanh hôm nay/tuần này/tháng này.

Ngày lọc dùng ngày địa phương của trình duyệt; gửi ISO có offset theo khoảng UTC **[from,to)**, trong đó ngày kết thúc được bao trọn đến đầu ngày kế tiếp. Khoảng đang diễn ra dùng điều kiện giao nhau. Lọc số lượng dùng số nguyên 0–100.000; số từ không lớn hơn số đến. Số học phần của điều kiện học kỳ tính cả lịch sử đã xóa; bảng thể hiện riêng số hiện có và đã xóa.

## Ngoại lệ và ràng buộc

| Trường hợp | Xử lý |
|---|---|
| Tên/mã chỉ có khoảng trắng, thiếu trường, sai giới hạn | Client kiểm tra và server Zod kiểm lại; lỗi 422, không lưu một phần |
| Ngày kết thúc bằng/trước bắt đầu | Chặn cả học kỳ và học phần |
| Trùng tên học kỳ trong cùng năm học | Tạo/đổi sang cặp mới trả 409; không tự gộp/xóa các cặp trùng của dữ liệu cũ |
| Hai người tạo trùng hoặc sửa đồng thời | Transaction/khóa ghi danh mục; version sai trả 409, giữ bản nháp, không tự gửi đè |
| Thu hẹp học kỳ loại học phần | 409 kể cả học phần đã xóa; yêu cầu rà các học phần trước |
| Học phần nằm ngoài học kỳ, học kỳ không còn tồn tại | 422 |
| Mở/đóng chọn đề tài sai thứ tự hoặc ngoài học phần | 422; hạn cuối từ lúc đóng chọn đề tài đến cuối học phần |
| Tỷ trọng âm, quá 9 số thập phân hoặc tổng khác 1 | 422; tính fixed-point, không so sánh tổng số thực |
| Đổi thời gian loại milestone hoặc nhiệm vụ chưa hủy | 409; metadata không đổi thời gian vẫn sửa được |
| Sửa cấu hình sau khi đã có bản điểm | Không tự tính lại điểm đã lưu; giao diện thông báo khi có bản điểm công bố |
| Mã học phần trùng cả bản đã xóa | 409, mã lịch sử không tái sử dụng |
| Xóa học kỳ từng gắn học phần | Chặn ở UI và server, kể cả mọi học phần đã xóa |
| Xóa học phần đã bắt đầu hoặc chưa cấu hình ngày bắt đầu | Chặn; có thể khóa truy cập ghi |
| Xóa học phần tương lai | Xác nhận + lý do 3–2.000 ký tự + audit; soft delete, giữ hồ sơ và mã; tạo thông báo cho các tài khoản ghi danh hiệu lực, loại trùng người |
| Khóa/mở | Thao tác riêng, có xác nhận và version; chỉ mở khi đủ cấu hình. Mở không mở lại nhóm đã lưu trữ hoặc thay thời gian |
| Học phần đã xóa | Chi tiết chỉ đọc, không sửa/khóa/mở; tìm bằng bộ lọc lịch sử |
| Legacy chưa cấu hình | Gắn nhãn chưa cấu hình, cho khóa; cần hoàn tất trước mở |
| Không còn dữ liệu, trang vượt phạm vi, lỗi tải | Thông báo rõ, về trang đầu/đặt lại lọc/thử lại; không vẽ thống kê giả |
| Tài khoản bị khóa/role toàn cục đã thu hồi nhưng vẫn có hàng ghi danh | Hiện cảnh báo trạng thái; không coi hàng ghi danh là đủ quyền truy cập |

Giữ độ chính xác giây/mili giây của thời điểm đã lưu khi người dùng không sửa phút hiển thị; không làm tròn ngầm khiến mốc rơi khỏi học kỳ. Ngày địa phương không tồn tại bị từ chối. Khi gặp 409, đóng thông báo rồi dùng **Tải lại bản lưu** sau xác nhận để bỏ bản nháp.

## API hiện hành

Mọi đường dẫn dưới đây có tiền tố /api/v1, cần session admin; ghi cần CSRF. GET chi tiết và catalog trả no-store. Giá trị lọc được parameterized; SQL sắp xếp lấy từ danh sách cho phép.

| Endpoint | Payload / phản hồi |
|---|---|
| GET /academic/admin/catalog/semesters | search,schoolYear,phase,usage,range,from,to,minCourses,maxCourses,sort,page,pageSize; trả items,total,summary,asOf và paging |
| GET /academic/admin/catalog/courses | search,semesterId,schoolYear,phase,status,visibility,enrollment,range,from,to,allowLate,peerGrades,minStudents,maxStudents,sort,page,pageSize; cùng dạng phản hồi |
| GET /academic/admin/semesters/:id | Thông tin/version, số học phần hiện có/đã xóa/tổng, canDelete/deleteBlockReason, lịch sử 15 sự kiện gần nhất |
| GET /academic/admin/courses/:id | Cấu hình/version, số ghi danh/nhóm, canEdit/canDelete/canUnlock và lý do, số bản điểm công bố, lịch sử; đọc được bản đã xóa |
| GET /academic/admin/courses/:id/enrollments | search,role,status,accountStatus,page,pageSize; chỉ tên/email/vai trò/trạng thái ghi danh và tài khoản |
| POST /academic/admin/semesters | name,schoolYear,startsAt,endsAt |
| PATCH /academic/admin/semesters/:id | Các trường như tạo + version bắt buộc |
| DELETE /academic/admin/semesters/:id | UI gửi version; chỉ học kỳ chưa từng có học phần |
| POST /academic/admin/courses | code,name,semesterId,startsAt,endsAt,selectionOpensAt,selectionClosesAt,finalDueAt,processWeight,finalWeight,allowLate,peerGrades,active |
| PATCH /academic/admin/courses/:id | Các trường như tạo + version bắt buộc |
| PATCH /academic/admin/courses/:id/status | active,version bắt buộc |
| DELETE /academic/admin/courses/:id | reason,version từ UI; trả ok và notificationCount |

phase = upcoming/ongoing/ended; học phần có thêm unconfigured. usage = used/empty, status = active/locked, visibility = live/deleted/all, enrollment = enrolled/empty; chính sách yes/no. range = overlap/start/end, học phần có thêm final-due. UUID/ngày/enum/số sai và query thừa trả 422; tài nguyên thiếu 404, không đủ role 403.

GET /academic/admin/semesters và GET /academic/admin/courses vẫn trả items không phân trang cho các ô chọn hiện có; danh sách mới dùng /catalog. DELETE giữ tương thích body không version của client cũ, UI mới luôn gửi version. Không đổi endpoint ghi danh đơn/lô. Không thêm migration hoặc sửa migration 001–012; dữ liệu cũ giữ nguyên.

## Phân quyền, lịch sử và vận hành

Admin chỉ quản lý cấu hình học vụ và thông tin ghi danh cơ bản; không có thêm quyền đọc chat, khảo sát ẩn danh thô, góp ý riêng hoặc chấm điểm. Lịch sử chỉ xuất thao tác/người thực hiện/thời điểm và lý do xóa; không xuất metadata tùy ý. Khảo sát vẫn aggregate-only.

Thông báo in-app và email outbox dùng cơ chế hiện tại. Tài khoản mẫu không phát thư ra ngoài; số thông báo không đồng nghĩa email đã được Gmail giao thành công. Không seed Dev, đổi tài khoản Dev hoặc tự chạy migration để kiểm giao diện.

## Mã và kiểm chứng

- [Danh sách và ghi danh](../frontend/src/workspace/academic-catalog.tsx), [chi tiết](../frontend/src/workspace/academic-catalog-details.tsx), [form](../frontend/src/workspace/academic-catalog-editor.tsx), [bộ lọc chung](../frontend/src/workspace/filters.tsx).
- [API catalog](../backend/src/academics/catalog.js), [transaction/validation](../backend/src/academics/catalog-service.js), [SQL integration](../backend/test/integration/catalog.test.js), [unit frontend](../frontend/test/academic-catalog.test.js).
- Build React/Node/MCP và check đạt. Frontend 15/15; backend 21/21; SQL integration 68/68, gồm 7 kiểm tra mới cho danh mục. MCP smoke 11 tool/2 prompt/83 resource, review 77 file, 0 lỗi/0 cảnh báo.
- Chrome/Test: tạo học kỳ và học phần, từ chối tổng tỷ trọng sai, khóa/mở, sửa đồng thời nhận 409 và tải lại không ghi đè, lưu sửa, yêu cầu lý do xóa, bản đã xóa chỉ đọc. Lọc số đảo bị chặn, chip giữ khi đóng lọc; danh sách và form 390 px không tràn ngang, bản nháp được giữ khi hủy rời trang.
- SQL kiểm thêm tạo trùng đồng thời, số đếm trước paging, tìm kiếm an toàn, roster/ACL, legacy, exact decimal 1e-9, chặn thu hẹp cả milestone và task, giữ mã/audit/thông báo khi xóa và không xóa học kỳ đã dùng.

Artifact tại output/playwright và tài khoản Test không vào Git. Đây là bằng chứng local; không tuyên bố production, Gmail hoặc mọi trình duyệt đã được kiểm chứng.

## Đồng bộ các vai trò — 21/11/2026

Bố cục học vụ, nhiệm vụ, chuyên gia, quản trị và thông báo đã đồng bộ cho bốn role; hợp đồng thông báo và kiểm chứng hiện hành tại [34 — Giao diện tất cả vai trò](34_all_role_interface_consistency.md).

## Rà soát theo nghiệp vụ — 21/11/2026

Giữ ReactJS/Node.js; giảm chức năng/bộ lọc không áp dụng, đồng bộ metadata quyền và kiểm tra tài khoản đơn/đa vai trò. [35 — Rà soát mức phù hợp](35_project_fit_review.md).
