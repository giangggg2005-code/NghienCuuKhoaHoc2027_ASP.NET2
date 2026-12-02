# 01 — Yêu cầu nghiệp vụ và đặc tả hệ thống

> **Rà soát 26/11/2026:** Đối chiếu 76 mục chức năng Word và yêu cầu bổ sung; khôi phục bàn giao trưởng tạm thời trước khi rời, xử lý lời mời trùng và đồng bộ yêu cầu tham gia. [Ma trận, kiểm thử và các điều kiện chưa nghiệm thu thực tế](52_requirements_and_group_workflow_audit.md). Không suy đạt 100% từ số ca kiểm thử.

> **Phân cấp mới 26/11/2026:** Học phần là danh mục độc lập; mỗi lớp học phần thuộc một học phần và một học kỳ. Ghi danh/nhóm/nhiệm vụ/điểm theo lớp; các ID courses cũ được giữ làm ID lớp. [Mô hình, quyền, schema 022 và API/UI hiện hành](51_subjects_course_classes_and_semesters.md) thay cách gộp học phần và lớp ở nội dung lịch sử phía dưới.

> **Cập nhật 27/11/2026:** Chỉ một mô hình nhóm trong lớp học phần; tên/mô tả thể hiện mục đích, mọi nhóm dùng cùng chức năng và cách mời thành viên, không giới hạn membership theo loại. [Hợp đồng hiện hành và kiểm chứng](57_untyped_group_model.md) thay quy tắc Project/Class/Council/Collaboration cũ.

> Cập nhật 23/11/2026: [43 — giao diện nộp bài, bản soạn, lịch sử và quyền](43_assignment_submission_workspaces.md) là bổ sung hiện hành cho bài giảng viên và nhiệm vụ nhóm.

> Cập nhật 23/11/2026: menu ngang mở rộng và cảnh báo sớm theo kế hoạch đã triển khai theo [42 — luồng, thuật toán, quyền và API](42_header_navigation_and_early_progress.md). Đây là bổ sung mới; giới hạn AI/notifications trong baseline cũ phía dưới không thay hiện trạng mới.

**Tổng quan và checklist AI 21/11/2026:** Menu ngang theo vai trò, trung tâm công việc và checklist riêng cho người được giao; schema 018. [Luồng và hợp đồng](40_work_center_and_horizontal_menu.md).

**Chat và AI bình chọn 21/11/2026:** Giao diện theo ảnh mẫu, hội thoại/bảng tin, bốn loại bình chọn và trợ lý phân loại cục bộ; schema đến 017. [Luồng, quyền, API và kiểm chứng](39_group_chat_and_ai_polls.md).

**Gmail theo dự án mẫu 21/11/2026:** Đã có form cấu hình, verify/gửi thử, HTML, lịch sử và chính sách email mẫu được phép; schema đến 014. Hiện kiểm chứng bằng SMTP cục bộ. [Hướng dẫn hiện hành](38_gmail_from_shopping_reference.md).

**Cập nhật bảo mật/tài khoản 21/11/2026:** Chính sách theo đề tài, 28 tài khoản mẫu theo Word, khôi phục mật khẩu tạm ngẫu nhiên và SMTP thử nghiệm; schema đến 013. [Nguồn, luồng, API và kiểm chứng](37_privacy_accounts_and_password_recovery.md).

**Đường dẫn hiện hành 21/11/2026:** Website dùng /project-design/{vai-tro}/{man-chinh}/{man-con}; bốn vai trò có không gian riêng. /lam-viec là hợp đồng nội bộ/alias cũ. [Bản đồ URL, tương thích và kiểm chứng](36_role_based_web_routes.md).

> **Cập nhật 21/11/2026 — giữ ReactJS/Node.js:** Đã rà và điều chỉnh hộp yêu cầu theo role, kế hoạch chỉ đọc, quyền đề tài, enrollment đã thu hồi và bộ lọc dư. [35 — Rà soát mức phù hợp](35_project_fit_review.md).

> **Cập nhật 21/11/2026 — tất cả vai trò:** Đồng bộ giao diện student/lecturer/expert/admin, các mục học vụ/nhiệm vụ/yêu cầu, bộ lọc và thông báo. [34 — Giao diện tất cả vai trò](34_all_role_interface_consistency.md).

> **Cập nhật 21/11/2026 — danh mục học vụ:** Danh sách/form/chi tiết học kỳ và học phần, bộ lọc cơ bản/nâng cao, phân trang, ràng buộc thời gian/version/xóa và kiểm chứng tại [33 — Quản lý học kỳ/học phần](33_academic_catalog_management.md). Giữ bốn role, schema đến 012 và quyền học thuật hiện hành.

> **Hiện hành 19/11/2026:** Word và ma trận Pxxx là yêu cầu hiện hành: password minimum 6 có chữ hoa/ký tự đặc biệt, file 50 MB, invitation 3 ngày; bầu/duyệt nhóm trước đề tài; admin rubric, giảng viên nhập điểm cá nhân. Xem [30 — Triển khai theo Word](30_role_workflows_implementation.md) và [31 — Nguồn yêu cầu](31_user_functional_requirements_source.md). Baseline có ngày cũ phía dưới giữ để truy vết lịch sử.

> **Cập nhật 14/11/2026:** Form nâng cấp đã được triển khai với các quyết định chủ dự án xác nhận; traceability bổ sung ở cuối tài liệu. [Bản triển khai, API và kiểm chứng](28_enhancement_implementation_and_operations.md).

> Baseline thiết kế 0.1 — 02/11/2026. [SOURCE] chỉ phần yêu cầu chép lại trong [prompt](Codex_Prompt_Tai_Lieu_Project_Design_UEF.md). Mọi cơ chế, quyền, trạng thái, ngưỡng và dữ liệu chi tiết chưa có trong nguồn đều là [PROPOSED] [NEEDS CONFIRMATION]. Đây là thiết kế, chưa có chức năng được triển khai.

## 1. Quy ước và mục tiêu BRD

Các nhãn: **[SOURCE]** = bản chép yêu cầu; **[PROPOSED]** = giải pháp đề xuất; **[ASSUMPTION]** = giả định làm việc; **[NEEDS CONFIRMATION]** = cần chủ nghiệp vụ xác nhận; **[NOT APPLICABLE]** = không áp dụng.

BR là nhu cầu nghiệp vụ; FR là yêu cầu chức năng; NFR là yêu cầu phi chức năng; RULE là quy tắc dùng chung; UC/UI/API/TC lần lượt là ca sử dụng/màn hình/hợp đồng/kiểm thử. Mã API thể hiện một family thao tác, không có nghĩa mỗi family chỉ có một endpoint.

| ID | Nhu cầu [SOURCE] | Kết quả cần quan sát |
|---|---|---|
| BR-01 | Quản lý vòng đời dự án học phần | Đi được luồng đề tài → nhóm → kế hoạch → thực hiện → báo cáo → tổng hợp |
| BR-02 | Theo dõi trách nhiệm và minh chứng | Biết người phụ trách, lịch sử nộp/nhận xét và minh chứng liên quan |
| BR-03 | Đánh giá nhóm/thành viên theo rubric | Giải thích được tiêu chí và phép tính; công bố bởi người có thẩm quyền |
| BR-04 | Thu thập khảo sát và phản hồi | Mời đúng đối tượng, ghi phản hồi hợp lệ và tổng hợp theo quyền |
| BR-05 | Dashboard tổng hợp kết quả | Số liệu đúng phạm vi học phần/nhóm và trạng thái công bố |

[PROPOSED] Đầu mối phê duyệt nghiệp vụ là giảng viên phụ trách hoặc người được trường chỉ định. Chưa có xác nhận về tên người, quy chế đánh giá hay ngày bắt đầu học phần.

## 2. Danh mục FR và user stories

