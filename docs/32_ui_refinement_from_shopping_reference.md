# 32 — Hoàn thiện giao diện theo tham khảo Online Shopping Web

Ngày cập nhật: 21/11/2026. Trạng thái: [IMPLEMENTED]; kết quả thực thi ghi riêng ở cuối tài liệu.

## Nguồn và phạm vi tham khảo

[SOURCE] Chủ dự án yêu cầu đọc Online Shopping Web.zip, chọn cách bố trí theo từng phần, bộ lọc chỉ mở khi cần, quản lý tài khoản, biểu đồ và hiệu ứng phù hợp để nâng cấp **Project Design**. Người dùng đã xác nhận **Nhân sự là tài khoản quản trị hiện có**; không bổ sung vai trò hệ thống thứ năm.

Tệp tham khảo: Online Shopping Web.zip, SHA-256 7de9ef0a97e4e88985d518d2a386e2e333925d903792cc6ef941f06a240a1233. Kho nén có 936 mục. Đã lập danh mục và quét 239 tệp văn bản của ứng dụng; phân loại 193 tệp mã ứng dụng (99 C#, 85 Razor view, 5 CSS, 3 JavaScript, 1 project), 26.299 dòng. Chỉ số phương thức, trường lọc, nhánh validation và loại biểu đồ được trích tự động để rà toàn bộ cấu trúc; các phần bố cục/quản trị/báo cáo được đọc sâu. Thư viện bên thứ ba, mã sinh, cấu hình/dữ liệu chạy và binary được tách khỏi mã thiết kế cần tham khảo. Đây không phải kết quả kiểm thử hay audit bảo mật của dự án Shopping.

| Mã nguồn tham khảo trong ZIP | Ý tưởng chọn áp dụng |
|---|---|
| views/Shared/Shared_Admin/_Layout.cshtml, _Header.cshtml, _Sidebar.cshtml | Khung điều hướng nhất quán, menu chia nhóm, thu gọn trên desktop và mở riêng trên mobile |
| views/home/layout/_ProductFilters.cshtml; Scripts/store.js | Chỉ mở điều kiện khi cần, bản nháp lọc, nút áp dụng/xóa và giữ điều kiện đang dùng |
| views/home/layout/admin/Customers.cshtml, Staffs.cshtml, Member.cshtml, MemberEdit.cshtml | Tách danh sách với trang chi tiết, tìm/lọc có trạng thái, chia nhóm quản lý tài khoản và xác nhận thay đổi |
| Services/MemberService.cs; ViewModels/MemberViewModels.cs | Validate khoảng ngày, tổ hợp điều kiện, thứ tự sắp xếp và phân biệt trạng thái tài khoản với vai trò |
| views/home/layout/_Dashboard.cshtml; admin/Reports.cshtml; helper/Charts.cs | KPI → biểu đồ → dữ liệu chi tiết có thể mở; chọn loại biểu đồ theo ý nghĩa số liệu |
| Scripts/admin.js; Content/admin.css; Services/ReportService.cs | Chuyển trạng thái nhẹ, khoảng thời gian nhanh, thông báo rỗng/lỗi và trình bày bảng cùng biểu đồ |

Mã Project Design được viết trên ReactJS/Node.js hiện tại, dùng API/SQL và UI kit của dự án. Không nhập project ASP.NET/EF6, thư viện CDN, tài khoản, cấu hình, dữ liệu cửa hàng hoặc nghiệp vụ thanh toán/khuyến mãi từ ZIP. File giải nén, chỉ mục đọc mã và ảnh kiểm tra chỉ ở output/playwright đã ignore.

## Bố cục và bộ lọc

[IMPLEMENTED] Các phần có tiêu đề, hướng dẫn ngắn và hành động chính; thẻ tổng hợp, biểu đồ và danh sách được tách rõ. Dashboard ưu tiên biểu đồ sau KPI; bảng chi tiết nhóm và thống kê bổ sung mở khi cần. Quản trị hệ thống tách Tài khoản / Lĩnh vực chuyên môn / Ghi danh, tránh mở nhiều form cùng lúc. Tạo nhóm dự án mở bằng nút.

FilterPanel dùng chung cho tài khoản, khảo sát, chuyên gia, yêu cầu góp ý, nhóm và tổng quan dự án:

- Mặc định đóng. Sửa bản nháp rồi bấm **Áp dụng bộ lọc**; gõ chưa làm thay đổi kết quả.
- Chip điều kiện và số điều kiện vẫn hiện khi đóng; bỏ từng chip hoặc xóa toàn bộ, về trang đầu.
- Có khôi phục bản lọc đã áp dụng; bộ lọc ngày có Hôm nay / Tuần này / Tháng này.
- Ngày không hợp lệ hoặc đảo khoảng được báo lỗi. URL sai không làm màn hình trắng; có thể xóa điều kiện để tải lại.
- Các danh sách phân trang được lọc/sắp xếp ở SQL trước paging. Nhóm chỉ lọc local vì endpoint trả đủ danh sách trong phạm vi.
- Trạng thái tải, lỗi/thử lại, không có kết quả và trang vượt số lượng đều có hướng xử lý.

Các bộ lọc chính của Việc của tôi, lịch ngày/tuần và cơ chế thu gọn giờ trống được giữ theo yêu cầu trước.

## Biểu đồ và số liệu

ChartPanel dùng thành phần HTML/SVG của UI kit, có bảy dạng: **thanh ngang, cột, đường, miền, vòng khuyên, tròn, thanh tỷ trọng**. Chỉ hiện các dạng phù hợp ở từng khung. Nút đổi dạng và xem bảng số liệu có tên truy cập; bảng mặc định đóng.

| Chức năng | Nội dung / cách thể hiện |
|---|---|
| Tổng quan sinh viên/giảng viên | Trạng thái nhiệm vụ của các nhóm trong phạm vi, số nhiệm vụ hoàn thành theo nhóm; mở thêm báo cáo đúng/trễ hạn, khảo sát theo nhóm và bảng chi tiết |
| Tổng quan quản trị | Trạng thái tài khoản và số tài khoản theo từng vai trò; vai trò giao nhau nên dùng thanh/cột |
| Tổng quan chuyên gia | Số yêu cầu được giao, chờ tiếp nhận, hoàn tất và phân bố trạng thái; không đếm bản nháp chưa gửi |
| Thống kê khảo sát | Đường/miền/cột cho phản hồi theo ngày; phân bố câu trả lời theo loại câu hỏi; giữ chú thích nhiều lựa chọn |
| Chi tiết bổ sung | Bảng số liệu gốc của chính biểu đồ, mở theo từng khung; không tạo bảng câu trả lời cá nhân từ thống kê ẩn danh |

Các quy tắc dữ liệu:

- Số liệu đến từ API, trong role/enrollment/ownership/assignment hiện hành. Không dùng các hàng của một trang để giả làm tổng toàn bộ.
- Vòng khuyên/tròn dùng tập không giao nhau. Câu hỏi nhiều lựa chọn tính lượt lựa chọn, không dùng phần trăm người; tài khoản nhiều vai trò cũng không dùng biểu đồ tỷ trọng.
- Vòng khuyên giới hạn năm nhóm màu; phần còn lại gộp Khác, giữ nguyên tổng. Bảng số liệu vẫn có các mục gốc.
- Dữ liệu rỗng/toàn 0 không vẽ phần trăm; số âm/NaN/Infinity không vẽ. Nhãn dài được xuống dòng hoặc mở bảng xem đủ.
- Cờ protected/trendProtected từ server chặn cả biểu đồ, điều khiển đổi dạng và bảng số liệu. Ngưỡng bảo vệ khảo sát ẩn danh vẫn là 5; không thêm raw response hoặc định danh.
- Ngày của trend khảo sát là UTC do server tổng hợp, có chú thích rõ. Lọc ngày của danh sách dùng ngày địa phương, gửi khoảng UTC [from,to) với to là đầu ngày kế tiếp.
- Chỉ đếm báo cáo có submitted_at; các phiên bản nộp lại là các bản nộp riêng. Không đếm bản nháp.
- Điểm chỉ hiện bản đã công bố; không thêm công thức điểm hoặc suy luận điểm từ biểu đồ nhiệm vụ.

Hiệu ứng hover và mở khung trong khoảng 160–200 ms; tôn trọng prefers-reduced-motion. Không chạy đếm số giả, nhấp nháy hoặc chuyển động liên tục.

## Quản lý tài khoản

[SOURCE / CONFIRMED] Ba nhóm quản lý: **Sinh viên** (student), **Giảng viên & Chuyên gia** (lecturer hoặc expert), **Nhân sự** (admin). Có thêm Tất cả để tìm tài khoản và cấp vai trò từ tài khoản đã đăng ký.

Một người có nhiều vai trò có thể thuộc nhiều nhóm. Trong nhóm Giảng viên & Chuyên gia, người có cả hai vai trò chỉ là **một tài khoản**. Các nhóm này phục vụ quản lý danh sách, không thay đổi mô hình phân quyền.

Danh sách có bộ lọc tên/email, vai trò, trạng thái, ngày tạo và sắp xếp; số tổng/hoạt động/khóa lấy trước phân trang. Trang chi tiết chỉ có thông tin nhận diện, thời điểm tạo/cập nhật, vai trò và trạng thái; không đưa điện thoại/ngày sinh/địa chỉ riêng vào màn phân quyền.

- Thay đổi vai trò/trạng thái phải xác nhận rõ tài khoản và thay đổi dự kiến.
- Chặn vai trò trùng, vai trò không tồn tại hoặc không có vai trò.
- Không khóa/thu hồi quản trị viên hoạt động cuối cùng; UI giải thích và server kiểm tra lại trong transaction.
- Chỉnh quyền của chính mình có cảnh báo; sau lưu kiểm tra lại phiên và đưa về tổng quan/đăng nhập phù hợp.
- UI gửi version quyền; khi dữ liệu đã đổi, server trả 409 và yêu cầu tải lại, không tự gửi đè.
- Khóa tài khoản thu hồi truy cập HTTP/realtime theo cơ chế hiện hành.
- Quản trị không tự có quyền đọc chat, câu trả lời khảo sát ẩn danh, góp ý riêng hoặc tự chấm điểm.

## Hợp đồng API bổ sung

| Endpoint | Điều kiện / phản hồi bổ sung |
|---|---|
| GET /api/v1/admin/users | group=all/student/academic/staff; role; status=active/locked; search; from/to ISO có offset; sort=newest/oldest/name-asc/name-desc; page/pageSize. Trả summary, groupCounts và version từng hàng |
| GET /api/v1/admin/users/:id | Chỉ admin; thông tin nhận diện/quyền, version và isLastActiveAdmin, no-store |
| PATCH /api/v1/admin/users/:id | roles, active, version. Version không khớp trả ACCOUNT_CHANGED/409; giữ LAST_ADMIN/409. Body cũ không version vẫn tương thích, UI mới luôn gửi version |
| GET /api/v1/surveys | Thêm groupId, anonymity=anonymous/identified, from/to theo ngày tạo, sort; vẫn chỉ khảo sát của owner |
| GET /api/v1/evaluation-requests | Thêm mode, categoryId, from/to theo ngày tạo, sort=newest/oldest/due-soon; view incoming vẫn cần expert và loại Draft |
| GET /api/v1/experts | Thêm organization và sort=name-asc/name-desc/completed; chỉ hồ sơ đang hoạt động và tiếp nhận |
| GET /api/v1/academic/dashboard | Bổ sung accountStatus/roleCounts khi admin, requests.incoming khi expert; phạm vi nhóm giữ enrollment/membership. Khoảng ngày [from,to), báo cáo loại bản nháp |

Không thêm migration; schema hiện hành đến 012. Chuỗi SQL sắp xếp chọn từ danh sách cho phép, giá trị lọc parameterized. Phiên bản quyền được tính từ id/active/tập role, không chứa mật khẩu hay thông tin liên hệ.

## Mã triển khai và kiểm chứng

Mã chính: [bộ lọc](../frontend/src/workspace/filters.tsx), [biểu đồ](../frontend/src/workspace/analytics.tsx), [dashboard](../frontend/src/workspace/academic-dashboard.tsx), [quản lý tài khoản](../frontend/src/workspace/account-management.tsx), [API tài khoản](../backend/src/platform/accounts.js), [kiểm thử tích hợp](../backend/test/integration/insights.test.js).

Kiểm chứng ngày 21/11/2026: build React/Node/MCP đạt; frontend 12/12 (8 lịch, 4 bộ lọc/biểu đồ), backend 21/21, SQL integration 61/61. MCP smoke: 11 tool, 2 prompt, 77 resource; review 71 file, 0 lỗi và 0 cảnh báo.

Chrome/Test DB: kiểm 5 vai trò, đổi các dạng biểu đồ được phép, mở bảng số liệu, bộ lọc khảo sát/yêu cầu/chuyên gia/nhóm, form tạo nhóm thu gọn, các tab học vụ/quản trị, hồ sơ và chat mobile. Màn tổng quan/hồ sơ và danh sách/chi tiết tài khoản ở 390 px không tràn ngang. Chế độ prefers-reduced-motion trả animationName=none. Không ghi nhận page error trong các lượt này.

Luồng quản trị được thao tác thật trên Test: từ chối khoảng ngày đảo; lọc tài khoản học thuật có hai vai trò nhưng chỉ một hàng; đóng bộ lọc giữ chip; xác nhận rồi lưu/khôi phục quyền; mô phỏng một phiên sửa trước làm UI nhận 409, không ghi đè và tải lại đúng dữ liệu. Không thay quyền tài khoản Dev để kiểm tra giao diện. Các kiểm tra bảo vệ quản trị viên cuối cùng có ca unit; SQL integration kiểm khóa/thu hồi phiên và version. Đổi trạng thái lọc phản hồi sang tập dưới ngưỡng chặn toàn bộ điều khiển/bảng số liệu bị bảo vệ.

Artifact ở output/playwright và dữ liệu/tài khoản Test không vào Git. Không suy ra việc đã deploy production, gửi Gmail thật hay kiểm thử mọi môi trường từ các kết quả trên.

## Danh mục học vụ — 21/11/2026

Đã tách danh sách, chi tiết và form học kỳ/học phần; bổ sung lọc cơ bản/nâng cao, paging, ngoại lệ thời gian/trùng/version/khóa/xóa. Hợp đồng và kiểm chứng hiện hành: [33 — Quản lý học kỳ/học phần](33_academic_catalog_management.md).

## Đồng bộ các vai trò — 21/11/2026

Bố cục học vụ, nhiệm vụ, chuyên gia, quản trị và thông báo đã đồng bộ cho bốn role; hợp đồng thông báo và kiểm chứng hiện hành tại [34 — Giao diện tất cả vai trò](34_all_role_interface_consistency.md).
