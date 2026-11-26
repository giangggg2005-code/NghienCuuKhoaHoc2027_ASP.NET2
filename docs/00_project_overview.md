# 00 — Tổng quan dự án

> **Rà soát 26/11/2026:** Đối chiếu 76 mục chức năng Word và yêu cầu bổ sung; khôi phục bàn giao trưởng tạm thời trước khi rời, xử lý lời mời trùng và đồng bộ yêu cầu tham gia. [Ma trận, kiểm thử và các điều kiện chưa nghiệm thu thực tế](52_requirements_and_group_workflow_audit.md). Không suy đạt 100% từ số ca kiểm thử.

> **Phân cấp mới 26/11/2026:** Học phần là danh mục độc lập; mỗi lớp học phần thuộc một học phần và một học kỳ. Ghi danh/nhóm/nhiệm vụ/điểm theo lớp; các ID courses cũ được giữ làm ID lớp. [Mô hình, quyền, schema 022 và API/UI hiện hành](51_subjects_course_classes_and_semesters.md) thay cách gộp học phần và lớp ở nội dung lịch sử phía dưới.

> **Cập nhật 26/11/2026:** Nhóm thống nhất trong học phần, nhiều tư cách thành viên; giảng viên duyệt thành lập trước, bầu trưởng nhóm tùy chọn sau. Cấu hình sĩ số/hoạt động theo loại nhóm, riêng Project giữ 3–5 suất sinh viên và một suất hiệu lực mỗi học phần. [Yêu cầu, trạng thái, quyền, schema 021 và API hiện hành](46_course_group_hierarchy.md) thay các quy tắc bầu trước duyệt/một nhóm cho mọi loại ở baseline cũ phía dưới.

**Giao diện 26/11/2026:** Tham khảo bố cục Smart Home, thống nhất khoảng cách, khung nội dung, icon và biểu trưng Project Design cho bốn vai trò. [Chi tiết](50_smart_home_visual_reference.md).

**Tổng quan 26/11/2026:** Báo cáo ngày, kỳ trước, biểu đồ tương tác, cập nhật và CSV theo quyền bốn vai trò. [Chi tiết](45_overview_statistics_and_dynamic_charts.md).

**Thông báo 26/11/2026:** Chuông xem nhanh, trang danh sách/nội dung, đọc tất cả theo mốc tải và bộ lọc; áp dụng cả bốn vai trò. [Chi tiết](44_notification_inbox_and_preview.md).

**Trang nộp bài 23/11/2026:** Tách bài giảng viên giao và kết quả công việc nhóm, bản soạn lưu SQL, tệp và lịch sử/phản hồi; schema 020. [Chi tiết](43_assignment_submission_workspaces.md).

**Menu ngang và cảnh báo sớm 23/11/2026:** Lối tắt theo vai trò, hồ sơ/tệp cá nhân và đối chiếu tiến độ trước hạn; schema 019. [Chi tiết](42_header_navigation_and_early_progress.md).

**Giao diện vận hành 23/11/2026:** Câu chữ tự nhiên, bỏ nhãn xem thử khỏi luồng làm việc; giữ dữ liệu, quyền và trạng thái thực. [Chi tiết](41_operational_interface_copy.md).

**Tổng quan và checklist AI 21/11/2026:** Menu ngang theo vai trò, trung tâm công việc và checklist riêng cho người được giao; schema 018. [Luồng và hợp đồng](40_work_center_and_horizontal_menu.md).

**Chat và AI bình chọn 21/11/2026:** Giao diện theo ảnh mẫu, hội thoại/bảng tin, bốn loại bình chọn và trợ lý phân loại cục bộ; schema đến 017. [Luồng, quyền, API và kiểm chứng](39_group_chat_and_ai_polls.md).

**Gmail theo dự án mẫu 21/11/2026:** Đã có form cấu hình, verify/gửi thử, HTML, lịch sử và chính sách email mẫu được phép; schema đến 014. Hiện kiểm chứng bằng SMTP cục bộ. [Hướng dẫn hiện hành](38_gmail_from_shopping_reference.md).

**Cập nhật bảo mật/tài khoản 21/11/2026:** Chính sách theo đề tài, 28 tài khoản mẫu theo Word, khôi phục mật khẩu tạm ngẫu nhiên và SMTP thử nghiệm; schema đến 013. [Nguồn, luồng, API và kiểm chứng](37_privacy_accounts_and_password_recovery.md).

**Đường dẫn hiện hành 21/11/2026:** Website dùng /project-design/{vai-tro}/{man-chinh}/{man-con}; bốn vai trò có không gian riêng. /lam-viec là hợp đồng nội bộ/alias cũ. [Bản đồ URL, tương thích và kiểm chứng](36_role_based_web_routes.md).