| ID | Phân hệ / user story | Căn cứ và phạm vi |
|---|---|---|
| FR-001 | Là người dùng, tôi đăng nhập/đăng xuất để dùng chức năng theo quyền | [PROPOSED] MVP hỗ trợ; không giả định có SSO |
| FR-002 | Là Admin, tôi tạo học phần, gán giảng viên và danh sách tham gia | [PROPOSED] MVP hỗ trợ |
| FR-003 | Là giảng viên, tôi quản lý và giao đề tài cho nhóm hợp lệ | [SOURCE] chức năng; [PROPOSED] cơ chế duyệt/giao |
| FR-004 | Là sinh viên, tôi tạo nhóm và xin kích hoạt; giảng viên có thể lưu trữ nhóm | [SOURCE] nhóm 3–5; [PROPOSED] vòng đời |
| FR-005 | Là trưởng nhóm, tôi mời sinh viên; người được mời tự chấp thuận | [PROPOSED] hỗ trợ quản lý nhóm |
| FR-006 | Là nhóm, tôi lập kế hoạch và mốc để điều phối dự án | [SOURCE] lập kế hoạch; [PROPOSED] cấu trúc |
| FR-007 | Là trưởng nhóm/người được giao, tôi phân công và cập nhật nhiệm vụ | [SOURCE] |
| FR-008 | Là nhóm, tôi nộp báo cáo định kỳ và sửa bằng phiên bản mới | [SOURCE] báo cáo; [PROPOSED] phiên bản |
| FR-009 | Là giảng viên, tôi nhận xét, yêu cầu sửa hoặc duyệt báo cáo | [SOURCE] phản hồi; [PROPOSED] trạng thái |
| FR-010 | Là thành viên, tôi lưu/tải minh chứng được phép truy cập | [SOURCE] |
| FR-011 | Là giảng viên, tôi cấu hình rubric có phiên bản để dùng nhất quán | [SOURCE] rubric; [PROPOSED] phiên bản/trọng số |
| FR-012 | Là giảng viên, tôi chấm, chốt và công bố kết quả rubric | [SOURCE] đánh giá; [PROPOSED] quy trình |
| FR-013 | Là thành viên/giảng viên, tôi đánh giá đóng góp theo vòng được mở | [SOURCE] đóng góp; [PROPOSED] đồng đẳng và chế độ khác |
| FR-014 | Là giảng viên/nhóm được phép, tôi thiết kế khảo sát và mời đối tượng | [SOURCE] |
| FR-015 | Là người được mời, tôi gửi một phản hồi hợp lệ cho khảo sát | [SOURCE] phản hồi; [PROPOSED] token một lần |
| FR-016 | Là người dùng, tôi xem dashboard đúng phạm vi và quyền công bố | [SOURCE] |
| FR-017 | Là đầu mối được phép, tôi tra audit các thay đổi nhạy cảm | [PROPOSED] MVP hỗ trợ |
| FR-018 | Là người vận hành, tôi sao lưu/khôi phục DB và file | [PROPOSED] MVP vận hành; không là nút khôi phục tùy ý trong web |
| FR-019 | Là giảng viên, tôi xuất báo cáo theo định dạng được duyệt | [PROPOSED] **FUTURE**, chưa cam kết CSV/Excel/PDF |
| FR-020 | Là người dùng, tôi nhận thông báo qua kênh được duyệt | [PROPOSED] **FUTURE**, chưa cam kết email/push |

## 3. Quy tắc nghiệp vụ dùng chung

Toàn bộ cách thực hiện dưới đây là [PROPOSED] [NEEDS CONFIRMATION], ngoại trừ giới hạn nhóm 3–5 có trong phần chép nguồn.

| ID | Quyết định thiết kế và kiểm soát |
|---|---|
| RULE-01 | Nhóm Draft có 1–5 thành viên đang tham gia; chỉ kích hoạt Active khi có **3–5**. Nhóm dưới 3 vẫn là Draft, không nhận đề tài/nộp báo cáo; từ chối thêm người thứ 6. |
| RULE-02 | Mỗi sinh viên chỉ có một membership còn hiệu lực trong một học phần, kể cả nhóm Draft. Membership đã kết thúc giữ lịch sử, không tính hiện hành. |
| RULE-03 | GroupMembers.IsLeader đánh dấu trưởng nhóm, không tạo global role. Mời không tự tạo membership. Chấp thuận kiểm tra enrollment, membership trùng, lời mời còn hạn và sức chứa trong cùng transaction; race cuối cùng chỉ một yêu cầu thắng. |
| RULE-04 | Giảng viên được phân công học phần duyệt kích hoạt và giao đề tài. Mặc định một đề tài hiện hành/nhóm, một nhóm hiện hành/đề tài; chính sách tái sử dụng đề tài phải cấu hình/duyệt trước. |
| RULE-05 | Trưởng nhóm lập kế hoạch, sửa task details và phân công; assignee cập nhật tiến độ nhiệm vụ của mình. Instructor giám sát trong scope, được mở lại task Done hoặc hủy task chưa Done theo action hợp lệ có lý do/audit; không có quyền sửa thay kế hoạch hoặc progress tùy ý. Cancelled là trạng thái kết thúc, không mở lại trong MVP. |
| RULE-06 | Phiên bản báo cáo Submitted trở đi bất biến về nội dung/minh chứng. RevisionRequested cho phép tạo phiên bản Draft mới, tăng số phiên bản; không ghi đè bản đã nộp. |
| RULE-07 | File nằm ngoài vùng public. Chỉ file đã kiểm tra Clean và qua authorization theo resource mới được đính kèm/tải; Rejected/Quarantined không được phục vụ. |
| RULE-08 | Trọng số tiêu chí dùng decimal, tổng chính xác bằng 1. Rubric đã Active/được dùng không sửa tại chỗ; tạo phiên bản mới và giữ snapshot của đánh giá cũ. |
| RULE-09 | Điểm rubric chuẩn hóa 0..10; tính bằng decimal, chuẩn hóa raw ở 9 chữ số thập phân bằng MidpointRounding.AwayFromZero. Từ raw đã chuẩn hóa, làm tròn kết quả hiển thị cuối một lần ở 2 chữ số bằng AwayFromZero; không làm tròn từng thành phần về 2 chữ số trước khi cộng. Thiếu tiêu chí không tự coi bằng 0. |
| RULE-10 | Chỉ Instructor được phân công học phần chốt và công bố điểm. Reviewer chỉ đọc/nhận xét nhóm được giao, không nhập điểm tiêu chí hoặc chốt/công bố. Sửa điểm sau công bố tạo revision và lý do, không thay lịch sử. |
| RULE-11 | Chế độ peer review không cho tự chấm, unique theo vòng/người chấm/người được chấm. Vòng đã đóng không sửa. MVP chỉ có Kind=Peer hoặc Instructor, cấm tự chấm. Tự đánh giá là phương án FUTURE, chỉ thêm bằng thiết kế riêng nếu được duyệt. |
| RULE-12 | Token khảo sát có thời hạn, lưu băm; một lời mời chỉ được tiêu thụ một lần. Gửi đáp án và tiêu thụ token nguyên tử; gửi đồng thời không tạo hai phản hồi. |
| RULE-13 | Khảo sát Anonymous không có FK từ response tới invitation/user và không trả danh sách liên kết. Không hứa ẩn danh tuyệt đối vì timing/nội dung có thể suy đoán. Ngưỡng minAggregateCount đề xuất 5, cần được duyệt; nhóm chỉ có 4 phản hồi không được chia sẻ thống kê cho Student/trưởng nhóm. |
| RULE-14 | Quyền = role phù hợp **và** phạm vi học phần/nhóm/resource **và** trạng thái cho phép. Không suy quyền từ ID trên URL hoặc global role đơn lẻ. |
| RULE-15 | Mutation kiểm tra rowversion. Stale token trả 409 Conflict, giao diện cho tải lại và so sánh, không tự ghi đè. |
| RULE-16 | Server dùng UTC để xét hạn, UI hiển thị Asia/Ho_Chi_Minh. Mặc định đề xuất cho nộp muộn và gắn cờ IsLate, không tự trừ điểm; lịch/hạn/chính sách cần duyệt. |
| RULE-17 | Audit mutation nhạy cảm ghi cùng transaction nghiệp vụ; không chứa mật khẩu/token thô/câu trả lời ẩn danh. Ghi actor, scope, action, target, correlation và lý do phù hợp. |
| RULE-18 | Retention, lưu trữ và xóa/ẩn dữ liệu có cấu hình và người duyệt. Không đặt số năm chính thức khi chưa có quy chế; không xóa hồ sơ đang có tranh chấp/hold. |
| RULE-19 | Chỉ Instructor phụ trách được archive nhóm; trưởng nhóm không tự giải tán nhóm đang Active. Không cascade xóa báo cáo/minh chứng/điểm; xử lý membership kết thúc có audit. |
| RULE-20 | Dashboard hiển thị riêng G = điểm nhóm, I = điểm cá nhân, C = đóng góp theo chế độ được duyệt. Công thức điểm tổng học phần bị vô hiệu hóa tới khi cấu hình và người duyệt được xác nhận; không mặc định cộng G/I/C. |

