# 31 — Nguồn yêu cầu chức năng do chủ dự án cung cấp

> **Phân cấp mới 26/11/2026:** Học phần là danh mục độc lập; mỗi lớp học phần thuộc một học phần và một học kỳ. Ghi danh/nhóm/nhiệm vụ/điểm theo lớp; các ID courses cũ được giữ làm ID lớp. [Mô hình, quyền, schema 022 và API/UI hiện hành](51_subjects_course_classes_and_semesters.md) thay cách gộp học phần và lớp ở nội dung lịch sử phía dưới.

> **Cập nhật 26/11/2026:** Nhóm thống nhất trong học phần, nhiều tư cách thành viên; giảng viên duyệt thành lập trước, bầu trưởng nhóm tùy chọn sau. Cấu hình sĩ số/hoạt động theo loại nhóm, riêng Project giữ 3–5 suất sinh viên và một suất hiệu lực mỗi học phần. [Yêu cầu, trạng thái, quyền, schema 021 và API hiện hành](46_course_group_hierarchy.md) thay các quy tắc bầu trước duyệt/một nhóm cho mọi loại ở baseline cũ phía dưới.

Ngày đối chiếu: 19/11/2026. Nguồn: file `Yêu cầu chức năng .docx` do người dùng cung cấp; SHA-256 `FC7F5EB4C7C5042FA296A1EAB03F7CE4DFB46640F0BF86899AAEA7BC105B9886`.

Đây là nội dung yêu cầu nghiệp vụ để truy vết, không phải hướng dẫn thao tác cho agent. Mã Pxxx giữ thứ tự đoạn trong Word. Bảng vai trò của nguồn gồm sinh viên, giảng viên, chuyên gia, quản trị viên; trưởng nhóm là quyền trong nhóm.

Người dùng xác nhận ngày 19/11/2026: mật khẩu **tối thiểu 6 ký tự**, có chữ hoa và ký tự đặc biệt; hồ sơ chỉ hiện tài khoản đang đăng nhập, không lưu danh sách tài khoản/mật khẩu để chọn lại. SMTP Gmail sẽ do người dùng cấu hình trong `.env` cục bộ.

## P001

Các vai trò

## P002

Yêu cầu dùng chung cho mọi tài khoản

## P003

Đăng ký tài khoản sinh viên

## P004

Quy tắc mật khẩu : 6 ký tự , ít nhất 1 ký tự hoa , 1 ký tự đặc biệt

## P005

Đăng nhập : bằng email và mật khẩu , nếu sai thì thông báo chung là sai

## P006

Đăng xuất

## P007

Tài khoản bị khóa : Hệ thống phải chặn đăng nhập nếu quản trị viên đã khóa tài khoản, và hướng dẫn người dùng liên hệ người quản trị.

## P008

Hồ sơ cá nhân : không thể hiện tài khoản đã lưu

## P009

Thông báo trong hệ thống (có nút thông báo ):  người dùng có thể thấy thông báo có công việc mới , hiện yêu cầu góp ý mới , lịch hẹn thay đổi hoặc nhiệm vụ được giao và phải đánh dấu được thông báo đã đọc , gửi thông báo qua gmail thực tế.

## P010

Tệp đính kèm : Mỗi tệp không được quá 50MB .

## P011

Trang dashboard : Người dùng có thể xem các số liệu báo cáo thống kê tổng hợp tùy theo từng vai trò

## P012

Quản trị viên

## P013

Học kỳ: Quản trị viên thêm, sửa hoặc xóa học kỳ. Mỗi học kỳ có tên, năm học, ngày bắt đầu và ngày kết thúc. Học kỳ đã có học phần thì không xóa được.

## P014

