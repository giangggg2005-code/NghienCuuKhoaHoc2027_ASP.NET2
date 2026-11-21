# 29 — Yêu cầu chức năng theo từng vai trò

**Chat và AI bình chọn 21/11/2026:** Giao diện theo ảnh mẫu, hội thoại/bảng tin, bốn loại bình chọn và trợ lý phân loại cục bộ; schema đến 017. [Luồng, quyền, API và kiểm chứng](39_group_chat_and_ai_polls.md).

> **Hiện hành 19/11/2026:** Baseline role 17/11 được thay ở các điểm khác nhau bởi Word Pxxx tại docs/30–31: bầu trưởng nhóm, học kỳ, admin rubric, điểm cá nhân, video trực tiếp và cohort cuối kỳ. Xem [30 — Triển khai theo Word](30_role_workflows_implementation.md) và [31 — Nguồn yêu cầu](31_user_functional_requirements_source.md). Baseline có ngày cũ phía dưới giữ để truy vết lịch sử.

**Ngày soạn:** 17/11/2026 — Asia/Saigon.

**Dự án:** Hệ thống hỗ trợ quản lý và đánh giá quá trình thực hiện dự án trong học phần Project Design tại UEF.

**Mục đích:** dùng làm đặc tả chức năng, phân quyền, thiết kế giao diện và tiêu chí nghiệm thu theo từng nhóm người dùng.

## 1. Căn cứ và cách đọc

Nguồn: [yêu cầu nghiệp vụ gốc](01_requirements.md), [form nâng cấp được cung cấp](25_enhancement_request.md), [thiết kế nâng cấp](27_enhancement_business_and_data_design.md), [bản triển khai thực tế](28_enhancement_implementation_and_operations.md) và source ReactJS/Node.js hiện tại.

Tài liệu này tổ chức lại yêu cầu theo vai trò. Các dòng C xác nhận luồng chức năng hiện có, không khẳng định mọi tổ hợp quyền/trạng thái đã được kiểm thử đầy đủ. Nó không biến những module còn ở thiết kế thành chức năng đã hoàn thành, và không coi các đề xuất là quy định đào tạo chính thức của UEF.

| Ký hiệu | Ý nghĩa |
|---|---|
| C | Có trong bản local với API/dữ liệu thật và giao diện tương ứng |
| MP | Có một phần; ghi rõ phần API, giao diện hoặc nghiệp vụ còn thiếu |
| TK | Yêu cầu thuộc baseline/đề xuất thiết kế, chưa có luồng backend hoàn chỉnh |
| CX | Chính sách hoặc phạm vi cần chủ nghiệp vụ xác nhận trước khi triển khai |

Các mã FR-COM, FR-SV, FR-TN, FR-GV, FR-CG, FR-AD, FR-KS, FR-PB là mã của đặc tả theo vai trò; không thay mã FR-001…020 hoặc ENH-01…08 trong tài liệu 01. Trạng thái C mô tả bản local, không phải chứng nhận đã triển khai production. Bằng chứng kiểm tra ứng dụng đang được tham chiếu từ tài liệu 28; tác vụ soạn tài liệu này không thay thế kiểm thử ứng dụng.

## 2. Danh mục vai trò và phạm vi

| Vai trò/ngữ cảnh | Mã trong hệ thống | Phạm vi được phép |
|---|---|---|
| Sinh viên | student | Dữ liệu của mình; nhóm thuộc học phần được ghi danh và có membership hợp lệ |
| Trưởng nhóm | student + isLeader theo membership | Có thêm quyền điều phối trong đúng nhóm đang làm trưởng nhóm |
| Giảng viên phụ trách | lecturer + enrollment giảng viên | Các nhóm và tài nguyên được phép trong học phần mình được phân công |
| Chuyên gia | expert | Hồ sơ của mình và yêu cầu góp ý được gửi đích danh cho mình |
| Quản trị viên | admin | Tài khoản, vai trò, học phần/ghi danh, danh mục chuyên môn và cấu hình được cấp |
| Người trả lời khảo sát/khách | Không bắt buộc có role | Biểu mẫu đang mở theo liên kết và chế độ truy cập của khảo sát |
| Người phản biện học thuật | Reviewer trong baseline; chưa có role tương ứng trong backend local | Theo thiết kế: chỉ nội dung được phân công và quyền nhận xét được cấp |

Một người có thể có nhiều role hệ thống. Trưởng nhóm không phải role toàn cục. Role lecturer không tự cấp role expert; admin không tự có quyền đọc nội dung riêng của sinh viên. Quyền thực tế là kết quả kết hợp **role + enrollment/membership/assignment + ownership + trạng thái tài nguyên**.

**Phân biệt chấm điểm và góp ý:** trong baseline, giảng viên phụ trách thực hiện chấm/chốt/công bố điểm theo thẩm quyền được duyệt. Chuyên gia cung cấp góp ý, trả lời câu hỏi hoặc phỏng vấn. Reviewer chỉ nhận xét nội dung được giao; không mặc định chấm/chốt/công bố điểm. Nhãn evaluator/“Người chấm” trong UI kit cũ chưa phải role đăng nhập của backend hiện tại.

## 3. Chức năng dùng chung cho tài khoản đăng nhập

