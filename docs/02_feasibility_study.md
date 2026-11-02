# 02 — Nghiên cứu khả thi

> [PROPOSED] Đánh giá định tính cho phương án thiết kế. Chưa có khảo sát thực địa, báo giá, benchmark hoặc kết quả thử nghiệm sản phẩm.

## 1. Vấn đề và phương án

[SOURCE] Hệ thống phải bao phủ quản lý dự án học phần, tiến độ, minh chứng, khảo sát và đánh giá. [ASSUMPTION] Quy trình hiện có thể phải phối hợp bảng tính, tài liệu và công cụ giao việc; chưa có bằng chứng để định lượng thời gian hoặc tỷ lệ sai sót.

| Phương án | Khả thi và lợi ích | Chi phí/rủi ro | Nhận định |
|---|---|---|---|
| Tiếp tục công cụ rời | Không cần phát triển phần mềm ngay | Khó bảo đảm quyền theo học phần, lịch sử và tính nhất quán điểm; cần đo baseline | Dùng làm baseline nghiên cứu, không khẳng định hiện trạng UEF |
| Cấu hình LMS/công cụ sẵn có | Có quản lý lớp học/bài nộp/rubric tùy sản phẩm | Cần xác minh quyền tích hợp, license, mức đáp ứng khảo sát/đóng góp và xuất dữ liệu | Thử fit-gap trước khi cam kết tự xây |
| Tự xây modular monolith | Kiểm soát toàn bộ quy trình, dữ liệu và audit | Cần kỹ năng .NET, SQL, bảo mật, vận hành; thời gian tích hợp nghiệp vụ lớn | Phương án đề xuất nếu fit-gap không đáp ứng và có người vận hành |
| Microservices/SPA từ đầu | Có thể mở rộng độc lập | Tăng số thành phần triển khai và rủi ro phối hợp khi quy mô chưa rõ | Chưa đủ cơ sở chọn cho MVP |

Nghiên cứu sản phẩm và căn cứ kỹ thuật nằm ở [03](03_research_and_references.md). Không coi công cụ phổ biến là đáp ứng đầy đủ nghiệp vụ khi chưa thử nghiệm.

## 2. Khả thi theo từng mặt

| Mặt đánh giá | Điều kiện cần | Bằng chứng hiện có | Khoảng trống và hành động |
|---|---|---|---|
| Nghiệp vụ | Giảng viên thống nhất luồng, rubric, thành viên và công bố điểm | Bản chép yêu cầu trong prompt | Chốt các câu hỏi P0/P1 tại [20](20_open_questions.md); duyệt kịch bản UAT |
| Nhân lực | Có người làm backend/data/UI/test và đầu mối triển khai | Chưa có thông tin nhóm thực hiện | Lập ma trận kỹ năng; một người có thể kiêm nhiều vai trò nhưng cần review chéo |
| Kỹ thuật | Môi trường hỗ trợ .NET, SQL Server và vùng file riêng tư | Có phương án công nghệ trong prompt | Kiểm tra phiên bản chính thức, license, quyền host, TLS, scanner, backup |
| Dữ liệu | Được phép dùng danh sách học phần và dữ liệu sinh viên | Chưa có danh sách thật | Khởi đầu bằng SAMPLE; xác nhận mục đích, phân quyền, thời gian giữ trước import thật |
| Vận hành | Có người theo dõi lỗi, phục hồi và cập nhật bảo mật | Chưa có cam kết vận hành | Chỉ định owner, RPO/RTO, lịch backup, lưu bí mật, quy trình sự cố |
| Pháp lý/quy chế | Có chính sách nội bộ phù hợp dữ liệu và chấm điểm | Chưa có văn bản UEF | Chủ dữ liệu/đầu mối trường rà soát; tài liệu này không khẳng định tuân thủ đã được xác nhận |
| Tài chính | Có nguồn lực phát triển và hạ tầng được duyệt | Không có ngân sách/báo giá | Lập bảng TCO sau khi rõ quy mô; không tự đặt số tiền hoặc phần cứng bắt buộc |

## 3. Mô hình chi phí cần thu thập

[PROPOSED] TCO cho thời hạn H = công phát triển + công kiểm thử/UAT + công vận hành trong H + hosting/compute + database/license + lưu file/backup + TLS/domain nếu có + dịch vụ quét file/thông báo nếu chọn + dự phòng thay đổi.

| Khoản mục | Đơn vị cần thu thập | Người xác nhận |
|---|---|---|
| Phát triển và review | Person-day theo milestone, mức kinh nghiệm thực tế | Nhóm dự án |
| Hosting/DB | Báo giá theo tải và chính sách license | Đơn vị IT |
| Lưu minh chứng | Số nhóm × số file × dung lượng trung bình × số kỳ giữ | Giảng viên và IT |
| Backup/restore | Dung lượng, tần suất, số bản, thời gian thử phục hồi | IT |
| Bảo mật | Quét lỗ hổng, cập nhật, quản lý khóa và scanner | Đầu mối bảo mật |
| Tích hợp | SSO/SIS/LMS, quyền API, giới hạn truy cập | Chủ hệ thống liên quan |

