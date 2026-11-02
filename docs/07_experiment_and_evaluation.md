# 07. Kế hoạch xác thực sản phẩm và đánh giá hiệu năng

[PROPOSED] Tài liệu này xác thực hệ thống web “Xây dựng hệ thống hỗ trợ quản lý và đánh giá quá trình thực hiện dự án trong học phần Project Design tại UEF”. Đây là **kế hoạch chưa thực thi**; chưa có ứng dụng, người tham gia thử nghiệm hoặc kết quả benchmark.

[NOT APPLICABLE] Không có mô hình ML, tập train/validation/test, accuracy dự đoán hoặc thí nghiệm huấn luyện. Độ chính xác bên dưới là độ đúng của phép tính và dữ liệu nghiệp vụ.

## 1. Câu hỏi đánh giá và quyết định

| Câu hỏi | Bằng chứng cần thu | Cổng chấp nhận [PROPOSED] |
|---|---|---|
| Có theo dõi được toàn bộ chu trình dự án? | Một phiên UAT từ giao đề tài tới dashboard với cùng nhóm SAMPLE | Không đứt luồng; mỗi bước truy về dữ liệu đầu vào và người thao tác |
| Nhóm có tuân thủ 3–5 thành viên? | TC-007–010 và kiểm thử đồng thời | Nhóm Active luôn có 3–5; không ai thuộc hai nhóm đang hiệu lực cùng học phần |
| Điểm có tính lại và giải thích được? | Bảng tính tay và snapshot rubric/evaluation | Kết quả khớp từng chữ số sau quy tắc làm tròn, không công bố ngoài thẩm quyền |
| Quyền có được áp dụng xuyên suốt? | Ma trận dương/âm theo vai trò và ownership | Không đọc/ghi chéo phạm vi; không lộ file, điểm hoặc phản hồi |
| Sử dụng có thuận tiện? | Hoàn thành nhiệm vụ, thời gian, lỗi và nhận xét của người tham gia | Đạt tiêu chí usability đã xác nhận trước buổi thử |
| Có đáp ứng tải dự kiến? | Log tải, cấu hình môi trường, phân vị latency, lỗi | Đạt NFR-03 với đúng workload ghi dưới |
| Có khôi phục dữ liệu? | Biên bản diễn tập restore tại môi trường cách ly | RPO/RTO được chủ vận hành chấp thuận và đạt qua phép đo |

Quyết định Go/No-go liên kết [nghiên cứu khả thi](02_feasibility_study.md). Người chịu trách nhiệm dự kiến: giảng viên phụ trách xác nhận nghiệp vụ; QA tổng hợp bằng chứng; technical lead xác nhận giới hạn kỹ thuật. Không coi số lượng test case thiết kế là bằng chứng phần mềm đạt yêu cầu.

## 2. Baseline thao tác thủ công

[ASSUMPTION] Bảng tính, file chia sẻ và tin nhắn là **phương án baseline để khảo sát**, chưa được xác minh là cách UEF hiện vận hành. Phỏng vấn trước thử nghiệm để ghi công cụ thực tế, chu kỳ báo cáo và công sức tổng hợp.

Cho cùng bộ dữ liệu SAMPLE và cùng yêu cầu: (1) tìm nhiệm vụ quá hạn; (2) kiểm tra báo cáo mới nhất cùng hai minh chứng; (3) tính điểm rubric; (4) tổng hợp tiến độ và phản hồi khảo sát. Đo baseline và bản web trong hai lượt có đổi thứ tự nhằm giảm hiệu ứng học thao tác. Không dùng dữ liệu sinh viên thật.

| Chỉ số | Cách tính/thu thập | Giá trị hiện tại |
|---|---|---|
| Thời gian hoàn thành | Thời điểm bắt đầu đến hoàn thành đúng; ghi riêng thời gian chờ hỗ trợ | Chưa đo |
| Lỗi tổng hợp | Số kết quả sai so với đáp án chuẩn / số kết quả cần tổng hợp | Chưa đo |
| Số bước thao tác | Ghi các hành động có ý nghĩa từ quan sát; cùng quy tắc đếm hai cách | Chưa đo |
| Truy vết minh chứng | Số câu trả lời tìm được đúng phiên bản, người nộp và lịch sử / tổng câu hỏi | Chưa đo |
| Mức dễ sử dụng | Khảo sát sau nhiệm vụ theo thang 1–5, kèm lý do và trở ngại | Chưa đo |