| Mã | Chức năng | Yêu cầu và kết quả | Hiện trạng |
|---|---|---|---|
| FR-COM-01 | Đăng nhập/đăng xuất | Xác thực email/mật khẩu, kiểm tài khoản hoạt động, tạo/hủy phiên; trả lỗi chung khi thông tin không hợp lệ | C |
| FR-COM-02 | Xem thông tin phiên và khu vực chức năng | Hiện đúng tên, email, role và các menu tương ứng; không suy quyền chỉ từ menu hoặc URL | C |
| FR-COM-03 | Thông báo trong ứng dụng | Chỉ xem thông báo của mình, đánh dấu đã đọc và mở tài nguyên liên quan theo quyền hiện hành | C |
| FR-COM-04 | Tải lên/tải xuống tệp được phép | Kiểm định dạng, dung lượng, quét an toàn và quyền đối với nội dung; chỉ tệp Clean được tải/đính kèm | C cho chat, request, task, ảnh chuyên gia |
| FR-COM-05 | Tìm kiếm, lọc và phân trang | Các danh sách nhạy cảm được lọc theo scope ở server; kết quả và tổng số phải lấy từ dữ liệu thật | C theo từng endpoint hiện có |
| FR-COM-06 | Kiểm tra trạng thái và phiên bản | Mutation có version phải chặn bản cũ bằng 409; lỗi không được tự ghi đè dữ liệu mới | C cho request/task và các command đã đặc tả |
| FR-COM-07 | Xem lịch sử xử lý | Hiển thị người thực hiện, hành động, thời điểm và ghi chú của request/task mình có quyền xem | C |
| FR-COM-08 | Đổi mật khẩu/khôi phục truy cập | Có quy trình xác minh được duyệt, không trả mật khẩu cũ hoặc ghi mật khẩu thô vào log | TK/CX; chưa có luồng web |
| FR-COM-09 | Cập nhật hồ sơ cá nhân chung | Người dùng chỉ sửa thông tin cá nhân được phép, không sửa role qua profile | MP; expert sửa được hồ sơ chuyên gia, chưa có màn profile chung cho mọi role |

Đăng ký công khai chỉ tạo student. SSO, email/SMS và khôi phục mật khẩu qua kênh ngoài chưa nằm trong chức năng local đã có.

## 4. Vai trò Sinh viên

### 4.1. Mục tiêu và điều kiện

Sinh viên theo dõi việc của mình, phối hợp với nhóm, thu thập khảo sát và nhận góp ý chuyên môn. Muốn tạo/tham gia nhóm trong một học phần, sinh viên phải được ghi danh hợp lệ vào học phần đó.

| Mã | Chức năng | Yêu cầu và giới hạn | Hiện trạng |
|---|---|---|---|
| FR-SV-01 | Đăng ký tài khoản | Nhập tên, email, mật khẩu hợp lệ; hệ thống chỉ cấp student, không nhận role cao từ input | C |
| FR-SV-02 | Xem tổng quan cá nhân | Hiện số nhiệm vụ của mình, việc quá hạn/chờ duyệt, khảo sát và phản hồi của mình từ dữ liệu thật | C trong phạm vi module đã triển khai |
| FR-SV-03 | Xem học phần và nhóm | Chỉ xem học phần đã ghi danh và nhóm thuộc phạm vi được phép; không liệt kê nhóm riêng của người khác | C |
| FR-SV-04 | Tạo/tham gia nhóm | Tạo Draft và trở thành trưởng nhóm; nhận/từ chối lời mời; kiểm một nhóm hiệu lực/học phần và sức chứa | C |
| FR-SV-05 | Xem thành viên/rời nhóm | Xem danh sách nhóm mình; rời nhóm khi không vi phạm số lượng và đã bàn giao nhiệm vụ; leader phải chuyển quyền trước | C |
| FR-SV-06 | Xem Việc của tôi | Liệt kê nhiệm vụ được giao, trạng thái, ưu tiên, hạn và tình trạng quá hạn; mở chi tiết theo quyền | C |
| FR-SV-07 | Tiếp nhận và cập nhật tiến độ | Chỉ assignee cập nhật phần mình sau khi tiếp nhận; tiến độ nằm trong 0–100, kiểm version và trạng thái | C |
| FR-SV-08 | Nộp kết quả nhiệm vụ | Nhập kết quả, gắn tệp hợp lệ và gửi trưởng nhóm; nộp kết quả/đạt 100% chưa đồng nghĩa được duyệt hoàn thành | C |
| FR-SV-09 | Trao đổi trong nhiệm vụ | Nhận xét và xem lịch sử task thuộc phạm vi nhóm; không đọc hoặc bình luận task nháp của leader | C |
| FR-SV-10 | Chat giữa thành viên | Mở Tin nhắn nhóm, chọn nhóm, gửi/nhận realtime, gửi tệp, xem tin mới/tin chưa đọc và lịch sử đã lưu | C |
| FR-SV-11 | Tìm lịch sử chat | Tìm từ khóa ở server, lọc người gửi/khoảng thời gian, phân trang và mở ngữ cảnh; không tìm chéo nhóm ngoài quyền | C |
| FR-SV-12 | Tham gia bình chọn | Xem và bỏ phiếu trong nhóm; chọn một/nhiều theo cấu hình; chỉ đổi phiếu khi chính sách cho phép và chưa khóa/hết hạn | C |
| FR-SV-13 | Tạo biểu mẫu khảo sát người dùng | Tạo nháp, sửa/nhân bản/xem trước; 7 loại câu hỏi, bắt buộc, thứ tự, phương án và điều kiện theo câu trước | C |
| FR-SV-14 | Thiết lập và phát hành khảo sát | Chọn Public/Authenticated, ẩn danh/có định danh, thời gian, chống trùng; owner phát hành/tạm dừng/đóng/xóa mềm | C |
| FR-SV-15 | Chia sẻ khảo sát bên ngoài | Lấy/sao chép liên kết biểu mẫu để người dùng bên ngoài trả lời theo quyền truy cập | C; chưa có xuất biểu mẫu PDF/QR |
| FR-SV-16 | Báo cáo thống kê khảo sát | Xem số phản hồi, biểu đồ, bộ lọc thời gian/trạng thái; không tự suy số người hoặc tỷ lệ khi thiếu dữ liệu | C cho khảo sát mình sở hữu |
| FR-SV-17 | Xem/xuất dữ liệu khảo sát | Xuất CSV theo quyền; anonymous chỉ aggregate, không có danh sách/câu trả lời từng người; identified chỉ đọc/xuất khi được cấp scope | C; Excel/PDF chưa triển khai |
| FR-SV-18 | Tìm và chọn chuyên gia | Chọn lĩnh vực, tìm danh sách người có role expert, hồ sơ hoạt động và đang tiếp nhận; xem hồ sơ rồi chọn người cần góp ý | C |
| FR-SV-19 | Soạn/gửi yêu cầu góp ý | Nhập nội dung, mục tiêu, lĩnh vực, chuyên gia, hình thức Questions/Written/Video, hạn mong muốn và tệp; lưu nháp trước khi gửi | C |
| FR-SV-20 | Bổ sung/hủy yêu cầu | Sửa Draft hoặc bổ sung khi được yêu cầu; không tự đổi chuyên gia/lĩnh vực/hình thức trong vòng bổ sung; hủy theo trạng thái/lý do | C |
| FR-SV-21 | Hẹn phỏng vấn và xem kết quả | Đề xuất/xác nhận/đổi/hủy lịch theo quyền, mở link họp, xem phản hồi chính thức và lịch sử; không đọc nháp phản hồi chuyên gia | C; phòng video tích hợp trực tiếp chưa có |
| FR-SV-22 | Theo dõi kế hoạch và báo cáo học phần | Xem kế hoạch/mốc, báo cáo định kỳ và phản hồi giảng viên của nhóm; chỉ đọc bản đã nộp | TK; UI kit có màn demo |
| FR-SV-23 | Xem kết quả học phần | Xem G nhóm và I/C của mình khi đủ quyền và đã công bố; không xem điểm chưa công bố hoặc điểm cá nhân người khác | TK |
| FR-SV-24 | Đánh giá đóng góp đồng đẳng | Gửi đánh giá thành viên trong vòng được mở, không tự chấm/không trùng; xem kết quả của mình theo chính sách công bố | TK/CX |