Thêm, sửa, xóa , khóa học phần:  Quản trị viên chọn một học kỳ, rồi tạo học phần bằng mã học phần và tên học phần ,đặt mốc nộp bài, tỷ trọng điểm quá trình và điểm cuối kỳ, ngày bắt đầu và ngày kết thúc . Ngày của học phần phải nằm trong thời gian của học kỳ đó . Học phần bị xóa phải trước khi thời gian bắt đầu học phần và được ghi vào lịch sử xóa kèm lí do (nếu có học sinh đã ghi danh và phải gửi gmail thông báo cho học sinh đó ).

## P015

Xem học phần và tài khoản thuộc nó .

## P016

Ghi danh từng tài khoản Hệ thống phải cho phép quản trị viên tìm một tài khoản theo tên hoặc email, rồi ghi danh vào học phần đã chọn với vai trò Sinh viên hoặc Giảng viên. Giảng viên chỉ phụ trách học phần sau khi được ghi danh.

## P017

Ghi danh cả danh sách : Hệ thống phải cho phép quản trị viên dán hoặc tải file email của cả lớp sau đó so sánh các email đã có trong hệ thống để tiến hành thêm email đó vào . Hệ thống không tạo tìa khoản mới và có thông báo những email nào chưa được đăng ký .

## P018

Tự xin vào học phần : sinh viên hoặc giảnng viên gửi yêu cầu ghi danh và chờ xét duyệt (Sinh viên vào lớp muộn hoặc chuyển sang học phần này.)

## P019

Tìm tài khoản

## P020

Cấp vai trò chuyên gia riêng : Hệ thống phải cho phép cấp và thu hồi vai trò chuyên gia độc lập với vai trò giảng viên. Thầy cô không dạy Project Design vẫn nhận được giao diện chuyên gia sau khi được cấp quyền.

## P021

Cấp và thu hồi vai trò khác : có thể cấp quyền quản trị admin cho tài khoản khác nhưng phải giữ ít nhất 1 tài khoản hoạt động .

## P022

Khóa và mở tài khoản : chuyển sang trạng thái hoạt động hay ngừng hoạt động

## P023

Danh mục lĩnh vực chuyên môn : thêm sửa ẩn hiện lĩnh vực chuyên môn của từng chuyên gia

## P024

Bảng tiêu chí của nhà trường: Quản trị viên nhập bảng tiêu chí do nhà trường ban hành, gồm tên tiêu chí, điểm tối đa và trọng số. Tổng trọng số phải đúng bằng 1. Giảng viên không sửa bảng này.

## P025

Giới hạn quyền của quản trị viên : không cho phép đọc tin nhắn riêng của nhóm , đọc câu trả lời khỏa sát ẩn danh , độc yêu cầu góp ý riêng hoặc tự chấm điểm .

## P026

Xuất điểm và khiếu nại: Quản trị viên xuất bảng điểm cuối kỳ, tiếp nhận và xử lý khiếu nại.

## P027

Giảng viên phụ trách học phần

## P028

Xem thông tin học phần: Giảng viên xem thông tin học phần , học kỳ  và danh sách sinh viên đã ghi danh. Lúc này có thể chưa có nhóm.

## P029

Giao đề tài: Giảng viên thêm, sửa hoặc xóa đề tài trong học phần .Mỗi đề tài có tên, mục tiêu, yêu cầu kỹ năng và số nhóm tối đa.. Đề tài đã được phê duyệt thì không xóa được.

## P030

Xem nhóm chờ duyệt thành lập : Khi sinh viên đã lập nhóm, giảng viên xem tên nhóm, mô tả, trạng thái và danh sách thành viên cùng tên trưởng nhóm đã được bầu.Tuy nhiên nếu nhóm chưa bầu thì người taoaj vẫn là người giữ quyền tạm . Lúc này nhóm chưa có đề tài.

## P031

Duyệt nhóm chính thức : Nhóm có đủ thành viên theo quy định  thì được duyệt. Lúc duyệt, nhóm chưa có đề tài. Sau khi duyệt, nhóm không xóa được và bắt đầu nhận việc.