[NEEDS CONFIRMATION] Chưa đặt phần trăm cải thiện như một cam kết vì chưa có baseline. Chốt mục tiêu sau khảo sát đầu tiên, trước nghiệm thu; giữ dữ liệu gốc, cách tính và các lượt thất bại.

## 3. Kịch bản UAT xuyên suốt

Dùng chính bộ SAMPLE tại [thiết kế dữ liệu](06_dataset_and_data_pipeline.md): một học phần, một Instructor, bốn Student, một nhóm, một đề tài, năm Tasks, một ProgressReport, hai Evidences, một Rubric và một Survey. Tài khoản thử là định danh giả; không tạo tài khoản hoạt động trong giai đoạn tài liệu.

| Bước | Tác nhân và thao tác | Bằng chứng mong đợi |
|---|---|---|
| UAT-01 | Instructor công bố đề tài; Student lập Draft, mời ba người còn lại; Instructor duyệt Active rồi giao đề tài | CourseOfferingId đồng nhất, bốn GroupMembers, nhóm Active và một Topic |
| UAT-02 | Sau khi Instructor duyệt Active, trưởng nhóm tạo kế hoạch/mốc, năm nhiệm vụ và phân công | Chỉ người thuộc nhóm được giao; lịch sử cập nhật và deadline hiển thị đúng |
| UAT-03 | Thành viên thực hiện; nộp báo cáo cùng hai file đã kiểm tra | Snapshot ReportVersion bất biến, không gắn file chưa Clean |
| UAT-04 | Instructor phản hồi, yêu cầu sửa; nhóm nộp phiên bản mới | Phiên bản cũ còn nguyên; Feedback gắn đúng phiên bản; không ghi đè |
| UAT-05 | Tạo khảo sát, mời người trong/ngoài hệ thống và trả lời | Mỗi lời mời được dùng một lần; dashboard chỉ nhận tổng hợp được phép |
| UAT-06 | Nhận xét đóng góp; Instructor duyệt C, chấm rubric, Finalized rồi Published | G/I/C phân biệt; tổng điểm học phần chưa có công thức được duyệt không xuất hiện |
| UAT-07 | Hai vai trò mở dashboard và đối chiếu chi tiết | Instructor thấy lớp phụ trách; Student chỉ nhóm mình và điểm Published được phép |

Mỗi bước ghi đầu vào, phiên bản build, người thực hiện, expected/actual, ảnh hoặc request đã che thông tin, defect ID và quyết định. Nếu bước trước thất bại, ghi bước sau BLOCKED trong biên bản thực thi; không tự coi là PASS.

## 4. Oracle tính điểm và tiến độ

[PROPOSED] Engine điểm xác định ở [05](05_ai_model_design.md): dùng decimal, tổng trọng số bằng 1, S=10×Σ(w×score/max); chuẩn hóa S thành raw 9 số thập phân bằng AwayFromZero, rồi display=Round(canonicalRaw,2,AwayFromZero). Chỉ làm tròn 2 số ở kết quả hiển thị, không làm tròn từng tiêu chí; F nếu được duyệt dùng canonicalRaw9 của G/I.

| Trường hợp SAMPLE | Đầu vào | Kết quả chuẩn |
|---|---|---|
| Rubric ba tiêu chí | w = 0.40/0.35/0.25; max = 10/10/10; score = 8/7/9 | 10 × (0.40×0.8 + 0.35×0.7 + 0.25×0.9) = **7.90** |
| Làm tròn tại nửa đơn vị | Tổng chính xác 7.895; case sát chuẩn hóa7.8949999995 | Raw chuẩn hóa9 = 7.895000000, display **7.90** ở cả hai; không làm tròn từng tiêu chí |
| Biên dưới/trên | Tất cả điểm 0; tất cả bằng max tương ứng | 0.00; 10.00 |
| Rubric thiếu/không hợp lệ | Thiếu một score; max = 0; tổng w = 0.99 | Từ chối Finalized; không thay bằng điểm 0 |
| Công thức học phần chưa duyệt | Có G = 7.90 và C = 8.50 Published nhưng chưa duyệt hệ số | Hiển thị riêng G/C; F bị vô hiệu hóa |
| Minh họa ngoài quy chế | 0.7G + 0.3C với số trên | 8.08 **chỉ SAMPLE**, không tự lưu thành điểm chính thức |