> **Cập nhật 21/11/2026 — giữ ReactJS/Node.js:** Đã rà và điều chỉnh hộp yêu cầu theo role, kế hoạch chỉ đọc, quyền đề tài, enrollment đã thu hồi và bộ lọc dư. [35 — Rà soát mức phù hợp](35_project_fit_review.md).

> **Cập nhật 21/11/2026 — tất cả vai trò:** Đồng bộ giao diện student/lecturer/expert/admin, các mục học vụ/nhiệm vụ/yêu cầu, bộ lọc và thông báo. [34 — Giao diện tất cả vai trò](34_all_role_interface_consistency.md).

> **Cập nhật 21/11/2026 — danh mục học vụ:** Danh sách/form/chi tiết học kỳ và học phần, bộ lọc cơ bản/nâng cao, phân trang, ràng buộc thời gian/version/xóa và kiểm chứng tại [33 — Quản lý học kỳ/học phần](33_academic_catalog_management.md). Giữ bốn role, schema đến 012 và quyền học thuật hiện hành.

> **Hiện hành 19/11/2026:** Bốn role SQL: student, lecturer, expert, admin; leader theo nhóm. Đã có học vụ, báo cáo/đóng góp/điểm, chuyên gia và video. Luồng thật ở /lam-viec; gallery cũ là demo. Xem [30 — Triển khai theo Word](30_role_workflows_implementation.md) và [31 — Nguồn yêu cầu](31_user_functional_requirements_source.md). Baseline có ngày cũ phía dưới giữ để truy vết lịch sử.

> **Cập nhật 14/11/2026:** Workspace React/Node đã có auth cục bộ, SQL Server dev/test, khảo sát, chuyên gia và cộng tác nhóm. Các mô hình chấm điểm học phần cũ vẫn là thiết kế. [Bản triển khai, API và kiểm chứng](28_enhancement_implementation_and_operations.md).

**Yêu cầu nâng cấp 14/11/2026:** đã lưu form tại [25](25_enhancement_request.md); hiện trạng và kế hoạch tại [26](26_enhancement_audit_and_implementation_plan.md). Đã audit baseline; database, authentication và quyền raw-response đang chờ chốt theo mục 12 của form. Chưa triển khai hoặc nghiệm thu các phân hệ mới.

> Phiên bản thiết kế: 0.1, ngày 02/11/2026. Trạng thái: **DRAFT — NEEDS CONFIRMATION**. Bộ hồ sơ chỉ mô tả thiết kế; chưa có ứng dụng, cơ sở dữ liệu, kiểm thử ứng dụng hay triển khai.

## 1. Đề tài và mục tiêu

[SOURCE] **Xây dựng hệ thống hỗ trợ quản lý và đánh giá quá trình thực hiện dự án trong học phần Project Design tại UEF**.

[SOURCE] Sản phẩm là hệ thống web hỗ trợ giảng viên và sinh viên quản lý trọn quá trình thực hiện dự án: giao đề tài, lập nhóm, lập kế hoạch, phân công, thực hiện, báo cáo, khảo sát, phản hồi, đánh giá thành viên, đánh giá nhóm và tổng hợp kết quả. Hệ thống cần lưu được minh chứng và cung cấp giao diện phù hợp vai trò.

[PROPOSED] Mục tiêu thiết kế là tạo một hồ sơ nhất quán để xây dựng MVP có thể kiểm tra được quyền truy cập, lịch sử nộp bài và cách tính điểm. Hệ thống hỗ trợ người có thẩm quyền đánh giá; không tự ra quyết định điểm bằng AI.

## 2. Nguồn thực sự có và giới hạn bằng chứng

| Mã nguồn | Tài liệu/bằng chứng | Tình trạng và cách sử dụng |
|---|---|---|
| SRC-01 | [File hướng dẫn được người dùng chỉ định](Codex_Prompt_Tai_Lieu_Project_Design_UEF.md) | Đã đọc toàn bộ bản UTF-8. Mục 2 chứa phần yêu cầu chép lại từ ảnh; các nhãn [SOURCE] trong hồ sơ chỉ dẫn tới phần chép lại này. |
| SRC-02 | Ảnh gốc đề tài, kể cả đường dẫn dự kiến references/uef_project_design.png | Không tìm thấy trong workspace tại thời điểm khảo sát. Chưa xem ảnh, chưa đối chiếu trực tiếp nội dung ảnh. |
| SRC-03 | Master prompt riêng, kể cả references/master_prompt.txt hoặc “Văn bản đã dán (1).txt” | Không tìm thấy. Chỉ có file SRC-01 hướng dẫn cấu trúc/chất lượng. |
| SRC-04 | Code, README, mô hình hoặc tài liệu dự án trước đó | Trước khi lập hồ sơ, repo chỉ có SRC-01 và thư mục .git. Không có code ứng dụng để kiểm chứng hành vi. |
| SRC-05 | Nguồn kỹ thuật chính thức | Liệt kê cùng phạm vi kiểm chứng tại [nghiên cứu và tham khảo](03_research_and_references.md); không dùng làm quy định nghiệp vụ UEF. |