### Bảng quyết định nhóm

| Tình huống | Hành vi đề xuất | Kết quả |
|---|---|---|
| Tạo nhóm lần đầu, người tạo có enrollment và chưa có nhóm | Tạo Draft, gán người tạo làm trưởng nhóm | 1 thành viên; chờ tuyển |
| Draft 2 người xin Active | Từ chối, nêu còn thiếu tối thiểu 1 người | 422 GROUP_SIZE_INVALID |
| Draft 3, 4 hoặc 5 người xin Active | Instructor kiểm tra và duyệt | Active nếu mọi membership hợp lệ |
| Draft/Active đã 5, người thứ 6 chấp nhận | Transaction từ chối | 409 GROUP_FULL; lời mời chưa tiêu thụ như đã tham gia |
| Sinh viên có membership hiện hành ở nhóm khác cùng học phần | Từ chối tạo/tham gia nhóm mới | 409 GROUP_MEMBERSHIP_CONFLICT |
| Thành viên Active xin rời làm còn 2 người | Chưa cho tự rời; Instructor điều chỉnh có audit | Không âm thầm duy trì nhóm Active trái 3–5 |
| Instructor cần thay người/giải tán nhóm | Kiểm tra tác động điểm/báo cáo, xử lý trong transaction và archive khi cần | Giữ lịch sử; cần xác nhận quy trình ngoại lệ |

[NEEDS CONFIRMATION] Nếu cho phép ngoại lệ nhóm dưới 3 vì lý do học vụ, phải có quyền đặc biệt, quyết định và lịch sử riêng; thiết kế mặc định không tự bỏ giới hạn nguồn.

## 4. Ca sử dụng và tiêu chí nghiệm thu

Các luồng sau đều áp dụng RULE-14, RULE-15 cho mutation có version, và RULE-17 cho thay đổi nhạy cảm. Quy ước HTTP: chưa đăng nhập 401; thiếu role 403; tài nguyên ngoài scope 404; validation 422; sai trạng thái/concurrency 409. Các mã lỗi là thiết kế; hợp đồng chi tiết tại [13](13_api_and_interface_contracts.md).

### UC-001 — Đăng nhập và kết thúc phiên (FR-001)

- **Actor/điều kiện trước:** người dùng có tài khoản còn hiệu lực; endpoint đăng nhập cho phép anonymous.
- **Luồng chính:** nhập định danh/mật khẩu → server xác thực → tạo cookie phiên an toàn → điều hướng danh sách học phần đúng quyền; đăng xuất hủy phiên hiện tại.
- **Thay thế:** thông tin sai trả thông báo chung; tài khoản bị khóa theo policy hiển thị hướng dẫn liên hệ. SSO chỉ xem xét giai đoạn sau.
- **Lỗi/ngoại lệ:** CSRF token thiếu ở form mutation bị từ chối; không ghi mật khẩu vào log. Hết phiên khi đang sửa yêu cầu đăng nhập lại.
- **Hậu điều kiện:** chỉ người xác thực có session; role không tự cấp từ input.
- **Nghiệm thu:** TC-001 đăng nhập hợp lệ/đăng xuất; TC-002 dữ liệu sai và truy cập bảo vệ bị từ chối, không tiết lộ tài khoản tồn tại.

### UC-002 — Thiết lập học phần và danh sách (FR-002)

- **Actor/điều kiện trước:** Admin được cấp quyền quản trị; mã học phần và giảng viên hợp lệ.
- **Luồng chính:** tạo CourseOffering → gán Instructor → thêm Enrollment cho sinh viên → người được gán nhìn thấy đúng học phần.
- **Thay thế:** sửa thông tin trước khóa học; nhập danh sách bằng quy trình kiểm tra trước, chưa giả định tích hợp SIS.
- **Lỗi/ngoại lệ:** mã trùng, người không tồn tại hoặc enrollment trùng bị từ chối; import có preview lỗi, không âm thầm tạo tài khoản.
- **Hậu điều kiện:** scope có người chịu trách nhiệm; không cấp quyền xem điểm cho Admin chỉ vì tạo học phần.
- **Nghiệm thu:** TC-003 tạo và phân công thành công; TC-004 trùng/ngoài quyền không gây dữ liệu một phần.

### UC-003 — Quản lý và giao đề tài (FR-003)

- **Actor/điều kiện trước:** Instructor phụ trách; nhóm Active cùng học phần; đề tài khả dụng.
- **Luồng chính:** tạo/công bố Topic → chọn nhóm → kiểm tra RULE-04 → giao đề tài hiện hành → nhóm xem được đề tài.
- **Thay thế:** trước khi lập nhóm, giảng viên công bố danh mục để sinh viên tham khảo; tự đăng ký đề tài chỉ khi policy được duyệt, vẫn cần giao/duyệt đúng thẩm quyền.
- **Lỗi/ngoại lệ:** Topic thuộc học phần khác trả 404; nhóm Draft hoặc đề tài đã dùng theo policy mặc định trả 409; race giao cùng đề tài chỉ một transaction thành công.
- **Hậu điều kiện:** liên kết nhóm–đề tài hợp lệ, có audit.
- **Nghiệm thu:** TC-005 giao đúng nhóm; TC-006 chặn giao chéo scope/trùng, không thay liên kết trước.

### UC-004 — Tạo, kích hoạt và archive nhóm (FR-004)

- **Actor/điều kiện trước:** Student có enrollment; Instructor duyệt và archive.
- **Luồng chính:** Student tạo Draft có mình làm trưởng nhóm → tuyển thành viên qua UC-005 → Instructor kiểm tra 3–5 và duyệt Active → lưu audit.
- **Thay thế:** Draft 1–2 tiếp tục tuyển, không nhận đề tài; archive theo RULE-19 giữ toàn bộ lịch sử.
- **Lỗi/ngoại lệ:** đã có nhóm hiện hành, quá 5, dưới 3 khi kích hoạt, Student tự archive Active đều bị từ chối.
- **Hậu điều kiện:** Active luôn hợp lệ theo chính sách đã duyệt; membership không trùng.
- **Nghiệm thu:** TC-007 ranh giới 3/4/5 kích hoạt được; TC-008 2/6 hoặc archive trái quyền thất bại.

### UC-005 — Mời và nhận thành viên (FR-005)

- **Actor/điều kiện trước:** trưởng nhóm được phép mời; người nhận thuộc cùng học phần.
- **Luồng chính:** tạo GroupInvitation có hạn → người nhận xem → chấp thuận → transaction kiểm tra invitation/enrollment/membership/capacity → thêm member và tiêu thụ invitation.
- **Thay thế:** người nhận từ chối; trưởng nhóm thu hồi lời mời chưa dùng; quá hạn cần mời mới.
- **Lỗi/ngoại lệ:** token không hợp lệ trả thông báo chung; hai người tranh chỗ thứ 5 chỉ một thành công; không tự cấp membership khi chỉ mới được mời.
- **Hậu điều kiện:** mỗi người chỉ có một membership hiện hành/học phần; danh sách nhóm cập nhật.
- **Nghiệm thu:** TC-009 nhận lời mời hợp lệ; TC-010 duplicate/race/khác học phần bị chặn và không vượt 5.