### 4.2. Cấu trúc mục Khảo sát theo yêu cầu người dùng

Mục **Khảo sát** của sinh viên cần có hai chức năng con:

1. **Khảo sát người dùng:** quản lý biểu mẫu/chia sẻ bên ngoài và xem báo cáo thống kê tổng hợp, tương ứng FR-SV-13…17.
2. **Đánh giá và góp ý chuyên gia:** chọn lĩnh vực/chuyên gia, tạo nội dung cần góp ý/phỏng vấn và xem kết quả, tương ứng FR-SV-18…21.

**Tình trạng giao diện: MP.** Các luồng API/SQL tương ứng đã có; hiện frontend vẫn đặt Khảo sát, Chuyên gia và Yêu cầu góp ý thành các menu riêng, chưa gom đúng hai mục con trên. Đây là yêu cầu tổ chức giao diện cần làm tiếp, không được ghi là đã hoàn thành.

### 4.3. Quyền bị giới hạn

- Sinh viên thường không tạo/khóa/chốt poll và không phân công/duyệt kết quả task thay leader.
- Không đọc chat, file, task hoặc thống kê ngoài scope; không tự gia nhập chỉ bằng cách sửa URL.
- Không tự nhận role expert/lecturer/admin hoặc tự ghi danh vào học phần.
- Kết quả góp ý chuyên gia hiện thuộc student owner của request; thành viên cùng nhóm hoặc leader không tự được đọc request cá nhân của người khác.

## 5. Vai trò Trưởng nhóm

### 5.1. Mục tiêu và phạm vi

Trưởng nhóm là một sinh viên có quyền điều phối trong một nhóm cụ thể. Người đó vẫn chịu mọi ràng buộc của sinh viên, khảo sát do mình sở hữu và nhiệm vụ được giao cho chính mình.

