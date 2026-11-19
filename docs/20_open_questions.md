# 20 — Câu hỏi chờ xác nhận và mặc định thiết kế

> **Hiện hành 19/11/2026:** Word và xác nhận 19/11 đã chốt password minimum 6, chữ hoa/ký tự đặc biệt; 50 MB; 3 ngày/lời mời; expert độc lập; bầu/duyệt nhóm trước đề tài; admin rubric; giảng viên nhập điểm cá nhân. Hồ sơ chỉ tài khoản đang đăng nhập. Trọng số/mốc nộp do admin cấu hình. Xem [30 — Triển khai theo Word](30_role_workflows_implementation.md) và [31 — Nguồn yêu cầu](31_user_functional_requirements_source.md). Baseline có ngày cũ phía dưới giữ để truy vết lịch sử.

> [NEEDS CONFIRMATION] Chưa có câu trả lời hoặc phê duyệt nghiệp vụ được ghi nhận. Các mặc định chỉ phục vụ thiết kế và phải được gắn cờ khi triển khai; không là quy định chính thức UEF.

## 1. Cách dùng

P0 ảnh hưởng trực tiếp dữ liệu nhạy cảm/tính hợp lệ/công bố; cần giải quyết trước triển khai hành vi tương ứng. P1 cần chốt trước UAT/pilot hoặc sớm hơn nếu ảnh hưởng schema. P2 có thể để sau MVP. Mỗi câu trả lời cần ghi người duyệt, căn cứ, ngày hiệu lực, quyết định và các file bị ảnh hưởng; không đổi trạng thái chỉ vì đã đưa ra một phương án.

## 2. Danh sách ưu tiên