### UC-006 — Kế hoạch và mốc (FR-006)

- **Actor/điều kiện trước:** trưởng nhóm Active có đề tài; Instructor cùng scope có quyền kiểm tra.
- **Luồng chính:** lập ProjectPlan → đặt Milestone, khoảng thời gian và đầu ra → lưu → thành viên xem kế hoạch nhóm.
- **Thay thế:** trưởng nhóm điều chỉnh trước khi có khóa nghiệp vụ; Instructor xem và yêu cầu nhóm sửa. Mốc có thể chưa có nhiệm vụ nhưng không cho ngày kết thúc trước bắt đầu.
- **Lỗi/ngoại lệ:** mốc ngoài kế hoạch, scope sai, nội dung rỗng hoặc stale version bị từ chối.
- **Hậu điều kiện:** kế hoạch có scope nhất quán và lịch sử sửa phù hợp.
- **Nghiệm thu:** TC-011 lưu kế hoạch/mốc; TC-012 dữ liệu ngày sai hoặc cập nhật cũ không ghi đè.

### UC-007 — Phân công và thực hiện nhiệm vụ (FR-007)

- **Actor/điều kiện trước:** trưởng nhóm phân công; assignee còn membership hiện hành; task thuộc kế hoạch nhóm.
- **Luồng chính:** tạo Task và assignment → assignee chuyển Todo sang InProgress → cập nhật % và minh chứng → Done khi đạt 100%.
- **Thay thế:** Blocked kèm lý do; trưởng nhóm/Instructor có thể mở lại Done về InProgress có lý do; Cancelled giữ lịch sử.
- **Lỗi/ngoại lệ:** giao người ngoài nhóm, cập nhật task người khác trái quyền, % ngoài 0..100 hoặc Done dưới 100 bị từ chối.
- **Hậu điều kiện:** trạng thái/% nhất quán, dashboard tính lại từ dữ liệu hợp lệ.
- **Nghiệm thu:** TC-013 phân công/cập nhật thành công; TC-014 permission, phần trăm và transition sai đều thất bại.

### UC-008 — Nộp và sửa báo cáo (FR-008)

- **Actor/điều kiện trước:** trưởng nhóm Active có đề tài; kỳ báo cáo đã cấu hình; file liên quan Clean.
- **Luồng chính:** tạo Draft phiên bản 1 → nhập kết quả/rủi ro/kế hoạch kỳ tới → gắn minh chứng → Submit → server ghi SubmittedAtUtc/IsLate và đóng băng nội dung.
- **Thay thế:** khi RevisionRequested, tạo Draft phiên bản n+1 sao chép nội dung phù hợp; bản cũ luôn đọc được theo quyền.
- **Lỗi/ngoại lệ:** sửa bản Submitted bị 409; file chưa Clean hoặc thuộc nhóm khác bị từ chối; chính sách mặc định cho nộp muộn và gắn cờ.
- **Hậu điều kiện:** nội dung/minh chứng bản nộp bất biến, không tạo bản nộp trùng khi retry.
- **Nghiệm thu:** TC-015 nộp và tạo revision; TC-016 chặn sửa trực tiếp hoặc đính kèm sai quyền.

### UC-009 — Phản hồi báo cáo (FR-009)

- **Actor/điều kiện trước:** Instructor phụ trách ra quyết định; Reviewer chỉ gửi Comment cho nhóm được ReviewerAssignments cấp. Báo cáo Submitted hoặc Reviewed hợp lệ.
- **Luồng chính:** đọc bản nộp → ghi Feedback → chuyển Reviewed → yêu cầu sửa với lý do hoặc Approved → nhóm thấy phản hồi.
- **Thay thế:** lưu nhận xét mà chưa quyết định; Reviewer chỉ append Comment theo assignment và không đổi trạng thái. RevisionRequested chỉ tạo vòng sửa, không mở khóa bản cũ.
- **Lỗi/ngoại lệ:** giảng viên ngoài scope, phản hồi thiếu lý do khi yêu cầu sửa, hoặc Approved rồi ghi đè quyết định bị từ chối.
- **Hậu điều kiện:** feedback gắn đúng report version, có actor và thời điểm.
- **Nghiệm thu:** TC-017 phản hồi và vòng sửa đúng; TC-018 trái quyền/transition sai không làm thay đổi trạng thái.

### UC-010 — Minh chứng riêng tư (FR-010)

- **Actor/điều kiện trước:** thành viên nhóm hoặc Instructor đúng scope; upload chưa được xem là an toàn.
- **Luồng chính:** kiểm tra allowlist PDF/PNG/JPEG, đề xuất 20 MiB/file và 100 MiB/nhóm → lưu quarantine tên sinh ngẫu nhiên → ghi metadata → scan/kiểm tra signature → Clean → tải qua endpoint kiểm tra policy.
- **Thay thế:** Rejected/Quarantined hiển thị lý do phù hợp, cho upload bản mới; file đã gắn bản nộp không bị xóa trực tiếp.
- **Lỗi/ngoại lệ:** sai loại/kích thước, path traversal, giả MIME, file nhiễm, ID nhóm khác đều bị từ chối; scanner lỗi thì fail closed.
- **Hậu điều kiện:** không có URL public trực tiếp; file và metadata được đối soát.
- **Nghiệm thu:** TC-019 file sạch đúng scope hoạt động; TC-020 file nguy hiểm/sai quyền không phục vụ.

### UC-011 — Cấu hình rubric (FR-011)

- **Actor/điều kiện trước:** Instructor phụ trách; thang/tiêu chí được phê duyệt nghiệp vụ.
- **Luồng chính:** tạo Draft rubric → khai tiêu chí, max score, trọng số decimal → validate tổng 1 → Active phiên bản → dùng để chấm.
- **Thay thế:** thay tiêu chí sau Active phải tạo phiên bản mới; kết quả cũ dùng snapshot cũ.
- **Lỗi/ngoại lệ:** tổng 0.99/1.01, max score không dương, thiếu tiêu chí hoặc sửa Active trực tiếp bị từ chối.
- **Hậu điều kiện:** rubric được dùng là bất biến và truy ngược được phiên bản.
- **Nghiệm thu:** TC-021 rubric hợp lệ kích hoạt; TC-022 trọng số sai/sửa bản dùng rồi thất bại.

### UC-012 — Chấm, chốt và công bố (FR-012)

- **Actor/điều kiện trước:** Instructor phụ trách; Reviewer chỉ nhận xét theo ReviewerAssignments; rubric Active; TargetType Group/Individual đúng scope; cá nhân qua TargetStudentUserId.
- **Luồng chính:** tạo Evaluation Draft → nhập đủ CriterionScore → tính điểm xác định → Instructor rà soát Finalized → Publish → người được phép xem kết quả.
- **Thay thế:** sửa điểm công bố tạo revision Draft, giữ kết quả cũ; khi revision mới được công bố thì bản cũ Superseded có lý do/audit.
- **Lỗi/ngoại lệ:** thiếu tiêu chí, điểm vượt max, Reviewer tự publish, stale version, hoặc công thức tổng chưa duyệt đều bị từ chối.
- **Hậu điều kiện:** điểm dựa snapshot, G/I tách riêng; sinh viên không xem Draft/Finalized; tổng học phần không tự bịa.
- **Nghiệm thu:** TC-023 tính tay và công bố đúng; TC-024 rounding, thiếu điểm, trái quyền và revision không làm lộ bản nháp.

### UC-013 — Đánh giá đóng góp (FR-013)

