# 35 — Rà soát mức phù hợp với Project Design và giữ ReactJS/Node.js

**Đường dẫn hiện hành 21/11/2026:** Website dùng /project-design/{vai-tro}/{man-chinh}/{man-con}; bốn vai trò có không gian riêng. /lam-viec là hợp đồng nội bộ/alias cũ. [Bản đồ URL, tương thích và kiểm chứng](36_role_based_web_routes.md).

Ngày 21/11/2026. [IMPLEMENTED] Theo yêu cầu chủ dự án: giữ **ReactJS frontend + Node.js backend**, rà kỹ và điều chỉnh/bỏ các phần tham khảo không phù hợp. Nguồn chức năng vẫn là [Word](31_user_functional_requirements_source.md), [nghiệp vụ hiện hành](30_role_workflows_implementation.md) và [giao diện các vai trò](34_all_role_interface_consistency.md).

## Nguyên tắc áp dụng

Frontend tiếp tục React/Vite/TypeScript tại frontend/, backend JavaScript ES Modules/Express tại backend/. Đã đối chiếu package và lệnh build thực tế; không đổi framework hoặc thêm runtime ASP.NET. Chỉ lấy ý tưởng bố cục, danh sách và bộ lọc từ Shopping; không đưa nghiệp vụ giỏ hàng, sản phẩm cửa hàng, thanh toán hay quản lý đơn hàng vào Project Design.

Các file thiết kế .NET cũ là lịch sử có ghi nhãn, không phải hướng dẫn triển khai mới. Giữ bốn role hiện có, SQL Server Dev/Test riêng, học vụ/chấm điểm và anonymous aggregate-only. Không bỏ chức năng gốc chỉ vì khác bố cục tham khảo.

## Những điểm đã điều chỉnh hoặc bỏ bớt

| Điểm chưa phù hợp | Cách xử lý |
|---|---|
| Chuyên gia không có student vẫn thấy “Yêu cầu tôi gửi” | Hộp gửi chỉ hiện khi có student; hộp nhận khi có expert. Người có cả hai giữ cả hai, đổi hộp đặt lại điều kiện lọc và trang |
| Giảng viên thuần đi vào danh sách yêu cầu cá nhân rỗng | Bỏ menu hộp yêu cầu cá nhân; link trực tiếp hướng tới ý kiến đã chia sẻ trong hồ sơ nhóm phụ trách. Không tải inbox không dùng |
| Chuyên gia thuần có nút tìm người để tạo yêu cầu như sinh viên | Thay bằng lối vào hồ sơ tiếp nhận; phần mô tả nói rõ đang nhận yêu cầu. Sinh viên vẫn có luồng tìm/chọn chuyên gia để gửi |
| Học phần đã khóa/kết thúc vẫn mở form giao mốc và sửa đề tài | Dùng planningOpen/lý do từ server theo đúng gate ghi hiện có; bỏ mục giao mốc mới, ẩn thêm/sửa đề tài, giữ danh sách để đọc |
| Đề tài đã duyệt vẫn có nút xóa; đề tài đang bình chọn chỉ lỗi sau khi bấm | Server trả canEdit/canDelete và lý do; UI chỉ hiện hành động phù hợp, giữ dòng giải thích khi không được xóa |
| Enrollment còn tồn tại sau khi role tương ứng bị thu hồi | GET /courses chỉ tính enrollment có role toàn cục hợp lệ; admin vẫn được danh mục quản trị theo quyền hiện có |
| Danh sách học phần một vai trò vẫn có bộ lọc “Vai trò của tôi” | Chỉ hiện khi thực có nhiều vai trò ghi danh trong dữ liệu. LocalCollection bỏ điều kiện của trường lọc không còn hiển thị |
| Mở lĩnh vực chuyên môn vẫn tải danh sách tài khoản/học phần/ghi danh | Chỉ gọi API liên quan tới phần đang mở, giảm dữ liệu và thao tác không cần thiết |

Không áp một điều kiện khóa chung cho mọi việc cuối kỳ: phản hồi/chấm điểm vẫn theo gate assessment riêng hiện có. Bản ghi, mã học phần, hồ sơ nhóm, phản hồi và điểm cũ được giữ nguyên. Không đổi tỷ trọng mặc định, công thức điểm hoặc quota thành quy định mới.

## API và quyền

- GET /api/v1/academic/courses/:id: course bổ sung planningOpen và planningBlockReason. Quyết định theo active, ends_at và SYSUTCDATETIME của server; UI không lấy đồng hồ máy người dùng làm thẩm quyền.
- GET /api/v1/academic/courses/:id/topics: thêm planningOpen/planningBlockReason; từng đề tài có canEdit, canDelete, editBlockReason, deleteBlockReason. Chỉnh sửa cần giảng viên phụ trách, kế hoạch đang mở và chưa có nhóm được duyệt. Xóa còn phải không có bình chọn Open đang dùng đề tài.
- GET /api/v1/courses: metadata học phần và roles vẫn cùng dạng; phạm vi học vụ loại enrollment không còn role hợp lệ. Ngoại lệ admin đọc danh mục cấu hình vẫn được giữ.
- Các endpoint POST/PATCH/DELETE tiếp tục kiểm quyền, state, thời gian/version tại server. Metadata hỗ trợ giao diện, không thay thế kiểm tra khi gửi lệnh. Nếu trạng thái đổi sau khi tải, server vẫn chặn.
- Không thêm/sửa migration 001–012. Không thay endpoint góp ý/điểm hoặc xóa dữ liệu để đơn giản giao diện. Hồ sơ góp ý theo ownership/phân công/học phần và giới hạn anonymous vẫn giữ.

## Mã và kiểm chứng

Mã chính: [quy tắc hiển thị hộp yêu cầu](../frontend/src/workspace/workspace-policy.ts), [giao diện chuyên gia](../frontend/src/workspace/experts.tsx), [học vụ](../frontend/src/workspace/academics.tsx), [quyền học phần](../backend/src/academics/service.js), [metadata đề tài](../backend/src/academics/topics.js), [danh sách học phần](../backend/src/groups/routes.js), [SQL regression mới](../backend/test/integration/project-fit.test.js).

Kiểm chứng local 21/11/2026:

- Build React/Node/MCP và check đạt: frontend 18/18, backend 21/21, SQL integration 72/72. MCP smoke 11 tool, 2 prompt, 90 resource; review 84 file, 0 lỗi và 0 cảnh báo.
- Ba kiểm tra SQL mới: giảng viên thuần và role đã thu hồi; kế hoạch khóa/kết thúc theo giờ server; đề tài đã duyệt/đang bình chọn. Lệnh ghi vẫn bị server từ chối đúng điều kiện.
- Chrome/Test: 18 xác nhận với sinh viên, giảng viên thuần, chuyên gia thuần, tài khoản student+expert và admin. Kiểm menu, hộp yêu cầu, điều kiện lọc khi đổi hộp, thao tác đề tài, học phần kết thúc, tải dữ liệu đúng phần và mobile 390 px. Không có page error hoặc lỗi API máy chủ trong các lượt này.
- Fixture riêng trong Test, artifact ở output/playwright; không thay quyền/dữ liệu tài khoản Dev và không chạy mailer/scheduler cho preview Test.

Kết quả là kiểm chứng local; không suy ra đã triển khai production hoặc kiểm thử Gmail thật.