| Mã | Chức năng | Yêu cầu và giới hạn | Hiện trạng |
|---|---|---|---|
| FR-TN-01 | Quản lý thông tin nhóm | Sửa tên/mô tả của đúng nhóm đang làm leader, khi trạng thái cho phép | C |
| FR-TN-02 | Mời thành viên | Mời email sinh viên còn hoạt động và được ghi danh cùng học phần; lời mời không tự tạo membership | C |
| FR-TN-03 | Quản lý thành viên và chuyển trưởng nhóm | Loại thành viên/chuyển leader theo điều kiện; không làm Active dưới 3; yêu cầu bàn giao nhiệm vụ còn mở | C |
| FR-TN-04 | Tạo bình chọn | Nhập chủ đề, phương án, lịch mở/đóng, chọn một/nhiều, chính sách đổi phiếu và hiển thị kết quả | C |
| FR-TN-05 | Khóa bình chọn thủ công | Kết thúc trước hạn hoặc theo nhu cầu, lưu snapshot cuối; từ chối thay phiếu sau khóa | C; hết hạn còn được server tự khóa |
| FR-TN-06 | Chốt quyết định | Chỉ chốt khi đã khóa và có một phương án thắng; hòa/không có phiếu phải thảo luận hoặc tạo poll mới | C |
| FR-TN-07 | Lập nhiệm vụ từ quyết định | Chọn người nhận và lập một/nhiều task trong bước xác nhận; decision và task phải ghi cùng transaction | C |
| FR-TN-08 | Tạo/phân công nhiệm vụ trực tiếp | Tạo nháp hoặc giao task, mô tả, ưu tiên, ngày/hạn, tệp và một/nhiều assignee là thành viên hiện tại | C |
| FR-TN-09 | Theo dõi và điều chỉnh nhiệm vụ | Sửa thông tin/phân công khi trạng thái cho phép; không tự sửa phần tiến độ của assignee khác | C |
| FR-TN-10 | Duyệt kết quả nhiệm vụ | Khi mọi assignee đã nộp: duyệt Completed hoặc trả sửa có lý do; hủy theo trạng thái/lý do và giữ lịch sử | C |
| FR-TN-11 | Quản lý kế hoạch và mốc học phần | Lập/sửa mục tiêu, lịch và mốc của nhóm theo trạng thái được phép | TK |
| FR-TN-12 | Đại diện nộp báo cáo học phần | Soạn Draft, gắn minh chứng, nộp theo kỳ; khi cần sửa phải tạo version mới, không ghi đè bản Submitted | TK |

**Quy tắc quan trọng:** khóa poll chỉ khóa phiếu/kết quả. Nhiệm vụ chỉ xuất hiện sau khi leader **chốt quyết định và nhập phân công** thành công. Không tự suy người nhận từ lựa chọn bỏ phiếu. Khi leader cũng là assignee, người đó chỉ cập nhật tiến độ phần được giao cho mình.

## 6. Vai trò Giảng viên phụ trách học phần

### 6.1. Mục tiêu và phạm vi

Giảng viên giám sát dự án và chịu trách nhiệm học thuật trong học phần được phân công. Chỉ có role lecturer mà chưa có enrollment giảng viên không đủ để truy cập một học phần bất kỳ.

| Mã | Chức năng | Yêu cầu và giới hạn | Hiện trạng |
|---|---|---|---|
| FR-GV-01 | Xem học phần phụ trách | Hiển thị học phần và các nhóm thuộc phân công hợp lệ | MP: API và danh sách nhóm có, chưa có dashboard học phần riêng đầy đủ |
| FR-GV-02 | Xem nhóm/thành viên | Xem thông tin và danh sách thành viên trong học phần; không tự trở thành member nhóm | C |
| FR-GV-03 | Duyệt nhóm chính thức | Chỉ kích hoạt Draft hợp lệ có 3–5 thành viên; một membership hiệu lực/học phần | C |
| FR-GV-04 | Giám sát nhiệm vụ | Đọc nhiệm vụ đã giao, assignee, tiến độ/kết quả và lịch sử trong scope; không tự ghi progress thay thành viên | C, không bao gồm task nháp riêng của leader |
| FR-GV-05 | Theo dõi khảo sát gắn nhóm | Đọc dữ liệu/aggregate/export theo scope và chế độ riêng tư; không sửa khảo sát của student owner | MP: API có quyền đọc, chưa có màn tổng hợp khảo sát theo học phần |
| FR-GV-06 | Quản lý/giao đề tài | Tạo, công bố và giao đề tài cho nhóm Active cùng học phần, kiểm quota/chính sách đã duyệt | TK/CX |
| FR-GV-07 | Theo dõi kế hoạch và mốc | Xem tiến độ theo kế hoạch, nhận diện chậm hạn và yêu cầu nhóm điều chỉnh | TK |
| FR-GV-08 | Thiết lập kỳ báo cáo | Đặt nội dung, thời gian và chính sách nộp; không âm thầm đổi hạn hồi tố của bản đã nộp | TK/CX |
| FR-GV-09 | Nhận xét/duyệt báo cáo | Nhận xét đúng report version, yêu cầu bổ sung có lý do hoặc duyệt theo trạng thái; giữ bản nộp cũ | TK |
| FR-GV-10 | Quản lý rubric | Tạo/sửa Draft, quản lý tiêu chí/trọng số được duyệt; rubric đã Active/được dùng sửa bằng version mới | TK/CX |
| FR-GV-11 | Chấm/chốt/công bố học phần | Chấm đủ tiêu chí trong scope, khóa bản chốt, công bố theo thẩm quyền; sửa sau công bố bằng revision có lý do | TK/CX |
| FR-GV-12 | Quản lý đánh giá đóng góp | Mở/đóng vòng, duyệt và công bố C theo chế độ được duyệt | TK/CX |
| FR-GV-13 | Phân công người phản biện | Chỉ giao đúng nhóm/nội dung, quy định thời hạn và quyền comment; thu hồi được scope khi kết thúc | TK |
| FR-GV-14 | Lưu trữ/điều chỉnh nhóm ngoại lệ | Kiểm tác động báo cáo/điểm/thành viên và lưu lý do; không xóa mất lịch sử | TK/CX; hiện mới có activate, chưa có luồng archive/ngoại lệ đầy đủ |

Giảng viên không mặc định được vào chat nội bộ hoặc bỏ phiếu của sinh viên. Muốn hoạt động như chuyên gia phải được admin cấp expert và có hồ sơ tiếp nhận phù hợp. Không tự dùng kết quả góp ý chuyên gia làm điểm học phần.

## 7. Vai trò Chuyên gia

### 7.1. Mục tiêu và điều kiện