- **Actor/điều kiện trước:** người chấm thuộc chế độ/vòng đã mở; mục tiêu là thành viên hợp lệ trong cùng nhóm.
- **Luồng chính:** mở vòng theo policy → người chấm nhập đóng góp và nhận xét → kiểm tra RULE-11 → Submit → Instructor xem tổng hợp theo quyền.
- **Thay thế:** Instructor đánh giá riêng với C 0..10 và công bố có ApprovedBy/PublishedAt; peer chỉ tham khảo. Tự đánh giá nằm ngoài MVP.
- **Lỗi/ngoại lệ:** tự chấm trong peer, chấm người ngoài nhóm, gửi trùng tuple hoặc vòng đã đóng bị từ chối.
- **Hậu điều kiện:** một kết quả/round/reviewer/subject; C của Instructor hiển thị riêng cho đúng cá nhân sau công bố; peer không tự quy đổi thành C hoặc điểm học phần.
- **Nghiệm thu:** TC-025 peer hợp lệ được ghi; TC-026 tự chấm/trùng/vòng đóng bị chặn.

### UC-014 — Tạo khảo sát và lời mời (FR-014)

- **Actor/điều kiện trước:** Instructor hoặc trưởng nhóm được cho phép tạo; quyền phát hành cần Instructor cùng scope duyệt.
- **Luồng chính:** tạo Survey Draft → chọn chế độ Identified/Anonymous, thời gian, câu hỏi → kiểm tra cấu trúc → Instructor Open → sinh lời mời/token cho đối tượng.
- **Thay thế:** sao chép khảo sát thành Draft mới; Closed có thể xem thống kê, Archived chỉ lưu lịch sử; không đổi chế độ định danh sau Open.
- **Lỗi/ngoại lệ:** thiếu câu bắt buộc/cấu hình lựa chọn, thời gian sai, phát hành trái quyền bị từ chối; không gửi thông báo email tự động trong MVP.
- **Hậu điều kiện:** nội dung Open bất biến, lời mời có hạn và token chỉ lưu băm.
- **Nghiệm thu:** TC-027 tạo/mở/mời đúng; TC-028 mode/câu hỏi sai hoặc sửa Open bị chặn.

### UC-015 — Phản hồi khảo sát (FR-015)

- **Actor/điều kiện trước:** người được mời có token còn hạn; Survey Open và chưa tiêu thụ lời mời.
- **Luồng chính:** đọc khảo sát được mời → nhập đáp án → kiểm tra type/required/options → transaction tiêu thụ token và ghi response/answers → trả xác nhận.
- **Thay thế:** lỗi validation giữ form không ghi dữ liệu; Identified có liên kết định danh theo policy; Anonymous tách liên kết theo RULE-13.
- **Lỗi/ngoại lệ:** token sai/hết hạn/đã dùng, survey Closed, POST đồng thời đều không tạo thêm response; không trả danh sách người trả lời cho respondent.
- **Hậu điều kiện:** phản hồi hoàn chỉnh đúng một lần; log không chứa token/câu trả lời thô.
- **Nghiệm thu:** TC-029 đáp án hợp lệ được ghi; TC-030 duplicate/race/closed/ẩn danh không rò liên kết.

### UC-016 — Dashboard (FR-016)

- **Actor/điều kiện trước:** người dùng đã đăng nhập có scope; Instructor xem học phần của mình, Student chỉ nhóm và kết quả được phép.
- **Luồng chính:** chọn học phần/nhóm/đề tài/thời gian → server giới hạn scope trước aggregate → trả tỷ lệ hoàn thành, quá hạn, báo cáo, khảo sát, điểm được công bố.
- **Thay thế:** chưa có task hoặc tất cả Cancelled trả null và hiển thị “Chưa có nhiệm vụ tính tiến độ”, không coi 0/0 = 100%; bộ lọc không có dữ liệu hiển thị empty state.
- **Lỗi/ngoại lệ:** filter học phần/nhóm ngoài quyền trả 404; cache không được dùng khóa chung làm lộ dữ liệu; không hiển thị score Draft/Finalized.
- **Hậu điều kiện:** số liệu phản ánh dữ liệu hợp lệ; G/I/C riêng, chưa có công thức tổng cho tới khi duyệt.
- **Nghiệm thu:** TC-031 số đếm và filter khớp mẫu; TC-032 scope/grade suppression/cache không rò dữ liệu.

### UC-017 — Tra audit (FR-017)

- **Actor/điều kiện trước:** Admin vận hành hoặc Instructor được phép trong scope; log được ghi theo RULE-17.
- **Luồng chính:** tìm theo thời gian/action/correlation → xem metadata đã redact → đối chiếu sự kiện.
- **Thay thế:** mở incident theo correlation, chỉ người có quyền mới xem thêm metadata cần thiết; không tải câu trả lời Anonymous từ audit.
- **Lỗi/ngoại lệ:** query ngoài scope bị từ chối; payload nhạy cảm không được serialize tùy ý; audit write thất bại thì mutation nhạy cảm rollback.
- **Hậu điều kiện:** audit chỉ đọc ở ứng dụng, không xóa/sửa tùy ý; lưu dấu việc truy cập nhạy cảm khi policy yêu cầu.
- **Nghiệm thu:** TC-033 ghi và truy đúng metadata; TC-034 không lộ token/đáp án/điểm ngoài quyền.

### UC-018 — Sao lưu và khôi phục (FR-018)

- **Actor/điều kiện trước:** người vận hành được cấp quyền hệ thống; có maintenance approval và backup mã hóa.
- **Luồng chính:** tạo DB backup và snapshot/manifest file nhất quán → kiểm tra bản sao → phục hồi thử vào môi trường cách ly → đối soát FK/hash/file → ghi thời gian.
- **Thay thế:** backup thất bại báo động, giữ bản tốt trước; restore production theo runbook và thông báo được phê duyệt.
- **Lỗi/ngoại lệ:** backup thiếu file/khóa, checksum sai, DB/file lệch mốc hoặc không xác minh được thì không coi restore thành công.
- **Hậu điều kiện:** bằng chứng phục hồi đo được và quyền vận hành được kiểm soát; không tự tạo dữ liệu thật trong test.
- **Nghiệm thu:** TC-035 restore staging đối soát thành công; TC-036 bản lỗi bị phát hiện, không ghi đè production.

### UC-019 — Xuất báo cáo (FR-019, FUTURE)

- **Actor/điều kiện trước:** Instructor đúng scope; định dạng/cột dữ liệu và mục đích đã được duyệt.
- **Luồng chính dự kiến:** chọn bộ lọc → kiểm tra quyền → tạo file → tải bằng endpoint có quyền.
- **Thay thế:** khối lượng lớn có thể đưa job, nhưng chưa chọn giải pháp cho MVP.
- **Lỗi/ngoại lệ:** chống CSV formula injection, export điểm chưa công bố và lọc chéo scope.
- **Hậu điều kiện dự kiến:** file có hạn lưu và audit; chưa có chức năng triển khai.
- **Nghiệm thu dự kiến:** TC-037/TC-038 được **deferred**; không là gate MVP.

### UC-020 — Thông báo (FR-020, FUTURE)

- **Actor/điều kiện trước:** người nhận hợp lệ; kênh và chính sách opt-in/retention đã duyệt.
- **Luồng chính dự kiến:** sự kiện nghiệp vụ → tạo thông báo tối thiểu → gửi theo kênh → theo dõi trạng thái.
- **Thay thế:** retry có giới hạn/idempotency, không gửi trùng; trạng thái nghiệp vụ không phụ thuộc việc email gửi được.
- **Lỗi/ngoại lệ:** không đưa điểm/khảo sát thô vào email; link yêu cầu đăng nhập hoặc token đúng phạm vi.
- **Hậu điều kiện dự kiến:** thông báo đúng người, không chứa bí mật; chưa có kênh tự động trong MVP.
- **Nghiệm thu dự kiến:** TC-039/TC-040 **deferred**; không là gate MVP.

## 5. Mô hình Use Case và workflow

### Tổng quan theo nhu cầu