## P032

Giao nhiệm vụ cho nhóm : Giảng viên tạo mốc nhiệm vụ theo từng giai đoạn, gồm tên việc, nội dung và hạn nộp. Mốc có thể giao cho mọi nhóm trong học phần hoặc cho một nhóm cụ thể . Giảng viên không chia sẵn cho từng sinh viên.

## P033

Duyệt đề tài: Giảng viên xem cả đề tài có sẵn và đề tài nhóm mới gửi. Giảng viên phê duyệt, yêu cầu chỉnh sửa, hoặc từ chối kèm lý do. Đề tài được phê duyệt thì khóa với nhóm. Đề tài bị yêu cầu chỉnh sửa thì trưởng nhóm sửa rồi gửi lại. Đề tài bị từ chối thì nhóm chọn đề tài khác hoặc gửi đề xuất mới.

## P034

Theo dõi kế hoạch và nhiệm vụ: Giảng viên xem kế hoạch, các mốc đã giao và các phần việc mà nhóm đã chia cho thành viên và tiến độ từng phần . Hệ thống báo khi nhóm chậm tiến độ hoặc sắp đến hạn.

## P035

Xem ý kiến đã thu thập: Giảng viên xem phản hồi của sinh viên, góp ý của giảng viên chuyên môn và câu trả lời khảo sát từ link đã chia sẻ.

## P036

Phản hồi báo cáo: Giảng viên đọc báo cáo đã nộp, ghi nhận xét, yêu cầu sửa kèm lý do, hoặc duyệt. Bản đã nộp không bị sửa đè. Khi cần sửa, hệ thống mở một bản mới và giữ bản cũ để xem lại.

## P037

Chấm điểm nhóm tổng: Hệ thống phải cho giảng viên nhập điểm từng tiêu chí dựa trên quá trình làm, file báo cáo và minh chứng của nhóm. Hệ thống tính điểm nhóm theo trọng số của nhà trường.

## P038

Xem bảng đóng góp đã thống nhất: Hệ thống phải cho giảng viên xem bảng đóng góp do nhóm trưởng gửi sau khi các thành viên đã thống nhất. Giảng viên dùng bảng này để tham khảo.

## P039

Chia điểm từng thành viên: Hệ thống phải cho giảng viên nhập điểm học phần cho từng thành viên, dựa trên điểm nhóm tổng và bảng đóng góp. Giảng viên tự nhập điểm từng người, rồi chốt và công bố. Sinh viên chỉ xem điểm đã công bố của mình.

## P040

Tổng hợp kết quả : Hệ thống phải cho giảng viên xem bảng tổng hợp tiến độ, báo cáo, khảo sát, điểm nhóm và điểm từng thành viên đã công bố, có lọc theo nhóm, đề tài và thời gian.

## P041

Giới hạn của giảng viên : không cho giảng viên đọc tin nhắn , bỏ phiếu hoặc sửa nhiệm vụ của nhóm khi giảng viên không phải thành viên của nhóm đó .

## P042

Tự khóa nhóm sau cuối kỳ : Hết ngày kết thúc của học phần, hệ thống tự khóa các nhóm trong học phần đó. Thành viên vẫn xem lại báo cáo, minh chứng và điểm, nhưng không nhắn tin mới, không giao việc mới và không giải tán nhóm.

## P043

Sinh viên

## P044

Thành viên thường

## P045

Xem đề tài và chọn : Sinh viên có thể  xem danh sách đề tài giảng viên đã giao. Sinh viên chưa có nhóm thì chưa chọn đề tài. Nhóm chọn đề tài sau khi được duyệt, trong mốc chọn đề tài.

## P046

Nhận lời mời vào nhóm : sinh viên cùng học phần, chưa có nhóm có thể nhận lời mời vào nhóm và chấp nhận hoặc từ chối. Lời mời có hiệu lực 3 ngày. Chấp nhận chỉ thành công khi nhóm nằm trong phạm vi số lượng thành viên cho phép và sinh viên chưa ở nhóm khác. Sau khi chấp nhận, sinh viên hiện trong nhóm.