Chuyên gia hỗ trợ sinh viên về chuyên môn theo lĩnh vực. Chuyên gia có thể là giảng viên hoặc người được chủ dự án cho phép; quyền xử lý yêu cầu phụ thuộc role expert và đúng expert_id, không phụ thuộc nhãn nghề nghiệp tự nhập.

| Mã | Chức năng | Yêu cầu và giới hạn | Hiện trạng |
|---|---|---|---|
| FR-CG-01 | Hoàn thiện hồ sơ chuyên gia | Tên, chức danh, đơn vị, giới thiệu, kinh nghiệm, thời gian tiếp nhận và ảnh hợp lệ | C |
| FR-CG-02 | Đăng ký lĩnh vực chuyên môn | Chọn một/nhiều lĩnh vực trong danh mục đang dùng; không tự sửa danh mục chung | C |
| FR-CG-03 | Bật/tắt tiếp nhận yêu cầu mới | Quản lý accepting; việc này không thay quyền admin bật/tắt hồ sơ hoặc role | C |
| FR-CG-04 | Xem hộp yêu cầu được gửi | Tìm/lọc yêu cầu gửi đúng mình; không đọc Draft chưa được sinh viên gửi hoặc yêu cầu giao người khác | C |
| FR-CG-05 | Tiếp nhận/từ chối/bổ sung | Accept/start, từ chối hoặc yêu cầu thêm thông tin theo trạng thái; thao tác cần lý do phải có nội dung | C |
| FR-CG-06 | Trả lời theo câu hỏi | Soạn câu trả lời từng câu; phải đủ câu hỏi bắt buộc trước khi gửi chính thức | C |
| FR-CG-07 | Góp ý dạng bài viết | Soạn nội dung nhận xét, kết luận và khuyến nghị; có thể gắn tệp Clean | C |
| FR-CG-08 | Phỏng vấn video | Đề xuất/nhận xác nhận/đổi/hủy lịch; dùng link Meet/Teams/Zoom; ghi tổng kết buổi đã bắt đầu trước khi hoàn thành phản hồi Video | C theo lịch và link ngoài; gọi video tích hợp trực tiếp chưa có |
| FR-CG-09 | Lưu bản nháp riêng | Phản hồi và tệp nháp chỉ chuyên gia được xem; sinh viên chỉ nhận sau gửi chính thức | C |
| FR-CG-10 | Gửi kết quả chính thức | Kiểm nội dung, trạng thái và version; ghi Completed, lịch sử và thông báo; nội dung đã gửi chỉ đọc | C |
| FR-CG-11 | Theo dõi lịch sử xử lý | Xem tiến trình tiếp nhận, bổ sung, lịch hẹn và phản hồi của request mình phụ trách | C |

Chuyên gia không có quyền chốt/công bố điểm học phần, sửa task của nhóm hoặc đọc chat nội bộ chỉ nhờ role expert. Một người có cả lecturer và expert phải dùng đúng quyền của từng ngữ cảnh.

## 8. Vai trò Quản trị viên

### 8.1. Mục tiêu và phạm vi

Quản trị viên duy trì tài khoản và danh mục vận hành. Quyền quản trị ứng dụng không đồng nghĩa quyền học thuật, quyền xem nội dung riêng hoặc quyền quản trị SQL Server/hệ điều hành.

| Mã | Chức năng | Yêu cầu và giới hạn | Hiện trạng |
|---|---|---|---|
| FR-AD-01 | Tra cứu tài khoản | Tìm/phân trang tên, email, role và trạng thái; không xem mật khẩu thô | C |
| FR-AD-02 | Cấp/thu hồi role | Quản lý student, lecturer, expert, admin; một user có thể nhiều role; không cấp quyền từ form đăng ký công khai | C |
| FR-AD-03 | Khóa/mở tài khoản | Cập nhật active; giữ ít nhất một admin hoạt động; role thay đổi phải được server áp dụng và ngắt socket liên quan | C |
| FR-AD-04 | Tạo học phần | Tạo mã/tên học phần hợp lệ, chặn trùng | C |
| FR-AD-05 | Ghi danh và phân công giảng viên | Chọn tài khoản đang hoạt động có đúng role, gán enrollment student/lecturer, xem roster | C |
| FR-AD-06 | Sửa/đóng học phần, thu hồi ghi danh | Kiểm tác động membership/tài nguyên và thu hồi quyền theo phạm vi, giữ lịch sử | TK; chưa có endpoint quản trị đầy đủ |
| FR-AD-07 | Quản lý lĩnh vực chuyên môn | Thêm/sửa/ẩn/hiện danh mục; ẩn khỏi lựa chọn mới mà không xóa lịch sử yêu cầu cũ | C |
| FR-AD-08 | Quản lý trạng thái hồ sơ chuyên gia | Bật/tắt hồ sơ theo quyền; không tự sửa nội dung góp ý đã gửi hoặc tự coi mọi lecturer là expert | MP: API có, chưa có màn bật/tắt hồ sơ riêng đầy đủ |
| FR-AD-09 | Khởi tạo tài khoản từ giao diện quản trị | Tạo tài khoản theo quy trình được duyệt, giao mật khẩu an toàn và không hiển thị mật khẩu cũ | TK; hiện có đăng ký student và CLI tạo admin, chưa có màn admin tạo mọi loại tài khoản |
| FR-AD-10 | Tra cứu audit kỹ thuật | Xem metadata/log đã loại bí mật theo quyền; không coi audit là đường vòng đọc chat/response riêng | TK cho màn audit tập trung; backend đã ghi các audit nghiệp vụ hiện có |
| FR-AD-11 | Nhập danh sách và tích hợp SSO | Preview/kiểm trùng/đối soát khi import; SSO cần luồng xác thực và cấp quyền được chốt | TK/CX |
| FR-AD-12 | Hỗ trợ vận hành sao lưu/khôi phục | Có runbook và cấp quyền hạ tầng riêng; không có nút tùy ý phục hồi/xóa DB theo global role | TK/CX |