```mermaid
flowchart LR
    I["Instructor"] --> Topic["UC-003 Đề tài"]
    S["Student"] --> Group["UC-004/005 Nhóm"]
    Group --> Plan["UC-006/007 Kế hoạch và nhiệm vụ"]
    Topic --> Plan
    Plan --> Report["UC-008/010 Báo cáo và minh chứng"]
    Report --> Review["UC-009 Phản hồi"]
    I --> Review
    Review --> Eval["UC-011/012/013 Đánh giá"]
    Survey["UC-014/015 Khảo sát"] --> Eval
    S --> Survey
    I --> Survey
    R["Respondent / Reviewer"] --> Survey
    Eval --> Dash["UC-016 Tổng hợp"]
    I --> Dash
    S --> Dash
```

### Use Case theo actor và quyền hỗ trợ

```mermaid
flowchart TB
    A["Admin"] --> A1["UC-001 Đăng nhập"]
    A --> A2["UC-002 Học phần và enrollment"]
    A --> A3["UC-017 Audit vận hành"]
    O["Operator được cấp quyền"] --> A4["UC-018 Backup và restore"]
    I["Instructor theo học phần"] --> I1["UC-003/004 Đề tài, duyệt nhóm"]
    I --> I2["UC-009/011/012 Phản hồi, rubric, công bố"]
    I --> I3["UC-014/016 Khảo sát, dashboard"]
    S["Student theo membership"] --> S1["UC-004/005 Tạo và tham gia nhóm"]
    S --> S2["UC-006/007/008/010 Công việc và báo cáo"]
    S --> S3["UC-013/015/016 Đóng góp, trả lời, xem kết quả"]
    R["Reviewer được chỉ định"] --> R1["UC-009 Nhận xét nhóm được giao"]
    R --> R2["UC-015 Phản hồi khảo sát"]
    E["Respondent ngoài trường"] --> E1["UC-015 Chỉ khảo sát được mời"]
```

### Trạng thái Task

[PROPOSED] Task là trạng thái nghiệp vụ; “quá hạn” là cờ tính theo DueAtUtc và trạng thái chưa Done/Cancelled, không là trạng thái thay thế. Todo mặc định 0%; InProgress/Blocked 0..99%; Done bắt buộc 100%; Cancelled không tính mẫu số tiến độ. Tiến độ nhóm đề xuất là trung bình % của task không Cancelled, không trọng số; chưa có task trả null.

```mermaid
stateDiagram-v2
    [*] --> Todo
    Todo --> InProgress: assignee bắt đầu
    Todo --> Cancelled: leader hoặc instructor hủy
    InProgress --> Blocked: nêu trở ngại
    Blocked --> InProgress: gỡ trở ngại
    InProgress --> Done: hoàn thành 100
    InProgress --> Cancelled: leader hoặc instructor hủy
    Blocked --> Cancelled: leader hoặc instructor hủy
    Done --> InProgress: leader hoặc instructor mở lại
    Done --> [*]
    Cancelled --> [*]
```

### Trạng thái ProgressReport

[PROPOSED] Status nằm ở aggregate ProgressReports và phản ánh phiên bản hiện hành. ReportVersions giữ nội dung và SubmittedAt, Feedback/AuditLogs giữ lịch sử quyết định. Khi RevisionRequested, action tạo phiên bản mới tăng CurrentVersionNo và chuyển aggregate về Draft; nội dung bản cũ vẫn bất biến.

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Submitted: leader nộp
    Submitted --> Reviewed: instructor nhận xét
    Reviewed --> RevisionRequested: yêu cầu sửa có lý do
    Reviewed --> Approved: duyệt
    RevisionRequested --> Draft: action tạo phiên bản mới
    Approved --> [*]
```

### Trạng thái Survey

[PROPOSED] Câu hỏi, privacy mode và tập lựa chọn bất biến khi Open. Survey Closed không nhận POST mới kể cả form mở trước đó. Đến hạn đóng, server luôn xét deadline khi gửi, không phụ thuộc job đóng chạy đúng giờ.

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Open: instructor phát hành
    Open --> Closed: đến hạn hoặc instructor đóng
    Closed --> Archived: hết giai đoạn tổng hợp
    Archived --> [*]
```

### Trạng thái Evaluation

[PROPOSED] Finalized/Published là khóa nội dung. “Sửa điểm” tạo Evaluation revision mới. Bản Finalized cũ chuyển Superseded khi tạo revision; bản Published cũ chỉ chuyển Superseded khi revision mới Published trong cùng transaction. Trước đó người xem vẫn thấy kết quả Published hiện hành.

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Finalized: instructor chốt đủ tiêu chí
    Finalized --> Published: instructor công bố
    Finalized --> Superseded: tạo revision trước công bố
    Published --> Superseded: revision mới đã được công bố
    Superseded --> [*]