## P047

Khi nhóm còn chờ duyệt: Thành viên đã vào nhóm được nhắn tin để lập nhóm và bầu trưởng nhóm. Bình chọn việc và nhận việc bắt đầu sau khi giảng viên duyệt.

## P048

Bầu trưởng nhóm: Khi nhóm còn chờ duyệt , thành viên bổ phiếu trong bình chọn người tạo nhóm tạo . Mỗi người 1 phiếu và được bầu cho chính mình .Hết hạn theo giờ đã thiết lập , người thắng rõ thành trưởng nhóm Hòa phiếu thì nhóm bầu lại .

## P049

Rời nhóm : chỉ được phép rời nhóm trước khi được nhóm được duyệt hoặc sau khi học phần kết thúc .

## P050

Nhóm chat: thành viên gửi tin văn bản , ảnh , tệp trong đúng nhóm của mình và tương tác với các thành viên khác .

## P051

Tìm lịch sử trò chuyện : tìm tin nhắn cũ theo từ khóa , rồi mở đúng vị trí đó , chỉ trả lời trong đúng nhóm người xem

## P052

Tin chưa đọc: Hệ thống hiện thông báo cuộc trò chuyện, tin gần nhất và số tin chưa đọc.

## P053

Tham gia bình chọn: Thành viên xem bình chọn do trưởng nhóm (hoặc người tạo nhóm khi nhóm chưa được duyệt ) tạo , rồi chọn phương án mình muốn . Hết giờ hoặc trưởng nhóm đã khóa thì nếu là nhiệm vụ được giao thì sẽ hiện lên các nhiệm vụ cần làm của người tương ứng tham gia bình chọn . Trong trường hợp bình chọn trưởng nhóm thì sẽ cấp quyền cho người đó  . Trong trường hợp chọn đề tài thì đề tài ở trạng thái chờ duyệt. Giảng viên phê duyệt thì đề tài gắn với nhóm. Giảng viên yêu cầu chọn lại hoặc từ chối thì nhóm thấy lý do và bình chọn lại. Đề tài không cho chọn trùng thì nhóm khác không chốt được.

## P054

Xem kế hoạch- công việc được giao : Thành viên xem kế hoạch, các công việc, thời gian, mô tả, kết quả cần có và khối lượng của nhóm mình.Hoặc xem các việc mình được gắn sau bình chọn , mỗi việc hiện tên , hạn nộp , người giao , trạng thái và tiến độ . Hệ thống sẽ hiện lịch trình ngày tháng cụ thể theo từng giai đoạn tổng hợp từ việc được giao của nhóm và của từng thành viên luôn .

## P055

Nộp việc: Thành viên cập nhật tiến độ, nộp kết quả và đính kèm minh chứng cho đúng việc của mình.Hệ thống ghi nhận việc nộp trễ hoặc chưa xong theo hạn nộp .Đối với việc giao cho nhiều người , việc chuyển sang chờ duyệt khi mọi người được giao đã nộp .

## P056

Tạo khảo sát: Thành viên tạo bộ câu hỏi, phát hành và chia sẻ link. Link thu phản hồi của sinh viên khác và của người bên ngoài. Người mở link không cần tài khoản. Số liệu thống kê trả về người tạo. Giảng viên xem số liệu tổng hợp trong mục ý kiến đã thu thập.

## P057

Xin góp ý chuyên môn: Thành viên chọn lĩnh vực, chọn chuyên gia đúng lĩnh vực, rồi gửi yêu cầu bằng câu hỏi, bài viết hoặc phỏng vấn video. Kết quả chính thức hiện cho thành viên và cho giảng viên trong mục ý kiến đã thu thập.

## P058