Tiến độ nhiệm vụ: Todo = 0, Done = 100; InProgress/Blocked từ 0 đến 99; Cancelled loại khỏi mẫu số. [PROPOSED] Với năm task 100/100/50/0/Cancelled, tiến độ = (100+100+50+0)/4 = 62.50%. Khi tất cả Cancelled hoặc chưa có task, trả null và UI hiển thị “Chưa có nhiệm vụ tính tiến độ”, không chia cho 0. Quá hạn = DueAtUtc < thời điểm máy chủ và trạng thái khác Done/Cancelled; không xem Task đang Blocked là hết quá hạn.

## 5. Thử nghiệm tải và độ ổn định

[PROPOSED] NFR-03: một học phần tối đa workload thử **50 nhóm, 250 sinh viên và 30 phiên đồng thời**; p95 thao tác thông thường ≤2 giây, dashboard ≤3 giây. Đây là mục tiêu kiểm chứng, không phải quy mô chính thức UEF và không phải kết quả đã đo.

- Seed giả cho nhóm 3–5 thành viên, phân phối task, report, evidence và survey đã công bố trong test plan; ghi tổng số bản ghi và kích thước file trước mỗi lần chạy.
- Warm-up riêng, chạy tải ổn định 15 phút, chạy tối thiểu ba lượt; đo phía client và server, p50/p95/p99, throughput, tỷ lệ lỗi theo status, SQL latency, CPU/RAM/disk và thời gian chờ quét file.
- Trộn 60% đọc task/report, 20% đọc dashboard, 15% cập nhật/nộp, 5% khảo sát. [NEEDS CONFIRMATION] Xác nhận phân phối theo pilot; không so hai build bằng workload khác nhau.
- Tách đo upload/download theo kích thước; thời gian quét file và mạng ngoài ghi riêng, không gộp vào “thao tác thông thường” để rồi che tổng thời gian người dùng chờ.
- Chạy burst nhận lời mời, nộp khảo sát và công bố điểm để phát hiện race. Kiểm tra bất biến sau tải, không chỉ status HTTP. Lỗi nghiệp vụ dự kiến như 409 được thống kê riêng khỏi 5xx.
- Ghi rõ máy chủ, SQL edition/version, dataset, commit, cấu hình, số request và giới hạn dụng cụ. Chưa xác định phần cứng nên chưa suy ra cấu hình production.

## 6. Usability và khả năng truy cập

[PROPOSED] Mời đại diện Instructor và Student; nếu khảo sát ngoài hệ thống nằm trong MVP thì có người thử không biết sản phẩm. [NEEDS CONFIRMATION] Số người, consent và mục tiêu tỷ lệ hoàn thành cần chốt theo nguồn lực.

Thử bàn phím, focus sau lỗi, label liên kết input, thông báo lỗi đọc được, độ tương phản, giao diện trên màn hình nhỏ và thời gian hết phiên khi đang điền form. Nhiệm vụ cốt lõi phải hoàn tất không cần chỉnh URL hoặc nhờ người thử nghiệm can thiệp cơ sở dữ liệu. Không dùng riêng màu để thể hiện quá hạn hoặc trạng thái.

## 7. Báo cáo đánh giá

Mẫu bản ghi: EvaluationRunId; build/commit; ngày giờ UTC và múi giờ hiển thị; môi trường; dataset; người thực hiện; mục tiêu; expected; actual; thời lượng; bằng chứng đã che; defect; quyết định. Hiện mọi trường actual là **CHƯA THỰC HIỆN**; chỉ điền khi có lượt chạy thật.

Không xuất bản thông tin nhận dạng, token khảo sát, câu trả lời mở hoặc điểm chưa Published trong báo cáo kiểm thử. Điều kiện exit và test case cụ thể tại [11](11_testing_strategy.md); triển khai/pilot tại [12](12_deployment_and_mlops.md).