```

## 6. Ma trận CRUD/RBAC và ownership

[PROPOSED] C=create, R=read, U=update, D=archive/thu hồi hợp lệ, P=publish/finalize. “Scope” là học phần được phân công/enrollment; “Own” là nhóm/bản ghi được quyền. Mọi ô có quyền vẫn cần kiểm tra trạng thái. Không có quyền nào bỏ qua RULE-14.

| Tài nguyên / UI | Admin | Instructor | Trưởng nhóm | Student thường | Reviewer | Respondent |
|---|---|---|---|---|---|---|
| Tài khoản / UI-001 | C/R/U trạng thái tài khoản; không xem mật khẩu | R/U hồ sơ mình | R/U mình | R/U mình | R/U mình | Không cần account nếu token khảo sát |
| Học phần/enrollment / UI-002 | C/R/U/D quản trị | R scope | R scope | R scope | R tối thiểu khi được giao | — |
| Topic / UI-003 | Không có quyền nội dung mặc định | C/R/U/D/giao scope | R cùng học phần | R cùng học phần | R đề tài được giao | — |
| Group/member / UI-004/005 | Chỉ hỗ trợ kỹ thuật theo quy trình, không tự sửa nghiệp vụ | R/U/duyệt/archive scope | C Draft, R/U own, mời/thu hồi | R own, nhận lời mời mình | R nhóm được giao nếu cần | — |
| Plan/task / UI-006/007 | — | R scope; task reopen Done/cancel có lý do/audit | C/R/U kế hoạch, task details/assignment own; progress chỉ khi là assignee, trừ reopen/cancel có lý do | R own, U progress task được giao | R phần được chỉ định | — |
| Report/feedback / UI-008/009 | — | R, C feedback, U quyết định scope | C/R/U Draft, Submit own | R own; không sửa bản nộp | R bản được chỉ định; C Comment theo assignment, không decision | — |
| Evidence / UI-010 | Không tự đọc file riêng | R scope, xử lý nghiệp vụ có lý do | C/R own | C/R own theo policy | R file được chỉ định | — |
| Rubric / UI-011 | — | C/R/U Draft, Active scope | R tiêu chí rubric áp dụng đã công khai | R tiêu chí rubric áp dụng đã công khai | — | — |
| Evaluation / UI-012 | — | C/R/U Draft, P scope | R G nhóm theo membership snapshot Published và điểm cá nhân mình | R G nhóm theo membership snapshot Published/cá nhân mình | —; không xem/chấm điểm | — |
| Contribution / UI-013 | — | R scope, chấm theo chế độ | C/Submit theo vòng; R bản tự viết và own C Published | C/Submit theo vòng; R bản tự viết và own C Published, không raw peer từ người khác | — | — |
| Survey builder / UI-014 | — | C/R/U Draft, Open/Close scope | C/R/U Draft own, xin phát hành | Chỉ khi được quyền cụ thể | — | — |
| Survey response / UI-015 | Không xem raw mặc định | R thống kê scope; raw Identified cần policy | R thống kê được chia sẻ; không raw mặc định | Gửi theo lời mời, không đọc người khác | Gửi theo lời mời | Chỉ GET/POST token hợp lệ |
| Dashboard / UI-016 | Chỉ dashboard vận hành tối thiểu | R scope | R own, published only | R own, published only | — | — |
| Audit / UI-017 | R metadata vận hành được cấp | R metadata scope | — | — | — | — |
| Backup/restore / UI-018 | Không mặc nhiên có quyền DB hệ điều hành | — | — | — | — | — |

Quyền vận hành backup thuộc Operator có cấp quyền hạ tầng riêng, không tạo thêm global role ứng dụng bắt buộc. Admin không có quyền đọc toàn bộ điểm/khảo sát chỉ vì quản trị tài khoản. Việc break-glass nếu có cần quy trình riêng và audit; chưa bật mặc định.

## 7. NFR và tiêu chí xác minh

Mọi mục tiêu định lượng dưới đây là [PROPOSED] [NEEDS CONFIRMATION], chưa phải số đo.

| ID | Yêu cầu và acceptance | Cách xác minh |
|---|---|---|
| NFR-01 — Security | Tất cả endpoint/file/query aggregate nhạy cảm kiểm tra scope; chống CSRF, XSS, SQL injection, IDOR và upload độc hại; mặc định từ chối | Negative tests nhiều role/học phần/nhóm; review query và file pipeline; [11](11_testing_strategy.md), [14](14_security_privacy_and_responsible_ai.md) |
| NFR-02 — Privacy | Student chỉ xem điểm Published được phép; Anonymous không có liên kết response→invitation/user; log loại bí mật; retention được duyệt trước dữ liệu thật | Kiểm tra DB/API/log/cache và quy trình xóa/hold |
| NFR-03 — Performance | Mục tiêu thử 50 nhóm/250 sinh viên/30 phiên đồng thời; p95 thao tác thường ≤2 giây, dashboard ≤3 giây. Cần duyệt và đo ở môi trường có cấu hình; phân trang, giới hạn payload; chưa có benchmark | [07](07_experiment_and_evaluation.md); đo p50/p95/error rate theo tải đã duyệt |
| NFR-04 — Reliability | Mutation nguyên tử, chống trùng; stale rowversion 409; không mất bản nộp/điểm do retry | Integration/race tests, fault injection có kiểm soát |
| NFR-05 — Usability/accessibility | Luồng chính theo vai trò dùng bàn phím, label/validation dễ hiểu, timezone rõ, empty/loading/error/success có nội dung | UAT tác vụ và kiểm tra accessibility; mục tiêu chi tiết ở [07](07_experiment_and_evaluation.md) |
| NFR-06 — Maintainability/auditability | Module boundaries, IDs trace được tới API/test/milestone; audit nhạy cảm có correlation; rule tính điểm thuần xác định | Review kiến trúc, unit scoring, đối chiếu tài liệu và audit |
| NFR-07 — Recovery | Backup cả DB và file, mã hóa/kiểm soát quyền, diễn tập restore; RPO/RTO phải duyệt trước pilot | TC-035/036 và runbook [12](12_deployment_and_mlops.md) |

## 8. Traceability

Các endpoint/fields chi tiết ở [13](13_api_and_interface_contracts.md), bảng và FK ở [06](06_dataset_and_data_pipeline.md), test chi tiết ở [11](11_testing_strategy.md), milestone ở [10](10_implementation_roadmap.md). Các entity chỉ nêu ở đây phải khớp tên canonical trong thiết kế dữ liệu; mục FUTURE không hàm ý phải tạo bảng ngay.

| Requirement → UC | Entity/chức năng | UI | API/Action family | Test | Milestone |
|---|---|---|---|---|---|
| FR-001 → UC-001 | Users/Identity | UI-001 | API-001 | TC-001, TC-002 | M1 |
| FR-002 → UC-002 | CourseOfferings, Enrollments | UI-002 | API-002 | TC-003, TC-004 | M1 |
| FR-003 → UC-003 | Topics, ProjectGroups | UI-003 | API-003 | TC-005, TC-006 | M2 |
| FR-004 → UC-004 | ProjectGroups, GroupMembers | UI-004 | API-004 | TC-007, TC-008 | M2 |
| FR-005 → UC-005 | GroupInvitations, GroupMembers | UI-005 | API-005 | TC-009, TC-010 | M2 |
| FR-006 → UC-006 | ProjectPlans, Milestones | UI-006 | API-006 | TC-011, TC-012 | M3 |
| FR-007 → UC-007 | Tasks, TaskAssignments | UI-007 | API-007 | TC-013, TC-014 | M3 |
| FR-008 → UC-008 | ProgressReports, ReportVersions | UI-008 | API-008 | TC-015, TC-016 | M3 |
| FR-009 → UC-009 | Feedback, ReportVersions | UI-009 | API-009 | TC-017, TC-018 | M3 |
| FR-010 → UC-010 | Evidences, ReportEvidences | UI-010 | API-010 | TC-019, TC-020 | M3 |
| FR-011 → UC-011 | Rubrics, RubricCriteria | UI-011 | API-011 | TC-021, TC-022 | M4 |
| FR-012 → UC-012 | Evaluations, CriterionScores | UI-012 | API-012 | TC-023, TC-024 | M4 |
| FR-013 → UC-013 | ContributionReviews | UI-013 | API-013 | TC-025, TC-026 | M4 |
| FR-014 → UC-014 | Surveys, SurveyQuestions, SurveyInvitations | UI-014 | API-014 | TC-027, TC-028 | M4 |
| FR-015 → UC-015 | SurveyInvitations, SurveyResponses, SurveyAnswers | UI-015 | API-015 | TC-029, TC-030 | M4 |
| FR-016 → UC-016 | Scoped queries, không cần bảng Dashboard | UI-016 | API-016 | TC-031, TC-032 | M5 |
| FR-017 → UC-017 | AuditLogs | UI-017 | API-017 | TC-033, TC-034 | M5 |
| FR-018 → UC-018 | DB/file backup manifest, runbook | UI-018 | API-018 (runbook, không web endpoint) | TC-035, TC-036 | M7 |
| FR-019 → UC-019 | Export query/job nếu được duyệt, FUTURE | UI-019 | API-019 (deferred) | TC-037, TC-038 (deferred) | Sau M7 |
| FR-020 → UC-020 | Notification delivery nếu được duyệt, FUTURE | UI-020 | API-020 (deferred) | TC-039, TC-040 (deferred) | Sau M7 |

### BR/NFR → FR → kiểm chứng

| Requirement | Liên kết FR / nhóm dữ liệu | Kiểm chứng và mốc |
|---|---|---|
| BR-01 | FR-002..009, FR-016 | TC-003..018, TC-031/032; M1–M5, luồng tích hợp M6 |
| BR-02 | FR-006..010, FR-017 | TC-011..020, TC-033/034; M3/M5/M6 |
| BR-03 | FR-011..013 | TC-021..026; M4/M6 |
| BR-04 | FR-009, FR-014/015 | TC-017/018, TC-027..030; M3/M4/M6 |
| BR-05 | FR-016 | TC-031/032; M5/M6 |
| NFR-01 | FR-001..017 | Negative case TC-002/004/006/008/010/012/014/016/018/020/022/024/026/028/030/032/034; M6 |
| NFR-02 | FR-010, FR-012..017 | TC-020/024/026/030/032/034 + review retention; M6 |
| NFR-03 | FR-007/008/015/016 | Kế hoạch latency/concurrency [07](07_experiment_and_evaluation.md); M6 |
| NFR-04 | FR-004/005/008/012/015 | TC-008/010/016/024/030 + race/failure scenarios; M6 |
| NFR-05 | UI-001..016 | Kịch bản UAT [07](07_experiment_and_evaluation.md), [11](11_testing_strategy.md); M6 |
| NFR-06 | Toàn bộ module, RULE-08/09/17 | TC-021..024/033/034 + review boundaries; M0/M6 |
| NFR-07 | FR-018 | TC-035/036; M7 |

## 9. Điều kiện chốt baseline

[NEEDS CONFIRMATION] Xác nhận [câu hỏi ưu tiên](20_open_questions.md) về nhóm, giao đề tài, trọng số, người công bố, đóng góp, khảo sát, hạn nộp, file và retention. Cho đến khi chốt, thiết kế có thể tiếp tục và các cấu hình phải được đánh dấu chưa duyệt; không coi mẫu dữ liệu, điểm hoặc policy là quy định chính thức UEF.

Một thay đổi FR/RULE phải cập nhật đồng thời dữ liệu, authorization, contract, UI states và test tương ứng. Không đánh dấu hoàn tất chức năng vì đã có mô tả use case.
## Phụ lục yêu cầu nâng cấp đã triển khai — 14/11/2026

Nguồn [form người dùng](25_enhancement_request.md); các lựa chọn dữ liệu/quyền lớn đã được xác nhận trong phiên làm việc. Không áp dụng công thức chấm điểm vào góp ý chuyên gia.

| ID | Hành vi đã triển khai | Source và kiểm chứng |
|---|---|---|
| ENH-01 | Local email/password, student registration, multi-role, admin cấp expert/lecturer | backend/src/auth, platform; identity/CSRF/role/logout tests |
| ENH-02 | Survey builder 7 loại, điều kiện, clone, publish/pause/close, public share | surveys; browser tạo/phát hành/trả lời và SQL validation |
| ENH-03 | Aggregate/filter/chart/CSV thực; anonymous không raw | surveys statistics/export; anonymous API/file CSV tests |
| ENH-04 | Expert nhiều lĩnh vực, profile/ảnh/availability, directory/search | experts/profiles + files; SQL và browser directory/admin |
| ENH-05 | Request Questions/Written/Video, private draft, final response, lịch/hội thoại | experts/requests; private draft/file, NeedInfo, reschedule/overlap, browser hai vai trò |
| ENH-06 | Cộng tác trong chính nhóm Project Design, enrollment, Active 3–5 | groups; membership/capacity/revocation tests |
| ENH-07 | Chat lưu/realtime, tệp, search server + context; poll deadline/snapshot/tie | collaboration/chat/polls/jobs; HTTP/Socket và browser hai user |
| ENH-08 | Quyết định tạo tasks transaction; nhiều assignee, nộp/duyệt/lịch sử | collaboration/tasks/service; idempotency, stale/concurrent edit, multi-assignee tests |

Quyền dữ liệu: student owner của anonymous chỉ aggregate; admin không có bypass private chat/request; role expert khác vai trò người chấm rubric. Browser duplicate best effort, Account chỉ dùng với Authenticated. Tiêu chí và giới hạn thực thi theo [28](28_enhancement_implementation_and_operations.md).

## Đặc tả bổ sung theo vai trò — 17/11/2026

[29 — Yêu cầu chức năng theo từng role](29_functional_requirements_by_role.md) tổ chức lại FR và ENH theo actor, gắn trạng thái C/MP/TK/CX, ma trận quyền và tiêu chí nghiệm thu. Dùng tài liệu này cùng hồ sơ 28 để phân biệt nghiệp vụ đã hiện thực với các module học thuật còn ở thiết kế. Đặc tả không tự cấp thêm role hoặc thay quyền server.

## Hoàn thiện giao diện — 21/11/2026

[IMPLEMENTED] Bộ lọc thu gọn, biểu đồ theo dữ liệu/phân quyền, quản lý tài khoản theo ba nhóm; Nhân sự là admin hiện có. Hợp đồng API, quyền riêng tư, ngoại lệ và bằng chứng thực thi: [32 — Hoàn thiện giao diện và tham khảo Shopping](32_ui_refinement_from_shopping_reference.md).

> **Cập nhật 28/11/2026 — giám sát quản trị:** Admin có trung tâm giám sát và báo cáo riêng, gồm sức khỏe API/SQL, tài khoản/phiên, học vụ, nhóm, nhiệm vụ, cảnh báo tiến độ, bài nộp, khảo sát, chuyên gia, email/thông báo, tệp và audit. Chỉ trả aggregate và nhật ký đã rút gọn; không cấp quyền đọc nội dung riêng tư. Xem [59 — Giám sát hoạt động và báo cáo thống kê](59_admin_monitoring_and_reports.md).

## Bổ sung giao diện thông báo 23/11/2026

[SOURCE] Ảnh và yêu cầu trực tiếp của chủ dự án: hộp chuông xem nhanh, đánh dấu tất cả đã đọc, danh sách và nội dung riêng. [IMPLEMENTED] Bốn vai trò dùng chung hộp thư theo người nhận; giữ quyền của hoạt động đích. Xem [44](44_notification_inbox_and_preview.md) cho URL, trạng thái, bộ lọc và giới hạn nội dung thực.

## Báo cáo Tổng quan 26/11/2026

OverviewReports dùng GET /api/v1/overview/reports?days=7|30|90 theo role đang chọn. Báo cáo ngày Việt Nam, kỳ trước, biểu đồ/bảng tương tác, CSV và cập nhật. Kiểm tra owner/enrollment/role, kỳ và ngày, query sai và mobile; không suy ngày hoàn thành từ updated_at, không trả anonymous responses hoặc điểm chưa công bố. Schema giữ 020. [Hợp đồng, yêu cầu và kiểm chứng](45_overview_statistics_and_dynamic_charts.md).

## Việc của tôi theo học phần — 26/11/2026

Danh sách dưới lịch mặc định học phần ghi danh mới nhất, đổi bằng dropdown; courseId áp dụng trước paging và cả thống kê. GET /my-tasks/courses trả danh mục/defaultCourseId, GET /my-tasks nhận courseId UUID tùy chọn. Lịch và consumer không truyền courseId giữ hợp đồng trước. Không seed Dev hoặc đổi schema. [Yêu cầu, API, quyền và kiểm chứng](47_my_tasks_course_filter.md).

## Khung chat rộng — 26/11/2026

Trang tin nhắn tràn chiều rộng phần nội dung; danh sách hội thoại co giãn, panel thông tin/tìm kiếm nằm cạnh hoặc nổi theo container 1100px. Sidebar thu gọn và mobile không che ô soạn tin. Không thay API/quyền hoặc loại nhóm. [Bố cục và kiểm chứng](48_wide_group_messenger_layout.md).

## Điều hướng một hàng — 26/11/2026

Workspace chỉ một header trên cùng: tìm kiếm, tin nhắn, chuông và menu tài khoản/đổi role. Thanh dọc chứa nghiệp vụ; không render lại Danh mục/Tổng quan/Học phần hay thanh vai trò thứ hai. Cảnh báo/Báo cáo về sidebar, Tin nhắn/Thông báo/Tài khoản chỉ trên header. [Quy tắc và kiểm chứng](49_single_header_and_navigation_ownership.md).

## Bố cục theo mẫu Smart Home — 26/11/2026

Workspace bốn role có khoảng cách/card/heading đồng nhất, welcome Tổng quan, điểm nhấn tím nhẹ, icon và BrandMark SVG riêng. Giữ Be Vietnam Pro, màu trạng thái, một header, chat rộng và nghiệp vụ/API hiện hành. [Đối chiếu nguồn, triển khai và kiểm chứng](50_smart_home_visual_reference.md).
# Bổ sung ghi danh theo ba phương thức — 29/11/2026

Admin phải có cùng một trung tâm ghi danh cho: thêm từng tài khoản; nhập danh sách XLSX/DOCX/CSV/TXT có bước đối chiếu và xác nhận; duyệt yêu cầu do sinh viên/giảng viên gửi. Mọi đường ghi áp dụng cùng kiểm tra vai trò, trạng thái tài khoản/lớp, học phần tiên quyết và duy nhất sinh viên–học phần–học kỳ; không dùng so khớp mờ để tự quyết định danh tính. Chi tiết và tiêu chí nghiệm thu tại [60 — Ghi danh lớp học phần theo ba phương thức](60_admin_enrollment_three_methods.md).