Không giả định SQL Server miễn phí cho mọi môi trường. Xác minh điều khoản phiên bản được chọn trong [03](03_research_and_references.md); edition phát triển chỉ dùng đúng quyền được cấp.

## 4. Sổ rủi ro

Các mức H/M/L là đánh giá đề xuất, chưa phải xác suất đo được.

| Mã | Rủi ro | Ảnh hưởng | Khả năng | Chủ xử lý | Giảm thiểu và tín hiệu kích hoạt |
|---|---|---|---|---|---|
| RSK-01 | Chưa chốt công thức và người công bố điểm | H | H | Giảng viên | Không mở chức năng công bố trước khi cấu hình được duyệt; thay đổi sau chốt cần revision |
| RSK-02 | Truy cập chéo học phần/nhóm hoặc lộ điểm | H | M | Tech lead/QA | Policy theo resource, negative tests API/file/dashboard, mặc định từ chối |
| RSK-03 | Thiếu nhân lực/kỹ năng hoặc quá phạm vi | H | M | Nhóm dự án | Vertical slices, giảm tính năng giai đoạn sau, review DB/auth sớm |
| RSK-04 | Dữ liệu nguồn chưa được phép sử dụng | H | M | Chủ dữ liệu | Chỉ dùng SAMPLE tới khi được duyệt; hạn chế import và audit |
| RSK-05 | Nộp báo cáo/mời thành viên trùng do đồng thời | M | M | Backend lead | Constraint DB, transaction, rowversion, test race |
| RSK-06 | Upload mã độc hoặc vùng lưu file công khai | H | M | IT/Backend | Quarantine, allowlist, scan, private storage, download qua policy |
| RSK-07 | Khảo sát bị gửi lặp hoặc bị suy ra danh tính | H | M | Giảng viên/QA | Token băm, một lần, tách liên kết trong chế độ ẩn danh, ngưỡng thống kê |
| RSK-08 | Không phục hồi được DB/file sau lỗi | H | M | IT | Backup nhất quán cả DB/file, diễn tập restore trước pilot |
| RSK-09 | Chi phí/license/host không phù hợp | H | M | Chủ dự án/IT | Báo giá và kiểm tra edition trước chọn môi trường |
| RSK-10 | Hiệu năng dashboard giảm theo dữ liệu | M | M | Tech lead | Index theo truy vấn, phân trang, đo tải, tối ưu trước scale |
| RSK-11 | Người dùng không theo quy trình | M | M | Giảng viên/BA | Pilot với nhóm mẫu, hướng dẫn theo vai trò, đo tỷ lệ hoàn thành tác vụ |
| RSK-12 | Quy định thật khác bản chép từ ảnh | H | M | BA/Giảng viên | Xác minh ảnh/quy chế khi có; version hồ sơ và phân tích ảnh hưởng |

## 5. Chiến lược MVP và năng lực đội

[PROPOSED] Ưu tiên A–J của prompt trong phạm vi một web app; audit và backup thuộc MVP hỗ trợ. Xuất file đa định dạng, thông báo đa kênh, SSO và AI đặt sau MVP. Không cắt khảo sát hoặc rubric ra khỏi MVP chỉ để rút ngắn tiến độ vì đây là chức năng nguồn.

Vai trò cần có: đầu mối nghiệp vụ phê duyệt, BA/technical lead, backend/data, UI, QA và vận hành. Chưa có số lượng người thực tế; trách nhiệm có thể kiêm nhiệm nhưng người tạo phép tính/permission không nên là người duy nhất xác nhận test. Ước lượng tương đối theo milestone ở [10](10_implementation_roadmap.md), không biến thành lịch cam kết.

## 6. Go / No-go theo giai đoạn

| Gate | Điều kiện GO | NO-GO và cách xử lý | Bằng chứng cần có |
|---|---|---|---|
| G0 — Cho phép triển khai code | Nghiệp vụ cốt lõi và quyền được duyệt; owner vận hành; stack khả thi | Chưa rõ 3–5 hoặc công bố điểm: tiếp tục thiết kế/prototype tài liệu, không triển khai chức năng đó như quy định chính thức | Quyết định P0, ADR, traceability |
| G1 — Cho phép staging | Auth/scope, integrity DB, file private, secrets, migration review và rollback | IDOR, lộ điểm/file hoặc migration mất dữ liệu: dừng đưa dữ liệu thật | Test báo cáo, pipeline và restore plan |
| G2 — Cho phép pilot | Luồng đầu cuối pass; UAT vai trò; restore diễn tập; cấu hình được duyệt | Chưa kiểm soát công bố điểm/khảo sát hoặc chưa có backup: chỉ tiếp tục dùng SAMPLE | Sign-off UAT, evidence kiểm thử và vận hành |
| G3 — Mở rộng | Đo tải/chi phí/khả dụng đáp ứng mục tiêu đã thống nhất | Chưa đạt thì giảm tải pilot, sửa bottleneck và đo lại | Báo cáo đo thật, capacity plan |

**Kết luận hiện tại [PROPOSED]:** đủ thông tin để hoàn thiện hồ sơ thiết kế, chưa có bằng chứng để kết luận sản phẩm sẵn sàng triển khai production. Mọi GO cho code/pilot cần người có trách nhiệm chấp thuận; trạng thái thực tế theo [17](17_project_readiness_checklist.md).
