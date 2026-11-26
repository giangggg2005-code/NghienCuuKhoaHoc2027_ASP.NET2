# 42 — Menu ngang và cảnh báo sớm tiến độ

**Điều hướng đã thay đổi 26/11/2026:** Bố trí menu ngang hai hàng trong tài liệu này được thay bằng [một header và phân định chức năng](49_single_header_and_navigation_ownership.md). Giữ các luồng nghiệp vụ/cảnh báo/checklist bên dưới.

Cập nhật 23/11/2026 theo yêu cầu chủ dự án. ReactJS/Vite + Node.js/Express + SQL Server, schema 019. Đây là quy tắc hỗ trợ sản phẩm, không phải quy định đánh giá của UEF.

## Menu ngang theo vai trò

- Danh mục gom chức năng đã được cấp và các lối tắt; sidebar vẫn thu gọn/mở được. Tổng quan, học phần/yêu cầu/học vụ và cảnh báo là các lối vào chính trên thanh ngang, tránh lặp toàn bộ danh sách dọc.
- Gần đây lưu tối đa 6 đường dẫn trên thiết bị theo user ID và vai trò; không lưu mật khẩu, token, nội dung nhiệm vụ hoặc tên hồ sơ riêng. Mục không thuộc vai trò hiện tại bị loại. Đây không phải danh sách tài khoản đã đăng nhập.
- Menu ảnh đại diện: hồ sơ, bảo mật, tệp cá nhân; student/lecturer có hồ sơ báo cáo/điểm; student có lịch; người có nhiều role có các vai trò đã cấp; hướng dẫn, chính sách, đăng xuất.
- Tìm chức năng bao phủ cả menu dọc và các lối tắt ngang. Nút tin nhắn chỉ ở student; số chưa đọc lấy tổng trên server, không cộng từ trang đầu hội thoại. Thông báo vẫn theo tài khoản.
- Tệp cá nhân chỉ liệt kê tệp do người đăng nhập tải lên, lọc/tổng hợp trước paging. Không lộ storage name/key hoặc file của người khác. Tải xuống dùng ACL cũ, chỉ Clean, giới hạn 50 MB. Báo cáo/điểm mở hồ sơ nhóm có quyền, giữ riêng tư điểm cá nhân và bản chưa công bố.
- Dropdown đóng khi chọn trang, chuyển route, nhấn Escape, click bên ngoài hoặc chuyển focus ra ngoài; nút có aria-expanded/controls, responsive và reduced-motion. Không đưa các mục ngôn ngữ/lớp LMS không có chức năng vào ảnh mẫu.

## Cảnh báo sớm

`pd-schedule-baseline-1` là phân tích theo quy tắc có giải thích, không phải mô hình ML đã được huấn luyện/hiệu chỉnh xác suất. Không gọi dịch vụ AI ngoài, không đọc chat hoặc nội dung khảo sát. Lấy ngày bắt đầu và hạn chót đã lập, tiến độ người được giao cập nhật và trạng thái nộp.

Mốc tham chiếu = (thời gian đã trôi / thời lượng kế hoạch) × 100; chênh lệch = max(0, mốc tham chiếu − tiến độ cập nhật). Ngưỡng dùng số chưa làm tròn; UI làm tròn một chữ số thập phân. Các giá trị này là tiến độ thực hiện và thời gian, không là điểm hay tỷ lệ đóng góp.

- Bắt đầu đối chiếu sau ít nhất 20% thời gian kế hoạch. Chênh ≥20 điểm phần trăm: cần chú ý; ≥40: ưu tiên rà soát. UI nhận ngưỡng từ API. Có giải thích, thời gian cập nhật nếu có và đề nghị trao đổi/cập nhật phần việc.
- Thiếu ngày bắt đầu, khoảng ngày không hợp lệ hoặc thiếu tiến độ: chưa đủ dữ liệu; không thay bằng ngày tạo. Trước ngày bắt đầu không cảnh báo. Đến/quá hạn chuyển sang cơ chế deadline hiện có.
- Không cảnh báo Draft, PendingReview, Completed, Cancelled hoặc phần việc đã nộp. Không phân tích/sinh thông báo mới cho nhóm chưa Active, học phần khóa/đã kết thúc, enrollment/membership hoặc quyền đã thu hồi.
- Student chỉ xem phần được giao; leader xem phần việc của nhóm phụ trách; lecturer chỉ học phần đang giảng dạy. Admin/expert thuần không có quyền học thuật mặc định. API kiểm role-context trên server; thay URL không cấp quyền.
- Theo dõi theo từng người được giao, không lấy trung bình che phần chậm của một thành viên. Cập nhật tiến độ hoặc chỉnh kế hoạch hợp lệ sẽ được đối chiếu lại. Không tự đổi nhiệm vụ, thời gian, trạng thái, khối lượng, bảng đóng góp, điểm hoặc phán quyết học thuật.
- Đây là tham chiếu tuyến tính; công việc thực tế có thể không tiến triển đều. UI yêu cầu kiểm tra tình hình thực tế, không đưa xác suất trễ hạn hay cam kết độ chính xác.

## Thông báo và Gmail