Admin có thể hỗ trợ tạo dữ liệu xem thử khi chủ dự án yêu cầu rõ ràng, nhưng không mặc định seed tài khoản/password hoặc dữ liệu học phần vào Dev mỗi lần chạy ứng dụng.

## 9. Người trả lời khảo sát/khách

Người trả lời có thể là khách bên ngoài hoặc tài khoản đã đăng nhập. Họ không cần biết cấu trúc nhóm/học phần nội bộ.

| Mã | Chức năng | Yêu cầu và giới hạn | Hiện trạng |
|---|---|---|---|
| FR-KS-01 | Mở liên kết biểu mẫu | Chỉ đọc biểu mẫu đang mở, đúng lịch, chưa bị xóa; yêu cầu đăng nhập khi access mode là Authenticated | C |
| FR-KS-02 | Xem mô tả và quyền riêng tư | Hiểu mục đích, loại dữ liệu được ghi nhận và điều kiện gửi phản hồi; có xác nhận đồng ý | C |
| FR-KS-03 | Trả lời câu hỏi | Hỗ trợ đúng loại câu hỏi, bắt buộc/điều kiện/thang/ngày; báo lỗi và giữ dữ liệu đang nhập khi thao tác thất bại | C |
| FR-KS-04 | Gửi và nhận xác nhận | Kiểm thời hạn/chống trùng ở server, lưu nguyên tử; retry hợp lệ không tạo bản trùng, receipt không chứa responseId cho anonymous | C |
| FR-KS-05 | Giới hạn dữ liệu được xem | Không có quyền xem đáp án của người khác, thống kê quản trị, chat, hồ sơ nhóm hoặc file private | C |

Browser duplicate restriction chỉ là best effort. Account restriction yêu cầu đăng nhập. Không hứa một người dùng nhiều trình duyệt/thiết bị luôn được nhận diện là một người. Survey upload/file question hiện chưa được hỗ trợ.

## 10. Người phản biện học thuật và nhiệm vụ “người chấm”

### 10.1. Reviewer theo baseline — chưa triển khai backend

| Mã | Chức năng dự kiến | Quyền và giới hạn | Hiện trạng |
|---|---|---|---|
| FR-PB-01 | Xem danh sách nội dung được giao | Chỉ nhóm/đề tài/báo cáo có assignment còn hiệu lực; không tự xem cả học phần | TK |
| FR-PB-02 | Đọc kế hoạch/task/report/file được chỉ định | Chỉ phần cần phản biện, file Clean; không tự nhận quyền điểm hoặc survey raw | TK |
| FR-PB-03 | Gửi nhận xét phản biện | Append Comment gắn đúng report version; không đổi trạng thái duyệt báo cáo | TK |
| FR-PB-04 | Kết thúc/thu hồi phân công | Assignment hết hiệu lực thì mất quyền tương ứng; giữ lịch sử đã có | TK |

### 10.2. Quan hệ với giảng viên và chuyên gia

- **Giảng viên phụ trách:** chịu trách nhiệm học thuật của học phần; chấm/chốt/công bố theo thiết kế và thẩm quyền được duyệt.
- **Chuyên gia:** nhận yêu cầu góp ý do sinh viên gửi; ba hình thức Questions/Written/Video, không tự có quyền điểm học phần.
- **Reviewer:** phản biện nội dung được chỉ định, không mặc định được chấm điểm.
- **Người chấm:** là nhiệm vụ học thuật. Nếu cần một role chấm độc lập với giảng viên phụ trách, phải xác nhận phạm vi nhập điểm, chốt và công bố trước khi thêm role/assignment mới. Không đồng nhất role này với expert hoặc tự dùng evaluator trong gallery làm quyền server.

## 11. Ma trận quyền các chức năng đã triển khai

Bảng áp dụng cho tài khoản chỉ có vai trò được nêu; người có nhiều role vẫn phải đáp ứng điều kiện scope của từng hành động.