| ID / ưu tiên | Câu hỏi cần xác nhận | Mặc định [PROPOSED] an toàn | Ảnh hưởng / người cần trả lời | Trạng thái |
|---|---|---|---|---|
| Q-01 / P0 | Ai duyệt nhóm, xử lý thiếu người/rời nhóm và có ngoại lệ học vụ nào không? | Nhóm Draft 1–5; Instructor chỉ duyệt Active khi 3–5; một membership hiện hành/học phần kể cả Draft. Không tự rời Active nếu làm nhóm dưới3; Instructor điều chỉnh/archive có audit. **3–5 là nội dung nguồn**, câu hỏi chỉ về cơ chế/ngoại lệ. | RULE-01..03/19; FR-004/005; BA/giảng viên | NEEDS CONFIRMATION |
| Q-02 / P1 | Đề tài do giao hay đăng ký? Một đề tài cho mấy nhóm; đổi đề tài sau khi thực hiện được không? | Instructor công bố danh mục, giao cho nhóm Active; một topic/group và một group/topic hiện hành. Đăng ký/chia sẻ đề tài chưa bật nếu chưa duyệt. | RULE-04; FR-003; giảng viên | NEEDS CONFIRMATION |
| Q-03 / P0 | Rubric chính thức gồm tiêu chí, thang, trọng số nào? Điểm học phần gồm G/I/C theo công thức nào? | Rubric version, tổng weights=1; điểm chuẩn hóa0..10, decimal, raw chuẩn hóa9 số AwayFromZero rồi round kết quả cuối2 số AwayFromZero; không round từng thành phần2 số. Hiển thị G/I/C riêng; công thức tổng disabled. Ví dụ0.7G+0.3C chỉ SAMPLE. | RULE-08/09/20; FR-011/012/016; giảng viên/đầu mối học vụ | NEEDS CONFIRMATION |
| Q-04 / P0 | Ai được chốt/công bố/sửa điểm; có đồng duyệt hoặc phúc khảo nhiều cấp không? | Chỉ Instructor phụ trách finalize/publish; Reviewer chỉ đọc/feedback nhóm được giao; Admin không sửa điểm. Sửa tạo revision có lý do, giữ điểm Published cũ đến khi thay atomic. | RULE-10; FR-012; người có thẩm quyền học vụ | NEEDS CONFIRMATION |
| Q-05 / P0 | Đánh giá đóng góp theo peer, Instructor, tự đánh giá hay kết hợp? Mức công khai và cách dùng C ra sao? | MVP Peer/Instructor; cấm tự chấm. Peer cùng nhóm chỉ tham khảo, không tự thành điểm. Instructor duyệt C0..10; Student chỉ thấy C của mình sau công bố, trưởng nhóm không thấy C người khác. | RULE-11/20; FR-013; giảng viên | NEEDS CONFIRMATION |
| Q-06 / P0 | Khảo sát Identified hay Anonymous? Ai được xem raw answers; ngưỡng thống kê nhóm nhỏ và retention là bao nhiêu? | Mode cố định từ lúc Open. Anonymous không FK response→invitation/user; không công bố raw cho nhóm; tránh claim ẩn danh tuyệt đối. Ngưỡng minAggregateCount mặc định đề xuất5 cần chủ dữ liệu duyệt;4 phản hồi không đủ chia sẻ thống kê cho Student/trưởng nhóm. | RULE-12/13/18; FR-014/015/016; giảng viên/chủ dữ liệu | NEEDS CONFIRMATION |
| Q-07 / P1 | Ai tạo/phát hành khảo sát, đối tượng mời và cách phân phối token? Có cần email tự động không? | Trưởng nhóm tạo Draft nhóm mình; Instructor mở/đóng; token một lần, thời hạn cấu hình và chia sẻ thủ công. Email/thông báo tự động FUTURE. | FR-014/015/020; giảng viên | NEEDS CONFIRMATION |
| Q-08 / P1 | Chu kỳ/hạn báo cáo, grace period, nộp muộn và quyền sửa sau nộp? | ReportPeriods cấu hình riêng; UTC server xét hạn, UI Asia/Ho_Chi_Minh. Cho nộp muộn gắn IsLate, không tự trừ điểm; Submitted bất biến, chỉ revision mới khi yêu cầu sửa. | RULE-06/16; FR-008/009; giảng viên | NEEDS CONFIRMATION |
| Q-09 / P1 | File loại gì, giới hạn bao nhiêu, ai được xóa và dùng scanner nào? | Allowlist PDF/PNG/JPEG;20MiB/file,100MiB/group là đề xuất. Private storage; quarantine tới Clean; file gắn bản nộp giữ lịch sử, không xóa trực tiếp. | RULE-07; FR-010; giảng viên/IT | NEEDS CONFIRMATION |
| Q-10 / P0 | Ranh giới học phần, Admin/Reviewer/Instructor có quyền gì; nguồn danh sách sinh viên và tài khoản được phép dùng? | Role+scope+ownership+state. Admin quản trị không đọc điểm/khảo sát thô mặc định. ReviewerAssignments chỉ nhóm được giao. Dữ liệu SAMPLE tới khi danh sách thật được phép import. | RULE-14; FR-001/002/017; chủ dữ liệu/IT | NEEDS CONFIRMATION |
| Q-11 / P0 | Retention, hồ sơ học vụ, yêu cầu xóa/ẩn và legal hold theo quy chế nào? | Chưa đặt số năm chính thức; cấu hình retention được duyệt. Không xóa cascade báo cáo/điểm/audit; hold chặn xóa. Chỉ thu thập dữ liệu cần cho học phần. | RULE-18/19; NFR-02/07; chủ dữ liệu/đầu mối quy chế | NEEDS CONFIRMATION |
| Q-12 / P1 | Nhóm có kỹ năng .NET/SQL không; hosting, SQL edition/license, IDE và nguồn kinh phí nào? | Modular monolith ASP.NET Core MVC/.NET10, EF Core, SQL Server, Identity, Razor/Bootstrap là phương án đề xuất. Phiên bản patch, license và host phải kiểm chứng trước cài/deploy. | Kiến trúc/ADR/setup; nhóm dự án/IT | NEEDS CONFIRMATION |
| Q-13 / P1 | Quy mô tải, latency, availability và KPI thành công nào cần đạt? | Mục tiêu thử50nhóm/250SV/30phiên; p95 thường≤2s/dashboard≤3s là đề xuất chưa đo. Baseline thao tác thủ công cần khảo sát, chưa đặt % cải thiện. | NFR-03/05; [07](07_experiment_and_evaluation.md); giảng viên/QA/IT | NEEDS CONFIRMATION |
| Q-14 / P0 | Ai vận hành, tần suất backup, RPO/RTO, nơi lưu và quy trình sự cố/restore? | Backup DB+file nhất quán, mã hóa và quyền riêng; restore thử cách ly trước pilot. RPO/RTO phải được duyệt và đo; không mặc định Admin web có quyền restore. | FR-018; NFR-07; IT/chủ dự án | NEEDS CONFIRMATION |
| Q-15 / P2 | Có cần exportCSV/Excel/PDF, email/push, SSO/SIS/LMS hay AI hỗ trợ không? | FR-019/020 và tích hợp sau MVP, chọn theo pilot. AI không thuộc MVP; không tạo pipeline training/LLM hoặc tự chấm. | Phạm vi, license, privacy, tích hợp; chủ dự án | NEEDS CONFIRMATION |