Phân tích trên web có ngay khi mở trang; đợt thông báo nền đầu tiên bắt đầu sau 15 phút từ khi server chạy để không chặn khởi động. Scheduler kiểm tra cảnh báo sớm mỗi 15 phút, tách khỏi cảnh báo sắp/quá hạn. Trước tạo thông báo đọc lại trạng thái/quyền trong transaction, khóa group rồi task theo cùng thứ tự command. Receipt 019 chống trùng theo task/người thực hiện/người nhận/ngày UTC/mức; có thể nâng từ warning lên high một lần, hạ mức không gửi lại. Gửi cho người thực hiện, leader và lecturer, dedupe một người có nhiều vai trò. In-app và email outbox ghi cùng transaction qua policy hiện hành; lịch sử không sửa.

Chủ dự án chọn Gmail thật và tự cấu hình SMTP trên máy; sau đó xác nhận chưa cấu hình xong và yêu cầu hoàn thiện code trước. Kiểm tra hiện tại chỉ báo có/không: SMTP_USER và SMTP_PASS còn thiếu; đang capture, chưa chứng minh Gmail nhận thư. Không sử dụng credential từ ZIP, không tự mở danh sách địa chỉ được phép gửi.

Sau khi cấu hình backend/.env cục bộ, thực hiện ở Git root:

1. `npm run mail:configure` — lưu cấu hình Gmail mã hóa, worker chưa bật; CLI giữ danh sách địa chỉ được mở quyền hiện có khi không chỉ định lại.
2. `npm run mail:verify` — xác thực kết nối STARTTLS, không gửi thư.
3. Kiểm tra SMTP sender/recipient, lịch sử và hàng đợi ở Quản trị → Gửi thư; bật gửi bằng form sau xác thực hoặc `npm run mail:configure -- --enabled`.
4. Gửi thử riêng tới hunght23@uef.edu.vn, sanlb24@uef.edu.vn đã được chủ dự án cho phép. SMTP accepted chỉ là máy chủ chấp nhận; phải kiểm tra hộp thư đến/thư rác. Không tự gửi hàng loạt các địa chỉ trong roster.

## API và URL

| Hợp đồng | Phạm vi |
|---|---|
| GET /api/v1/progress-alerts | student/lecturer; search, groupId/courseId, level warning/high, page/pageSize; lọc quyền và mức trước paging, tổng số và ngưỡng |
| GET /api/v1/tasks/:id | thêm progressInsight trên từng assignee; null khi nhóm/học phần đóng |
| GET /api/v1/my-attachments | mọi role; chỉ owner; search/status/kind/from/to/sort/page/pageSize |
| GET /api/v1/chat-unread-count | student; tổng chưa đọc toàn bộ nhóm có quyền |

URL chuẩn: /project-design/{vai-tro}/canh-bao-tien-do, /ho-so-du-an (student/lecturer); /tep-ca-nhan và /huong-dan (cả bốn role). Bản đồ và quyền khai báo tại shared/navigation.js; URL legacy chỉ dùng nội bộ. Màn mới dùng FilterPanel/ToolsPanel và trạng thái tải/rỗng/lỗi thật. API cá nhân trả private,no-store.

## Kiểm chứng

- Migration 019 đã áp dụng đúng ProjectDesign2027_Dev và ProjectDesign2027_Test, không seed Dev. Build React/Node/MCP và typecheck đạt; frontend unit 27/27, backend unit 37/37.
- SQL integration: 119 assertion-case đạt; xác nhận lại theo hai đợt tuần tự 97 + 22 để có mã thoát rõ ràng, không chạy song song trên database chung. Phân hệ mới 6 case: phạm vi từng role/context, lọc trước paging, thiếu kế hoạch, owner-only file/count chat, job đồng thời/idempotency/outbox, nâng-hạ mức và lập lại kế hoạch, enrollment thu hồi/học phần đóng. Không gửi Gmail ngoài trong kiểm thử.
- MCP smoke: 11 tool, 2 prompt, 112 resource; review 100 file, 0 lỗi/cảnh báo. Rule phần trăm nhận biết riêng actual/expected của phân tích có tên; ví dụ phần trăm không có ngữ nghĩa vẫn bị cảnh báo, được smoke kiểm tra.
- Playwright: cả admin/lecturer/expert/student có danh mục đúng role; kiểm tra tệp cá nhân, hướng dẫn, hồ sơ báo cáo/điểm, cảnh báo, profile menu, Escape, recent; mobile 390×844 không tràn ngang, dropdown trong viewport và composer chat còn nhìn thấy khi mở hội thoại. Đã xem ảnh desktop/mobile. Các màn thiếu dữ liệu/quyền dùng trạng thái thực.
- Sau khởi động lại server, API thật xác nhận student/lecturer đọc cảnh báo, expert/admin khi chọn đúng role bị từ chối 403; tệp cá nhân 200 ở cả bốn role. Health API và frontend hoạt động; thông báo/tin nhắn kiểm tra số chưa đọc định kỳ 30 giây khi trang đang hiện và khi lấy lại focus.
- Diff, UTF-8, kiểm tra mẫu credential và 707 liên kết tài liệu đạt. Artifact, storage, SMTP credential, dependency, build output và cấu hình cá nhân không vào commit.

Gmail thật chưa được kết nối vì chủ dự án xác nhận chưa cấu hình SMTP_USER/SMTP_PASS. Luồng SMTP đã có verify/test/history/retry; không tuyên bố Gmail/UEF đã nhận thư khi chỉ kiểm bằng kênh nội bộ.