| Hành động | Sinh viên thường | Trưởng nhóm | Giảng viên phụ trách | Chuyên gia | Admin | Khách |
|---|---|---|---|---|---|---|
| Xem/sửa thông tin tài khoản, cấp role | Xem phiên mình | Như student | Xem phiên mình | Hồ sơ expert mình | Quản trị account/role | Đăng ký student |
| Duyệt nhóm Active | Không | Không | Có, đúng học phần, 3–5 người | Không | Không mặc định | Không |
| Mời/chuyển leader/quản lý thành viên | Nhận lời mời mình, rời theo điều kiện | Có, nhóm mình | Chỉ xem trong scope hiện có | Không | Không mặc định | Không |
| Đọc/gửi/tìm chat | Nhóm mình | Nhóm mình | Không mặc định | Không mặc định | Không mặc định | Không |
| Tạo/khóa/chốt poll | Không | Có, nhóm mình | Không mặc định | Không | Không | Không |
| Bỏ phiếu | Có, nhóm mình trong hạn | Có, theo cùng chính sách | Không mặc định | Không | Không | Không |
| Tạo/giao/duyệt task | Không | Có, nhóm mình | Đọc task được phép | Không | Không | Không |
| Cập nhật/nộp phần việc | Chỉ task được giao cho mình | Chỉ khi cũng là assignee | Không thay sinh viên | Không | Không | Không |
| Tạo/sửa/phát hành survey của mình | Có | Có, không thêm quyền với survey người khác | API cho owner; không mặc định sửa survey của sinh viên | API không chặn owner theo role; chưa có workflow riêng cho expert | API không chặn owner theo role; không có bypass dữ liệu người khác | Không |
| Xem thống kê survey | Của mình | Của mình | Survey gắn nhóm thuộc học phần phụ trách | Không mặc định với survey người khác | Không mặc định với survey người khác | Không |
| Đọc/xuất từng response anonymous | Không | Không | Không | Không | Không | Không |
| Đọc/xuất response identified | Owner trong scope | Chỉ khi là owner | Scope đọc hợp lệ của survey gắn nhóm | Không mặc định | Không mặc định | Không |
| Gửi yêu cầu góp ý | Có, request cá nhân | Có, như student | Cần thêm student nếu thực hiện như sinh viên | Không tự gửi cho chính mình; cần student để tạo request | Không mặc định | Không |
| Xem request/kết quả góp ý | Student owner | Chỉ request mình sở hữu | Không mặc định | Request gửi đúng mình sau khi student gửi | Không mặc định | Không |
| Gửi phản hồi chuyên gia | Không | Không | Cần thêm expert và đúng request | Có, request của mình | Không | Không |
| Tạo học phần/cấp enrollment/danh mục | Không | Không | Chỉ xem phần được phân công | Chỉ chọn danh mục có sẵn trong profile | Có | Không |

Ma trận không cấp role mới hoặc sửa API. Đặc biệt, API survey hiện dùng authenticated + ownership và scope giảng viên, không giới hạn mọi endpoint owner chỉ cho student; giao diện survey chủ yếu phục vụ luồng sinh viên theo form nâng cấp. Nếu cần giới hạn ai được tạo survey theo role/học phần, phải xác nhận chính sách rồi đồng bộ backend và UI.

## 12. Luồng liên vai trò cần nghiệm thu

### 12.1. Thảo luận → biểu quyết → phân công → duyệt

~~~mermaid
flowchart TD
    S["Thành viên chat và trao đổi"] --> P["Trưởng nhóm tạo bình chọn"]
    P --> V["Thành viên bỏ phiếu trong hạn"]
    V --> C["Trưởng nhóm khóa hoặc server khóa khi hết hạn"]
    C --> W{"Có phương án thắng duy nhất?"}
    W -->|Không| R["Thảo luận / tạo bình chọn mới"]
    R --> P
    W -->|Có| D["Trưởng nhóm chốt và nhập phân công"]
    D --> T["Transaction ghi quyết định + tasks + thông báo"]
    T --> M["Nhiệm vụ xuất hiện trong Việc của tôi"]
    M --> N["Assignee nhận việc, cập nhật và nộp kết quả"]
    N --> A{"Mọi assignee đã nộp?"}
    A -->|Chưa| N
    A -->|Rồi| L["Trưởng nhóm duyệt hoặc yêu cầu sửa"]
~~~

### 12.2. Tiêu chí chấp nhận

| Mã | Kịch bản | Kết quả bắt buộc |
|---|---|---|
| AC-ROLE-01 | Người đăng ký cố truyền admin/expert vào payload | Không cấp quyền cao; tài khoản đăng ký hợp lệ chỉ là student |
| AC-ROLE-02 | Nhóm 2 người hoặc 6 người xin Active; thành viên tham gia trùng học phần | Chặn theo quy tắc; không nới giới hạn vì là dữ liệu xem thử |
| AC-ROLE-03 | Hai sinh viên cùng nhóm mở hai phiên độc lập | Nhắn hai chiều, lưu lịch sử, tìm đúng scope; người ngoài không đọc/gửi/tìm được |
| AC-ROLE-04 | Student thường gọi API tạo/khóa/chốt poll | Bị chặn ở server, không chỉ ẩn nút trên giao diện |
| AC-ROLE-05 | Poll hết hạn/hòa/chưa có phiếu hoặc bị gửi lại command | Không nhận phiếu muộn; không tự chốt khi hòa; không tạo task trùng/ghi dữ liệu một phần |
| AC-ROLE-06 | Task có nhiều assignee; một người mới nộp hoặc tự đánh dấu 100% | Chưa Completed; chỉ leader duyệt sau khi đủ kết quả và đúng trạng thái |
| AC-ROLE-07 | Owner anonymous hoặc admin yêu cầu raw endpoint/CSV | Không trả raw; thống kê chi tiết bị bảo vệ theo ngưỡng. Tổng số phản hồi được hiển thị theo contract hiện có |
| AC-ROLE-08 | Chuyên gia đang soạn nháp phản hồi/file | Student chưa đọc/tải được; chỉ nhận bản chính thức; expert khác không mở được request |
| AC-ROLE-09 | Đặt/đổi lịch phỏng vấn | Bên nhận đề xuất xác nhận, chặn trùng lịch request khác, ghi tổng kết trước hoàn tất Video; link ngoài không giả làm phòng video tích hợp |
| AC-ROLE-10 | Thu hồi membership/enrollment/role hoặc khóa tài khoản | Quyền tương ứng bị server từ chối; inbox/task/chat không tiếp tục lộ dữ liệu ngoài scope |
| AC-ROLE-11 | Hai người/tab ghi cùng version hoặc double-click thao tác | Kiểm version/idempotency, không ghi đè hoặc tạo bản ghi trùng trái contract |
| AC-ROLE-12 | Giảng viên/admin mở dữ liệu học phần/request/chat ngoài scope | Không có quyền mặc định; không trả dữ liệu chỉ vì có global role cao |
| AC-ROLE-13 | Bản báo cáo/điểm học phần đã nộp/chốt/công bố cần sửa | Khi module học thuật được triển khai: sửa bằng quy trình version/revision được duyệt, không ghi đè lịch sử |