## 3. Ma trận quyết định phải có trước bật tính năng

| Gate/tính năng | Câu hỏi phải đóng hoặc có waiver được phê duyệt | Mặc định khi chưa có quyết định |
|---|---|---|
| Xử lý dữ liệu sinh viên thật | Q-10/Q-11/Q-14 | Chỉ SAMPLE, không import thật |
| Nhóm Active và giao đề tài | Q-01/Q-02 | Không tự bỏ ràng buộc3–5 hoặc cho trùng nhóm |
| Công bố điểm rubric/C | Q-03/Q-04/Q-05 | Không coi ví dụ là chính sách; chưa công bố thật |
| Tính điểm tổng học phần | Q-03/Q-04 | Config enabled=false; chỉ G/I/C riêng |
| Phát hành khảo sát/hiển thị tổng hợp | Q-06/Q-07/Q-11 | Không đổi mode khi Open; không chia sẻ raw hoặc thống kê nhạy cảm ngoài quyền |
| Nộp báo cáo/minh chứng thật | Q-08/Q-09/Q-11 | File quarantine nếu scanner chưa sẵn sàng; không bypass |
| Pilot/production | Q-10/Q-11/Q-12/Q-13/Q-14 và UAT | Chưa thể đánh dấu deployment/restore DONE |
| Chức năng giai đoạn sau | Q-15 và thiết kế bổ sung | Deferred, không thêm endpoint/bảng vô nghĩa |

## 4. Mẫu ghi nhận câu trả lời

| Trường | Cách ghi |
|---|---|
| QuestionId | Q-xx |
| Decision | Nội dung được chấp thuận và phạm vi |
| Evidence | Văn bản/quy chế hoặc biên bản được cung cấp; không bịa URL/người duyệt |
| Approver / date | Chỉ điền khi có xác nhận thật |
| EffectiveFrom / version | Ngày và phiên bản policy có hiệu lực |
| Impact | FR/RULE/ADR/API/TC/entity bị ảnh hưởng |
| Status | NEEDS CONFIRMATION → CONFIRMED; hoặc DEFERRED kèm giới hạn |
| Follow-up | Migration, thay đổi UI, cập nhật test và đào tạo cần làm |

Hiện chưa có bản ghi CONFIRMED. Phê duyệt hồ sơ không mặc nhiên cấp quyền gửi email, triển khai production hoặc xử lý dữ liệu ngoài phạm vi được cho phép.