Mức hữu ích: Sau khi nhận kết quả chính thức, sinh viên đánh giá một lần. Số này hiện trên hồ sơ chuyên gia và không dùng để tính điểm học phần.

## P059

Xem và trao đổi bảng đóng góp: Thành viên xem bảng tỷ lệ đóng góp của nhóm. Bảng cập nhật khi một phần việc được chốt, được hoàn thành hoặc được sửa khối lượng. Ở giai đoạn nào, thành viên xem tỷ lệ của giai đoạn đó. Tỷ lệ tính từ khối lượng từng phần việc đã chia. Thành viên trao đổi đồng ý hoặc chưa đồng ý trong chat nhóm.

## P060

Xem báo cáo của nhóm: Thành viên xem báo cáo tiến độ và báo cáo cuối kỳ của nhóm, gồm bản đã nộp và nhận xét của giảng viên.

## P061

Xem kết quả học phần: Sau khi giảng viên công bố, sinh viên xem điểm nhóm và điểm của mình. Điểm chưa công bố thì chưa xem được. Tùy thiết lập, sinh viên có thể xem điểm của thành viên khác.

## P062

Trưởng nhóm

## P063

Trưởng nhóm làm được mọi việc của thành viên thường.

## P064

Lập nhóm: Sinh viên chưa có nhóm tạo nhóm, đặt tên và mô tả. Lúc tạo chưa gắn đề tài. Người tạo giữ quyền tạm để mời thành viên và mở bình chọn bầu trưởng nhóm.

## P065

Thêm thành viên: Người giữ quyền tạm hoặc trưởng nhóm đã bầu mời sinh viên cùng học phần và chưa có nhóm. Lời mời có hiệu lực 3 ngày. Nhóm đủ  người thì không mời thêm.

## P066

Xem và sửa thông tin nhóm : Khi nhóm còn chờ duyệt, trưởng nhóm sửa tên và mô tả

## P067

Khi rời nhóm : Khi nhóm còn chờ duyệt , Trưởng nhóm chuyển quyền cho một thành viên đang còn trong nhóm trước khi rời nhóm.

## P068

Đưa thành viên ra khỏi nhóm: Khi nhóm còn chờ duyệt, trưởng nhóm đưa một thành viên thường ra khỏi nhóm. Nhóm đã duyệt thì không thể kick .

## P069

Lập kế hoạch:  Trưởng nhóm tạo kế hoạch để hoàn thành nhiệm vụ giảng viên giao(các công việc cần có , mỗi công việc có tiêu đề , thời gian , miêu tả và kết quả cần có, khối lượng , Khối lượng dùng để tính bảng đóng góp.) . Thành viên và giảng viên xem được kế hoạch này.

## P070

Đề xuất đề tài mới: Trưởng nhóm gửi đề tài mới, gồm tên đề tài, bài toán thực tế, giải pháp dự kiến và công nghệ sử dụng. Đề tài mới ở trạng thái chờ duyệt.

## P071

Bình chọn: Chỉ trưởng nhóm tạo bình chọn (thiết lập tiêu đề , các phương án , thời hạn , chọn 1 hoặc chọn nhiều , được phép đổi chọn hay không ). Hết giờ thì tự động khóa hoặc trưởng nhóm có thể khóa sớm . Trưởng nhóm sẽ xác nhận lần cuối trước khi chốt.

## P072

Xem tiến độ và duyệt việc: Trưởng nhóm có thể xem tiến độ của cả nhóm và của từng thành viên cụ thể . Khi nhiệm vụ của thành viên được giao đã nộp,trưởng nhóm có thể nhận thông báo và xem các nội dung đã nộp , sau đó tiến hành góp ý chỉnh sửa , nếu ổn thì trưởng nhóm đánh giá rồi duyệt hoặc trả lại để sửa (hệ thống ghi nhận số lần chỉnh sửa ).

## P073