AC-ROLE-01…12 đối chiếu các module local trong tài liệu 28 và [bộ test tích hợp](../backend/test/integration/flows.test.js). AC-ROLE-13 thuộc module học thuật còn ở thiết kế, chưa được ghi nhận là đã có backend.

## 13. Menu chức năng theo vai trò

| Vai trò | Khu vực chính cần có |
|---|---|
| Sinh viên | Tổng quan; Nhóm dự án; Tin nhắn nhóm; Việc của tôi; Khảo sát với hai mục con; Thông báo; kế hoạch/báo cáo/kết quả khi module học thuật hoàn thành |
| Trưởng nhóm | Toàn bộ menu sinh viên; thêm hành động quản lý thành viên, tạo/khóa/chốt bình chọn, phân công và duyệt task trong nhóm |
| Giảng viên | Học phần phụ trách, nhóm/thành viên, duyệt nhóm, theo dõi task; đề tài/kế hoạch/báo cáo/rubric/đóng góp/kết quả theo phần còn phải triển khai |
| Chuyên gia | Hồ sơ chuyên gia, lĩnh vực/tiếp nhận, yêu cầu gửi đến, soạn phản hồi, lịch phỏng vấn, lịch sử và thông báo |
| Admin | Tài khoản/role/trạng thái, học phần/ghi danh, danh mục chuyên môn; màn audit/import/cấu hình bổ sung theo thiết kế |
| Người trả lời | Biểu mẫu theo liên kết, thông tin đồng ý, nhập/gửi và xác nhận |
| Reviewer | Danh sách phân công và nội dung cần nhận xét khi role/module này được triển khai |

Một người có nhiều role nhìn thấy các khu vực được cấp; không cần tạo tài khoản khác chỉ để người đó vừa dạy học phần vừa làm chuyên gia. Các tài khoản khác nhau dùng cho kiểm thử hai phía chat không thay quy tắc nhiều role của một người.

## 14. Truy vết với tài liệu hiện có

| Nhóm yêu cầu trong tài liệu này | Nguồn đối chiếu |
|---|---|
| FR-COM và tài khoản/enrollment | FR-001/002; ENH-01; auth và platform router |
| FR-SV-03…12, FR-TN-01…10, FR-GV-01…04 | FR-004/005/007; ENH-06…08; groups/collaboration/jobs |
| FR-SV-13…17, FR-KS | ENH-02/03; form 25 và surveys |
| FR-SV-18…21, FR-CG, FR-AD-07/08 | ENH-04/05; experts/files |
| Kế hoạch/báo cáo/học thuật của student, leader và lecturer | FR-003/006/008…013/016; các UC/UI/API baseline tương ứng còn ở thiết kế |
| FR-PB | UC-009, ma trận RBAC và ReviewerAssignments trong baseline |
| Vận hành/audit/backup còn thiếu | FR-017/018; tài liệu 11/12/14/17 |

Source chính: [auth](../backend/src/auth/routes.js), [nhóm/phạm vi](../backend/src/groups/access.js), [nhóm/thành viên](../backend/src/groups/routes.js), [chat](../backend/src/collaboration/chat.js), [poll](../backend/src/collaboration/polls.js), [task](../backend/src/collaboration/tasks.js), [survey](../backend/src/surveys/routes.js), [request chuyên gia](../backend/src/experts/requests.js), [profile/danh mục](../backend/src/experts/profiles.js), [quản trị](../backend/src/platform/router.js), [menu workspace](../frontend/src/workspace/Workspace.tsx).

## 15. Nội dung còn cần chốt

Các lựa chọn SQL Server dev/test, local auth, admin cấp expert, anonymous aggregate-only và cộng tác trong nhóm Project Design đã được chủ dự án xác nhận; không đặt lại thành câu hỏi mở.

| Nội dung | Phần đã rõ / phần còn cần xác nhận |
|---|---|
| Người chấm độc lập | Hiện chưa có role backend; cần quyết định có thêm hay không, ai nhập/chốt/công bố và scope assignment |
| Công thức/kết quả học phần | Giữ G/I/C riêng; trọng số, công thức tổng F và người duyệt chưa được tự coi là quy định UEF |
| Chính sách báo cáo/đóng góp | Hạn, xử lý nộp muộn, tiêu chí/rubric và cách công bố phải được duyệt |
| Chia sẻ góp ý chuyên gia cho cả nhóm | Hiện request riêng theo student owner; nếu muốn cả nhóm đọc cần xác nhận và thêm quyền chia sẻ rõ ràng |
| Vận hành dữ liệu | Retention, xóa/ẩn/hold, backup/restore và break-glass cần quy trình riêng; không tự đặt số năm lưu |
| Tích hợp ngoài | SSO, gửi email/SMS, phòng video trong web, lịch ngoài và Excel/PDF cần xác nhận phạm vi trước khi triển khai |

**Phạm vi của lần soạn:** bổ sung đặc tả và truy vết theo vai trò; không thay schema, role, quyền server hoặc dữ liệu tài khoản.