[SOURCE] Theo yêu cầu trong SRC-01, thiếu ảnh/master prompt không làm dừng việc lập tài liệu. Khi có ảnh, ưu tiên ảnh đề bài → thông tin bổ sung của người dùng → master prompt về cấu trúc → đề xuất kỹ thuật. Nếu có mâu thuẫn, ghi quyết định thay đổi và cập nhật traceability trước khi triển khai.

[NEEDS CONFIRMATION] Chưa có quy định chính thức về cách tính điểm, trọng số, hạn nộp, lịch học, ẩn danh, lưu trữ dữ liệu hoặc tài khoản tích hợp của UEF. Các giá trị thiết kế bên dưới là đề xuất và dữ liệu minh họa.

## 3. Đối chiếu phần yêu cầu chép lại

Đây là đối chiếu với **bản chép trong SRC-01**, không phải kết quả đọc ảnh gốc.

| Nội dung [SOURCE] | Thiết kế đáp ứng | Giới hạn chưa được nguồn quy định |
|---|---|---|
| Quản lý đề tài và nhóm | Danh sách đề tài trong học phần, giao đề tài, nhóm và thành viên | Một đề tài được dùng cho bao nhiêu nhóm; quyền tự đăng ký |
| Nhóm 3–5 thành viên | Nhóm Draft có thể đang tuyển; chỉ kích hoạt khi đủ 3–5 người | Ai duyệt nhóm, xử lý thiếu người sau khi kích hoạt |
| Phân công nhiệm vụ | Kế hoạch, mốc, nhiệm vụ, người phụ trách và tiến độ | Quyền trưởng nhóm và công thức tổng hợp tiến độ |
| Theo dõi tiến độ, báo cáo định kỳ | Báo cáo theo kỳ, phiên bản bất biến sau nộp, phản hồi | Chu kỳ, hạn nộp, chính sách nộp muộn |
| Lưu minh chứng | Metadata trong DB, file riêng tư, kiểm tra quyền tải | Loại file, dung lượng và thời gian giữ |
| Đóng góp thành viên | Đánh giá trong phạm vi nhóm, chống trùng và tự chấm theo chế độ | Đồng đẳng/tự đánh giá/giảng viên; có quy đổi điểm hay không |
| Đánh giá theo rubric | Rubric có phiên bản, tiêu chí, trọng số và phép tính xác định | Thang điểm, trọng số, người chốt/công bố |
| Khảo sát nhiều đối tượng | Câu hỏi, lời mời, một lần phản hồi, tổng hợp theo quyền | Ẩn danh, nhóm người được xem dữ liệu thô, ngưỡng thống kê |
| Dashboard tổng hợp kết quả | Bộ lọc học phần/nhóm/đề tài/thời gian; số liệu theo vai trò | Bộ KPI chuẩn và hình thức xuất báo cáo |

## 4. Phạm vi và người dùng

| Actor | Căn cứ | Phạm vi dự kiến |
|---|---|---|
| Giảng viên phụ trách học phần — Instructor | [SOURCE] | Quản lý đề tài, nhóm, phản hồi, rubric, đánh giá, khảo sát và dashboard trong học phần được phân công |
| Sinh viên — Student | [SOURCE] | Tham gia nhóm, kế hoạch/nhiệm vụ, báo cáo/minh chứng, khảo sát và xem kết quả được công bố |
| Giảng viên chuyên môn/người phản biện — Reviewer | [SOURCE] Có đối tượng giảng viên chuyên môn cung cấp phản hồi; [PROPOSED] tách quyền Reviewer | Chỉ đọc/nhận xét nhóm qua ReviewerAssignments và trả lời khảo sát được mời; không chấm tiêu chí/công bố |
| Đối tượng khảo sát bên ngoài — Respondent | [SOURCE] | Chỉ trang khảo sát từ lời mời còn hiệu lực, không vào học phần/nhóm |
| Quản trị viên — Admin | [PROPOSED] [NEEDS CONFIRMATION] | Cấp tài khoản, học phần, danh sách tham gia, phân công; quyền quản trị kỹ thuật không mặc nhiên được xem điểm/khảo sát thô |

[PROPOSED] Trưởng nhóm là quyền gắn với một nhóm, không phải global role. Một tài khoản có thể giữ nhiều vai trò nhưng mọi hành động phải kiểm tra học phần, nhóm và bản ghi cụ thể.

## 5. MVP và giai đoạn sau