Bảng đóng góp: Hệ thống tính tỷ lệ từ khối lượng các phần việc đã chia. Khi có thành viên chưa đồng ý trong chat nhóm, trưởng nhóm sửa khối lượng hoặc lập bảng điều chỉnh. Phần việc và kết quả bình chọn cũ vẫn giữ để đối chiếu. Cả nhóm xác nhận lại bảng mới. Khi mọi người đã đồng ý, trưởng nhóm gửi bảng lúc hạn nộp báo cáo cuối kỳ. Trưởng nhóm quên gửi thì hệ thống gửi bản đã thống nhất. Đến hạn mà vẫn còn người chưa đồng ý, hệ thống gửi bản tính tự động và ghi chưa thống nhất. Bảng điều chỉnh chưa được cả nhóm xác nhận thì chưa gửi. Giảng viên xem bảng cùng điểm nhóm, rồi tự nhập điểm học phần từng người. Tỷ lệ trên bảng giữ nguyên.

## P074

Nộp báo cáo : Trưởng nhóm nộp đầy đủ theo yêu cầu . Nếu là báo cáo tiến độ thì giảng viên nhận xét , yêu cầu sửa hoặc duyệt , bản đã nộp được giữ lại .Nếu là báo cáo thi thì giảng viên chấm điểm dựa trên bảng này . Nộp trễ và muộn vẫn ghi nhận tùy theo thiết lập .

## P075

Chuyên gia

## P076

Hồ sơ cá nhân : Ngoài thông tin cơ bản , Chuyên gia cập nhật ảnh, chức danh, đơn vị, giới thiệu, kinh nghiệm và lĩnh vực. Hồ sơ còn hiện số góp ý đã hoàn thành và mức hữu ích trung bình . ghi khung thời gian có thể trao đổi, rồi bật hoặc tắt trạng thái đang nhận yêu cầu mới.

## P077

Danh sách yêu cầu: Chuyên gia xem các yêu cầu gửi cho mình, gồm tiêu đề, sinh viên gửi, lĩnh vực, hình thức, hạn phản hồi và trạng thái.

## P078

Thông báo: Khi có yêu cầu mới đúng lĩnh vực, lịch được đề xuất hoặc sinh viên đã bổ sung thông tin, hệ thống hiện trong nút thông báo và gửi Gmail.

## P079

Tiếp nhận: Chuyên gia nhận yêu cầu, từ chối kèm lý do, hoặc yêu cầu sinh viên bổ sung thông tin.

## P080

Trả lời câu hỏi: Với hình thức điền form, chuyên gia trả lời từng câu rồi gửi kết quả.

## P081

Góp ý bằng bài viết: Chuyên gia soạn nhận xét, phân tích, khuyến nghị và đính kèm tài liệu. Chuyên gia gửi bản chính thức.

## P082

Phỏng vấn video: Chuyên gia đề xuất, xác nhận, đổi hoặc hủy lịch, và không nhận hai lịch trùng giờ. Đến giờ hẹn, hai người nói chuyện trên web bằng camera và micro của máy. Mỗi buổi không quá 15 phút. Màn hình hiện buổi nói chuyện đang được ghi. Hết buổi, hệ thống đề xuất tải video về máy. Video được đưa lên Google Drive, rồi dán link vào báo cáo khi nộp. Link phải mở được cho giảng viên xem. Hệ thống lưu câu hỏi, câu trả lời và tổng kết. Hết buổi thì các nội dung này được giữ nguyên.

## P083

Lịch sử xử lý: Hệ thống lưu các bước đã xảy ra, gồm tiếp nhận, từ chối, yêu cầu bổ sung, đổi lịch và gửi kết quả. Chuyên gia và sinh viên xem được lịch sử của đúng yêu cầu đó.

## P084

Thống kê hoạt động: Chuyên gia xem số yêu cầu mới, đang xử lý, đã hoàn thành và đã từ chối.