**MVP nghiệp vụ [SOURCE]:** đề tài/nhóm 3–5, kế hoạch và nhiệm vụ, báo cáo/phiên bản/phản hồi, minh chứng, rubric/đánh giá, đóng góp thành viên, khảo sát và dashboard.

**MVP hỗ trợ [PROPOSED]:** đăng nhập và quản lý phạm vi học phần, lời mời nhóm, audit thao tác nhạy cảm, sao lưu/khôi phục và triển khai có kiểm soát. Đây là điều kiện vận hành an toàn cho chức năng nguồn, không phải yêu cầu xác nhận đã có từ ảnh.

**Giai đoạn sau [PROPOSED] [NEEDS CONFIRMATION]:** xuất CSV/Excel/PDF theo nhu cầu, email/push, SSO/SIS/LMS, SPA/mobile, kho mẫu rubric nâng cao, quản lý nhiều người phản biện. Chỉ thêm khi có nhu cầu và khả năng vận hành.

**Ngoài MVP:** thanh toán, quản lý đào tạo toàn trường, chấm điểm tự động bằng AI, huấn luyện trên dữ liệu người học, RAG, MLOps, microservices. [NOT APPLICABLE] AI không cần thiết để thực hiện các phép tính rubric xác định.

## 6. Luồng sử dụng xuyên suốt

[PROPOSED] Giảng viên công bố danh mục đề tài trong học phần trước khi nhóm được lập; giao đề tài cụ thể cho nhóm hợp lệ sau khi nhóm kích hoạt. Cách này thể hiện được luồng “giảng viên giao đề tài → sinh viên lập nhóm” từ nguồn mà không tạo FK tới một nhóm chưa tồn tại.

1. Admin chuẩn bị học phần, giảng viên và danh sách sinh viên; người dùng đăng nhập.
2. Giảng viên tạo/công bố đề tài và cấu hình quy tắc học phần.
3. Sinh viên lập nhóm Draft, mời thành viên; đủ 3–5 người mới kích hoạt. Giảng viên giao đề tài.
4. Nhóm lập kế hoạch và các mốc, phân công nhiệm vụ; người được giao cập nhật tiến độ.
5. Nhóm nộp báo cáo với phiên bản và minh chứng sạch; giảng viên phản hồi/yêu cầu sửa/duyệt.
6. Nhóm hoặc giảng viên tạo khảo sát theo quyền; người được mời phản hồi; chỉ thống kê được phép được chia sẻ.
7. Thành viên/giảng viên đánh giá đóng góp theo cấu hình đã duyệt; giảng viên chấm rubric, rà soát, chốt và công bố.
8. Dashboard tổng hợp theo quyền; sinh viên chỉ xem điểm của mình/nhóm đã công bố.

## 7. Giả định và điều kiện thành công

| Nội dung | Phân loại | Cách kiểm chứng |
|---|---|---|
| Có đầu mối giảng viên phê duyệt nghiệp vụ và người quản trị vận hành | [ASSUMPTION] | Xác nhận người chịu trách nhiệm trước M1 |
| Có danh sách tham gia học phần được phép sử dụng | [ASSUMPTION] | Chủ dữ liệu duyệt mẫu nhập và mục đích xử lý |
| .NET/SQL Server phù hợp kỹ năng và môi trường triển khai | [PROPOSED] | Kiểm tra năng lực nhóm, license và staging; chưa cam kết chi phí |
| Kế hoạch bảo mật phù hợp dữ liệu sinh viên | [PROPOSED] | UAT phân quyền, kiểm tra truy cập chéo, xác nhận retention |
| MVP đạt luồng đầu cuối và điểm tính tay khớp tuyệt đối | [PROPOSED] | Các test tương ứng trong [chiến lược kiểm thử](11_testing_strategy.md) |
| Mục tiêu hiệu năng và khả dụng có thể đo được | [PROPOSED] [NEEDS CONFIRMATION] | Đo trên môi trường được ghi cấu hình; xem [kế hoạch đánh giá](07_experiment_and_evaluation.md) |

Chưa có baseline thực đo, ngân sách được duyệt hoặc lịch triển khai cam kết. Không coi việc hoàn tất tài liệu là bằng chứng ứng dụng đã hoạt động.

## 8. Đọc tiếp và quản lý thay đổi

Đọc [yêu cầu và traceability](01_requirements.md), [kiến trúc](04_system_architecture.md), [thiết kế dữ liệu](06_dataset_and_data_pipeline.md), [lộ trình](10_implementation_roadmap.md), [câu hỏi chờ xác nhận](20_open_questions.md). Mọi quyết định nghiệp vụ thay đổi cần nêu người duyệt, ngày hiệu lực, ảnh hưởng tới yêu cầu/API/test/dữ liệu và ADR liên quan.
