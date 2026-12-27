# Hướng dẫn làm việc với Project Design UEF

## Backend ASP.NET Core — 25/12/2026 (ưu tiên hơn mọi dòng "Node.js backend" bên dưới)

Chủ dự án đã chốt: backend là **ASP.NET Core .NET 10 + EF Core 10** ở `backend-dotnet/`; frontend giữ ReactJS; xoá `backend/` Node sau khi .NET đạt bộ kiểm thử cũ; AI mới chạy cục bộ qua **Ollama**, không gửi dữ liệu ra ngoài; làm xong .NET trước rồi mới tới AI. Đọc [64](docs/64_dotnet_backend_migration.md), [ADR-032](docs/16_architecture_decision_records.md) và `backend-dotnet/PORTING.md`. Giữ nguyên URL/payload/mã lỗi/cookie/Socket.IO để frontend không đổi; SQL chép nguyên văn, migrations ở `backend-dotnet/migrations` (không sửa bản đã áp dụng). Kiểm chứng: `npm run check:backend` (build + xUnit) và `npm run test:integration` (hộp đen trên ProjectDesign2027_Test). Đường dẫn `backend/src/...` trong các mục cũ tương ứng thư mục cùng tên trong `backend-dotnet/src/ProjectDesign.Api/`.

## Baseline hiện hành 19/11/2026

Đọc docs/30_role_workflows_implementation.md và docs/31_user_functional_requirements_source.md trước khi làm nghiệp vụ. Word và xác nhận mới thay các quy tắc baseline khác nhau: bầu/duyệt nhóm trước đề tài, 3 ngày/lời mời, 50 MB/tệp, password minimum 6 có chữ hoa/ký tự đặc biệt, admin rubric, giảng viên nhập điểm cá nhân. Backend bốn role student/lecturer/expert/admin; evaluator/reviewer chỉ còn ở gallery/baseline cũ. Không dùng trạng thái chưa triển khai của tài liệu cũ làm hiện trạng code.

Học vụ ở backend/src/academics và frontend/src/workspace/academic*.tsx; context phiên ở workspace/session.ts. SMTP/TURN cấu hình cục bộ; không tuyên bố Gmail/Drive/Internet đã được kiểm chứng nếu chưa có bằng chứng. Không tự seed Dev. Khi người dùng yêu cầu dữ liệu mẫu (20/11/2026), dùng CLI demo:seed có --database/--allow-dev; không seed lúc server khởi động. Test preview không tự bật jobs/mailer. Giữ ReactJS + Node.js và anonymous aggregate-only.

## Bắt đầu mỗi yêu cầu

- Đọc [bối cảnh và bảng chọn skill](docs/22_project_context_and_skills.md), README và tài liệu nghiệp vụ liên quan; kiểm tra trạng thái thực tế của repo trước khi dùng thông tin lịch sử.
- Trao đổi và viết tài liệu bằng tiếng Việt rõ ràng. Làm trọn phần người dùng đã giao; không hỏi xác nhận lại từng file hoặc phạm vi đã được cho phép.
- Dùng đường dẫn tương đối từ Git root; repo đã từng đổi vị trí. Không dùng đường dẫn ổ đĩa ghi trong lịch sử chat làm nguồn chân lý.
- Chỉ mở SKILL.md phù hợp tác vụ và các reference cần thiết. Hướng dẫn skill không thay thế yêu cầu mới của người dùng hoặc bằng chứng trong repo.

## Bối cảnh và nguồn

Đề tài: “Xây dựng hệ thống hỗ trợ quản lý và đánh giá quá trình thực hiện dự án trong học phần Project Design tại UEF”.

Tại lần đọc lại 05/11/2026, repo có bộ thiết kế docs/00–17 và tài liệu bổ trợ; các bản công cụ skills được đồng bộ theo yêu cầu mới nhất; chưa có solution, mã ứng dụng, database/migration hoặc kết quả kiểm thử ứng dụng. Stack **đề xuất** là modular monolith, ASP.NET Core MVC/.NET 10, EF Core 10, SQL Server, Identity, Razor và Bootstrap.

Nguồn nghiệp vụ hiện có là phần chép trong prompt; ảnh/master gốc chưa có. Giữ nhãn [SOURCE], [PROPOSED], [ASSUMPTION], [NEEDS CONFIRMATION], [NOT APPLICABLE]. Không biến trọng số, deadline, quota, retention hoặc ví dụ SAMPLE thành quy định UEF.

Prompt ban đầu yêu cầu documentation trước. Với tác vụ đọc/viết tài liệu, không tự scaffold/cài package/chạy server. Khi người dùng yêu cầu triển khai mã rõ ràng ở lượt sau, xử lý theo phạm vi mới đó; trạng thái “chưa có code” không phải lệnh cấm triển khai vĩnh viễn.

**(Lịch sử — backend đã thay bằng ASP.NET Core theo mục 25/12/2026.) Stack 06/11/2026: ReactJS (frontend) + Node.js (backend).** Frontend React/Vite/TypeScript ở frontend/; backend JavaScript ES Modules/Express ở backend/; MCP phát triển ở tools/uef-pd-ui-mcp/. Backend đã có auth cục bộ/SQL Server dev-test và các module nâng cấp survey, expert, chat/poll/task; SSO chưa nối; học vụ, báo cáo/đóng góp và chấm điểm đã có theo docs/30–31, giao diện hiện hành xem docs/34–35. Nền ASP.NET trước đó đã được thay; không scaffold .NET/Razor hoặc tự đổi stack khi làm tiếp. Dùng npm scripts ở root; xem docs/24_frontend_backend_setup.md và ADR-014.


## Trạng thái triển khai 14/11/2026

- Quyết định đã xác nhận: SQL Server Dev/Test riêng, đăng nhập cục bộ nhiều role, admin cấp expert, anonymous aggregate-only, cộng tác trong chính nhóm Project Design. Không hỏi lại các lựa chọn này.
- Workspace thật /lam-viec dùng src/adapters/platform.ts; gallery/mock chỉ ở luồng demo. Không nối mock vào chức năng SQL. Giữ ReactJS + Node.js.
- Không tự seed Dev hoặc tạo admin/password mặc định. Bộ dữ liệu mẫu chỉ do CLI rõ ràng theo yêu cầu người dùng; xem docs/30. db:setup và admin:create là CLI rõ ràng; integration chỉ ProjectDesign2027_Test.
- Trước push thay đổi nghiệp vụ: build/check, test:integration và MCP review; kiểm đúng DB/ACL/transaction. Không stage env, storage, output, dist hoặc .vscode cá nhân.

## Chọn skill

- ReactJS/Node.js: làm trên code hiện có; MCP UI cho token/component, Playwright cho browser. aspnet-core áp dụng cho backend-dotnet hiện hành (mục 25/12/2026); câu cũ: không áp dụng mặc định vào backend Node hiện tại.
- Browser/UI thật: playwright; debug liên tục có đủ công cụ và quyền phù hợp: playwright-interactive. PDF có yêu cầu bố cục: pdf.
- Figma: chọn workflow đúng nhiệm vụ; đọc figma-use trước mỗi use_figma. Giữ stack React/Vite và design token hiện có khi chuyển thiết kế vào ứng dụng.
- GitHub review/CI: gh-address-comments hoặc gh-fix-ci đúng trigger. yeet chỉ khi có yêu cầu trọn luồng stage + commit + push + mở PR; commit/push đơn thuần dùng Git.
- Khi có yêu cầu review bảo mật JS/TS cụ thể, chọn security-best-practices; threat model/ownership chỉ khi có yêu cầu tương ứng.
- Hosting, AI/OpenAI, notebook, pet, âm thanh và các dịch vụ ngoài: chỉ chọn khi nhiệm vụ cần. Kiểm tra runtime/tool/auth thực tế; sự hiện diện của skill không chứng minh dịch vụ đã kết nối.

Ưu tiên skill trong .agents/skills của workspace. skills/ và các cây lồng là bản nguồn/tham khảo; lần đồng bộ theo yêu cầu mới nhất bao gồm cả hai cây. Bản clone nhận các snapshot đã versioned, nhưng điều đó không chứng minh mọi skill/tool đã hoạt động. Không nạp/chạy lặp bản trùng hoặc tự cài lại/di chuyển/xóa skill. Nếu phiên hiện tại chưa liệt kê skill, kiểm tra file và hướng dẫn thực tế; không nhận là đã kích hoạt hoặc chạy khi chỉ mới đọc.

## Các quy tắc cần giữ nhất quán

- Theo docs/01, 05, 06, 13, 14: Active group 3–5 do Instructor duyệt; một membership hiệu lực mỗi học phần; invitation/capacity phải atomic.
- Policy gồm role + enrollment + ownership/ReviewerAssignments + state. Admin kỹ thuật không có quyền học thuật mặc định; Reviewer chỉ đọc/Comment nhóm được giao, không mặc định đọc điểm/rubric/dashboard.
- Leader quản lý plan/task/assignment và sửa/nộp Draft report; assignee cập nhật own progress. Report đã nộp bất biến, sửa bằng version mới. Chỉ Instructor finalize/publish; điểm cũ giữ tới atomic replacement.
- Điểm decimal: raw chuẩn hóa 9 số AwayFromZero, display 2 số từ raw; Group score theo rubric/tỷ trọng học phần cấu hình theo Word; điểm cá nhân do Instructor nhập. Không tự áp công thức F/G/I/C baseline vào luồng mới. Khảo sát anonymous không nối response với user/invitation; receipt/idempotency không chứa responseId.
- File private, chỉ Clean được tải/đính kèm; dùng server UTC, rowversion/ETag, audit đã redacted. AI chỉ phân loại bình chọn cục bộ theo docs/39, không chấm điểm; CSV/in-app/SMTP outbox đã triển khai, Gmail thật cần cấu hình cục bộ.
- Khi đổi nghiệp vụ phải cập nhật đồng bộ requirement/rule, schema, quyền, API/UI, test thiết kế và ADR có liên quan.

## Kiểm chứng và Git

Backend hiện hành build/check bằng .NET (docs/64); lệnh EF migration/Identity/Razor của baseline cũ vẫn không dùng (schema do SQL migrations quản lý). Chạy build/check theo README; không coi tài liệu hoặc fixture là bằng chứng nghiệp vụ/DB/deploy đã hoàn thành.

Phạm vi đồng bộ theo yêu cầu mới nhất của người dùng. Lần cập nhật này bao gồm toàn bộ nội dung workspace trong ảnh, cả .agents/ và skills/; metadata .git vẫn giữ cục bộ. Không tự loại hoặc thêm lại thư mục dựa trên quy tắc của lượt trước khi yêu cầu mới đã rõ. Trước commit/push kiểm tra diff, secrets, file ngoài tác vụ và remote; không force-push hoặc cuốn thay đổi chưa được giao. Không biến yêu cầu push thành yêu cầu mở PR.

Các node_modules/, dist/, cache Vite, MCP mirror và artifact Playwright sinh khi chạy không phải source; giữ chúng trong .gitignore. Không đưa cấu hình cá nhân, trust backup hoặc credential vào commit.

## Hoàn thiện giao diện 21/11/2026

Xem [bố cục, bộ lọc, biểu đồ và quản lý tài khoản](docs/32_ui_refinement_from_shopping_reference.md). Nhân sự là nhóm admin, không phải role mới; vẫn giữ ReactJS/Node.js, privacy của khảo sát và scope học thuật. Dùng FilterPanel/ChartPanel thay vì tạo bộ lọc/biểu đồ riêng không nhất quán.

## Danh mục học vụ 21/11/2026

Xem [quản lý học kỳ/học phần](docs/33_academic_catalog_management.md). Dùng catalog list/detail/editor riêng và FilterPanel cơ bản/nâng cao; lọc/tổng hợp trước paging. Giữ version, lịch sử soft delete, không xóa học kỳ đã dùng hoặc tái dùng mã học phần. Đổi thời gian cần giữ milestone/task trong phạm vi; không tự tính lại điểm đã lưu.

## Giao diện tất cả vai trò 21/11/2026

Xem [34](docs/34_all_role_interface_consistency.md). Phạm vi UI là cả student (gồm leader contextual), lecturer, expert và admin. Dùng ModuleSections/LocalCollection đúng nguồn dữ liệu đầy đủ, giữ bản nháp khi chuyển mục/đóng ToolsPanel. Thông báo lọc trên server, unread tổng vẫn theo tài khoản. Không coi gallery cũ là quyền thật.

## Rà mức phù hợp trước bàn giao

Yêu cầu chủ dự án 21/11/2026: bắt buộc giữ ReactJS frontend/Node.js backend; ý tưởng tham khảo phải điều chỉnh cho Project Design, bỏ phần dư không áp dụng, giữ chức năng gốc. Xem [35](docs/35_project_fit_review.md). planningOpen theo server; đề tài dùng canEdit/canDelete; inbox gửi student, nhận expert, lecturer thuần xem góp ý từ hồ sơ nhóm. Khi đổi role/lọc, không giữ điều kiện đã mất ý nghĩa.

## Đường dẫn theo vai trò 21/11/2026

Xem [36](docs/36_role_based_web_routes.md). URL trình duyệt dùng /project-design/{sinh-vien|giang-vien|chuyen-gia|quan-tri-vien}/{man-chinh}/{man-con}; public dùng cong-khai, gallery không là quyền thật. shared/navigation.js là bảng chuẩn; frontend WebRouter chuyển đổi hợp đồng nội bộ /lam-viec, không thêm BrowserRouter lồng. Link/navigate và thông báo/email phải dùng mapping chung. X-Project-Role/Socket role chỉ thu hẹp quyền được cấp; không thay ACL. Khi thêm màn, đồng bộ mapping, menu, test roundtrip và docs36. Vite chỉ allow frontend/shared, không mở backend.

## Chính sách và tài khoản 21/11/2026

Xem [37](docs/37_privacy_accounts_and_password_recovery.md). Schema hiện hành đến 013; không sửa migration đã áp dụng. shared/privacy-policy.js là nội dung/version chung; đăng ký ghi consent rõ ràng. Mật khẩu tạm mỗi reset là CSPRNG riêng, bắt đổi, thu hồi session generation và Socket; token hash trong DB, payload thư mã hóa, không log/commit. Roster Word có 28 tài khoản MẪU, không là quyền sở hữu mailbox; dùng CLI demo:accounts rõ ràng, giữ ID/liên kết và password đã đổi. User chọn SMTP capture trước; hai đích test được cho phép là hunght23@uef.edu.vn và sanlb24@uef.edu.vn. Capture local không chứng minh Gmail/UEF đã nhận, không đưa thư/token/credentials trong storage vào Git.

## Gmail theo mẫu Shopping 21/11/2026

Xem [38](docs/38_gmail_from_shopping_reference.md), schema 014. MailAdministration cấu hình gửi/verify/test/history theo admin; SQL settings mã hóa, env fallback, worker đọc lúc chạy. Giữ sender khác recipient; HTML escape và plain text; SMTP accepted không là inbox. Roster mẫu chỉ gửi thật khi email trong sampleRecipients đã được cho phép, chặn lại ở enqueue/delivery. Luồng hiện vẫn kiểm bằng capture. Không đưa credential từ ZIP lên source hoặc dùng dịch vụ thật khi chưa có phạm vi ủy quyền cụ thể.

## Nhóm chat và AI bình chọn 21/11/2026

Xem [39](docs/39_group_chat_and_ai_polls.md); schema hiện hành 017. Group chat member-only trong nhóm học phần, General không giao việc. Leader/Topic/Work giữ state và quyền hiện hành. AI Naive Bayes cục bộ chỉ gợi ý từ nội dung chủ động gửi; không là LLM, không dùng lịch sử để train hoặc gửi ra ngoài. Giữ người tạo duyệt trước đăng, nhiệm vụ chỉ từ kế hoạch rõ ràng. Form bình chọn hai cột + switch, mobile một cột. Không gọi ẩn danh phiếu như anonymous survey; identity chỉ che với thành viên. Không thêm quyền rời/kick Active hay liên kết tham gia công khai từ mẫu Zalo. Giữ private Clean files/50MB, versions, idempotency, scheduler và kiểm thử chat/Socket.

## Tổng quan công việc và menu ngang

Xem [40](docs/40_work_center_and_horizontal_menu.md), schema 018. Checklist riêng theo task/assignee, không là task con tính điểm hoặc tiến độ. AI cục bộ gợi ý bộ bước theo loại nhiệm vụ, cần chỉnh/xác nhận trước lưu. Menu ngang dùng cùng nav đã được cấp; giữ sidebar và responsive. Work center lọc trên server trước giới hạn, các trạng thái biểu đồ không trộn số quá hạn giao nhau. Không tự seed Dev.

## Giao diện vận hành 23/11/2026

Yêu cầu mới của chủ dự án ưu tiên hơn nhãn UI cũ: không hiện banner dữ liệu mẫu/demo/xem thử trong workspace. Xem [41](docs/41_operational_interface_copy.md). Dùng shared/presentation.js cho câu chữ hiển thị, không sửa lịch sử/ID/email/quyền/version hoặc bỏ cờ kỹ thuật bảo vệ gửi thư. Gallery gọi “Giao diện tham khảo”, thao tác chưa ghi SQL vẫn phải báo chưa lưu. Capture gọi “Lưu thư nội bộ” và giữ thông tin chưa chuyển tới hộp thư. Không suy đây là yêu cầu triển khai production hay gửi thư thật.

## Menu ngang và cảnh báo sớm 23/11/2026

Xem [42](docs/42_header_navigation_and_early_progress.md), schema 019. Header có danh mục/recent theo user-role, tệp owner-only, hub báo cáo/điểm và cảnh báo. AI tiến độ dùng baseline tuyến tính có giải thích, không ML được huấn luyện hoặc xác suất: elapsed >=20%, gap >=20/40 điểm phần trăm; thiếu ngày bắt đầu không suy đoán. Giữ quyền, trạng thái nộp/khóa học phần, không tự sửa điểm/task; scheduler 15 phút, receipt chống trùng/ngày UTC/mức và outbox transaction. Chủ dự án chọn Gmail thật nhưng chưa cấu hình xong SMTP, yêu cầu hoàn thiện code trước; không nhận capture là Gmail đã giao thư.

## Trang nộp bài 23/11/2026

Xem [43](docs/43_assignment_submission_workspaces.md), schema 020. Bài giảng viên giao và kết quả task có trang riêng /bai-nop/giang-vien/:milestoneId, /bai-nop/nhom/:taskId. Draft owner-only SQL + version; đóng vùng soạn giữ nội dung chưa lưu. Submitted bất biến, revision mới sau trả sửa, không thêm nút xóa/ghi đè bài đã nộp từ ảnh. Tệp tài liệu và kết quả phân biệt theo liên kết, giữ Clean/50 MB/ACL; một người không submit/progress lại khi đã nộp trước khi được yêu cầu sửa. Không tự chấm điểm công việc nhóm hoặc seed Dev.

## Thông báo 23/11/2026

Xem [44](docs/44_notification_inbox_and_preview.md). Chuông dùng HeaderNotifications, trang hai cột có deep-link notice và bộ lọc ẩn/hiện. Inbox owner-only; read-all nhận mốc readThrough để giữ thông báo đến sau chưa đọc. Không tự dựng nội dung/hạn nộp từ tiêu đề, không đổi SMTP khi đọc thông báo. Schema giữ 020.

## Báo cáo Tổng quan 26/11/2026

OverviewReports dùng GET /api/v1/overview/reports?days=7|30|90 theo role đang chọn. Báo cáo ngày Việt Nam, kỳ trước, biểu đồ/bảng tương tác, CSV và cập nhật. Kiểm tra owner/enrollment/role, kỳ và ngày, query sai và mobile; không suy ngày hoàn thành từ updated_at, không trả anonymous responses hoặc điểm chưa công bố. Schema giữ 020. [Hợp đồng, yêu cầu và kiểm chứng](docs/45_overview_statistics_and_dynamic_charts.md).

## Việc của tôi theo học phần — 26/11/2026

Danh sách dưới lịch mặc định học phần ghi danh mới nhất, đổi bằng dropdown; courseId áp dụng trước paging và cả thống kê. GET /my-tasks/courses trả danh mục/defaultCourseId, GET /my-tasks nhận courseId UUID tùy chọn. Lịch và consumer không truyền courseId giữ hợp đồng trước. Không seed Dev hoặc đổi schema. [Yêu cầu, API, quyền và kiểm chứng](docs/47_my_tasks_course_filter.md).

## Khung chat rộng — 26/11/2026

Trang tin nhắn tràn chiều rộng phần nội dung; danh sách hội thoại co giãn, panel thông tin/tìm kiếm nằm cạnh hoặc nổi theo container 1100px. Sidebar thu gọn và mobile không che ô soạn tin. Không thay API/quyền hoặc mô hình nhóm thống nhất. [Bố cục và kiểm chứng](docs/48_wide_group_messenger_layout.md).

## Điều hướng một hàng — 26/11/2026

Workspace chỉ một header trên cùng: tìm kiếm, tin nhắn, chuông và menu tài khoản/đổi role. Thanh dọc chứa nghiệp vụ; không render lại Danh mục/Tổng quan/Học phần hay thanh vai trò thứ hai. Cảnh báo/Báo cáo về sidebar, Tin nhắn/Thông báo/Tài khoản chỉ trên header. [Quy tắc và kiểm chứng](docs/49_single_header_and_navigation_ownership.md).

## Bố cục theo mẫu Smart Home — 26/11/2026

Workspace bốn role có khoảng cách/card/heading đồng nhất, welcome Tổng quan, điểm nhấn tím nhẹ, icon và BrandMark SVG riêng. Giữ Be Vietnam Pro, màu trạng thái, một header, chat rộng và nghiệp vụ/API hiện hành. [Đối chiếu nguồn, triển khai và kiểm chứng](docs/50_smart_home_visual_reference.md).

## Nhóm thống nhất — 26/11/2026

Quy tắc 27/11 thay phần theo loại cũ: đọc [57](docs/57_untyped_group_model.md). Chỉ một model nhóm; không hiển thị/nhận biết nghiệp vụ bằng Project/Class/Council/Collaboration. Tên/mô tả là cách phân biệt; tất cả nhóm có cùng chức năng, lời mời/yêu cầu tham gia và một người được ở nhiều nhóm. Không tự đồng bộ thành viên từ tên “lớp/ban cán sự”, không giới hạn 3–5 hay một nhóm dựa trên loại. Giữ cột schema 021 làm tương thích, không dùng để cấp quyền hoặc viết lại hàng loạt Dev. Draft sinh viên tạo → giảng viên duyệt → giữ hoặc bầu trưởng nhóm sau Active; teacher-created vẫn theo quyền hiện hành.

## Học phần và lớp — 26/11/2026

Đọc [51](docs/51_subjects_course_classes_and_semesters.md). academic_subjects là học phần, courses giữ ID lớp hiện có; mỗi lớp bắt buộc thuộc một subject và một semester (schema 022). Không coi courses/courseId cũ là danh mục học phần: quyền, enrollment, nhóm, nhiệm vụ, bài nộp/điểm vẫn theo ID lớp. Class của cùng subject không chia sẻ quyền. API/UI mới dùng classes và subjectId riêng; không đổi parent/học kỳ của lớp đã có hồ sơ. Không sửa migration cũ, seed/reset Dev hoặc gộp hồ sơ theo tên môn.

## Rà soát yêu cầu và bàn giao — 26/11/2026

Đọc [52](docs/52_requirements_and_group_workflow_audit.md) trước khi nhận đạt 100%. P067 bàn giao trưởng tạm thời chỉ Draft, kiểm version/thành viên/role/ghi danh/lớp; Submitted trở về Forming, Active dùng bầu. Thêm thành viên phải chốt cả lời mời và yêu cầu tham gia trong transaction. Gmail/thiết bị video/Drive/UAT/tải/restore chưa nghiệm thu không được ghi là đạt thực tế. Không đổi mật khẩu, seed/reset Dev hoặc sửa migration đã áp dụng để làm audit.

## Yêu cầu góp ý chuyên gia — 27/11/2026

Đọc [56](docs/56_expert_feedback_request_interface.md). Danh sách hiển thị như hồ sơ có người gửi/nhận, lĩnh vực, hình thức, hạn và phạm vi lớp/nhóm; chi tiết tách nội dung, xử lý, phản hồi, lịch và lịch sử. API chi tiết phải trả tên người gửi/chuyên gia/lĩnh vực, không để frontend suy đoán. Dữ liệu khởi tạo dùng tình huống Project Design cụ thể nhưng không tự ghi đè Dev; giữ quyền P057/P077–P084 và phản hồi chính thức bất biến.

## Hai cổng đăng nhập — 27/11/2026

Đọc [58](docs/58_separate_login_portals.md). `/cong-khai/dang-nhap` chỉ dành cho tài khoản có role student/lecturer/expert; `/cong-khai/dang-nhap-quan-tri` chỉ dành cho tài khoản có role admin. Frontend gửi `portal`, backend kiểm role sau khi xác thực mật khẩu và trước khi tạo session. URL chưa xác thực chọn cổng theo role trên path; `returnTo` chỉ được dùng khi an toàn và cùng nhóm vai trò của cổng. API client cũ không gửi `portal` được giữ tương thích nhưng UI thật luôn gửi.

## Ghi danh theo ba phương thức — 29/11/2026

Đọc [60](docs/60_admin_enrollment_three_methods.md). Admin có ghi danh đơn, nhập XLSX/DOCX/CSV/TXT qua preview → commit và duyệt yêu cầu student/lecturer. Parser chỉ đối chiếu email/MSSV chính xác, không tự đoán mờ hoặc gửi danh sách ra AI ngoài. Tệp chỉ ở bộ nhớ, 5 MB/1.000 dòng, không lưu nội dung vào audit. Mọi commit phải kiểm lại role/tài khoản/lớp, tiên quyết và khóa sinh viên–học phần–học kỳ; preview không cấp quyền và không thay cho transaction cuối.

## Giao diện sinh động và bộ lọc tích hợp — 30/11/2026

Đọc [61](docs/61_dynamic_ui_and_integrated_filters.md). Chuyển động dùng token `--pd-*`, không đưa hex từ dự án tham chiếu vào component; mọi chuyển động tắt hoàn toàn khi `prefers-reduced-motion: reduce`. Bộ lọc combo (Tất cả/Khoảng/Từ khoá) giữ nguyên hợp đồng query; khoá chỉ-frontend không gửi lên API; lọc vẫn chạy trên máy chủ trước khi phân trang. Không sinh số liệu giả cho đếm số, podium, thanh tăng trưởng hay đếm ngược.

## Quản lý nhóm chat kiểu Zalo — 30/11/2026

Đọc [62](docs/62_zalo_group_chat_management.md); schema 024. Bảng tin nhóm (Tất cả/Tin ghim/Ghi chú/Bình chọn), quản lý nhóm do trưởng nhóm tick, ghim hội thoại theo tài khoản, đổi tên/đổi ảnh đại diện nhóm, xoá lịch sử trò chuyện (ẩn tin, không xoá dữ liệu học thuật). Bỏ ghim bình chọn phải mất ghi chú của mục đó và đẩy ghi chú của mục đang ghim kế tiếp lên. Hai quyền `membersCanManagePolls`/`membersCanEditInfo` tuỳ chọn trong lược đồ để client cũ không nhận 422; không gửi kèm thì giữ giá trị đang lưu.

## Tái cấu trúc theo Slide Web — 03/12/2026

Đọc [63](docs/63_slide_web_reference_and_modular_refactor.md). Gói tham khảo là
ASP.NET/Razor không có license tái sử dụng; chỉ chuyển thể pattern sang React/Node,
không copy code/asset và không đổi stack. Frontend mới đi qua feature/contract
facade; workspace giữ compatibility khi tách dần. Backend task service và
poll-task assignment đã tách khỏi vòng phụ thuộc. Giữ route/API/ACL/SQL/migration
và nghiệp vụ hiện hành. Mọi thay đổi cấu trúc phải chạy `check:architecture`
cùng build/test/MCP; không tạo vòng import hoặc nối workspace thật với mock.

## Trợ lý AI tổng hợp — 03/12/2026

Đọc [68](docs/68_ai_assistant_consolidated.md); schema 026–030 (đánh số lại khi gộp vào backend .NET 27/12/2026, bảng hội thoại đổi tên `ai_hub_*`). AI chạy cục bộ bằng
quy tắc xác định (không LLM ngoài, không dùng lịch sử để huấn luyện), mọi phản hồi
`requiresReview: true` và cần người dùng tự kiểm tra. Nhân vật trợ lý bám vào
khung chat nổi góc dưới bên phải; trang `/lam-viec/tro-ly-ai` mở rộng thành hai cột
(nội dung bên trái, chat bên phải), URL chuẩn theo vai trò student/lecturer/expert.
Bốn nhóm khi đọc báo cáo: đáp ứng yêu cầu, lệch đề, dư thừa, đánh giá cao. Phỏng vấn
có hai hình thức: `Video` họp trực tuyến tự ghi hình, `VideoOffline` bắt buộc tải lên
tệp video (file nội dung trao đổi tuỳ chọn); video kiểm tra chữ ký nhị phân, 50 MB,
quét an toàn, không gửi đi để phân tích ngoài. Chỉ số nhiễu âm thanh/nhiễu ảnh do
trình duyệt đo, máy chủ chỉ so ngưỡng và nêu dấu hiệu phỏng vấn thật như gợi ý.
Tài liệu Word tạo từ nội dung trao đổi; nội dung thiếu thì báo và hỏi bổ sung.
Đối chiếu khối lượng công việc chỉ đọc bảng đóng góp và nhiệm vụ, không sửa dữ liệu
gốc. Không chấm điểm, không tự sửa tỉ lệ đóng góp, không kết luận nội dung phỏng vấn.

Lỗi "Hệ thống đang gặp sự cố" 07/12/2026: hai truy vấn SQL trong
`backend/src/ai/assistant.js` (nay là module .NET tương ứng) trả 500. SQL Server cấm `TOP` kèm `OFFSET/FETCH`
trong cùng câu (`/ai/conversation`), và cột không tồn tại
(`evaluation_transcripts.id`, `topics.created_at` trong `/ai/interviews/:id/fit`).
Mọi lỗi 5xx đều hiện qua `ErrorState kind="server"`. Khi rà soát SQL phải
đối chiếu tên cột với schema thật và không dùng `TOP` cùng `OFFSET/FETCH`.

## Rà soát nghiệp vụ và mẫu giao diện — 06/12/2026

Đọc [69](docs/69_ai_workflows_and_ui_patterns.md). Rà soát toàn dự án đã sửa: bảng
đối chiếu AI tách đủ bốn nhóm, ngưỡng cảnh báo bị đảo, corpus tìm trùng mở cho
giảng viên/chuyên gia, kẹt vòng `accept` ở `NeedMoreInformation`, khóa cứng
hội thoại AI, N+1 task query, O(N²) contribution snapshot. Thêm `assessInterviewFit`
đối chiếu nội dung phỏng vấn với đề tài đã đăng ký và trả hướng triển khai.
Giao diện: `SuggestionChips` (chỉ hiện khi hội thoại trống), chỉ báo trạng thái
trên đầu khung chat, bong bóng cảnh báo chủ động cho `recording-quality`, tablist
điều hướng phím mũi tên, bảng có `caption`/`scope`, `useOnlineStatus` + `ErrorState`.
Mẫu giao diện lấy nguyên tắc từ dự án mã nguồn mở (lume, dashral, chatterkit,
shadcn-ui, radix, pico, tabler-icons) nhưng không sao chép mã hay asset; mọi thứ
dùng token `--pd-*` và tắt chuyển động khi `prefers-reduced-motion`. Không thêm
dependency mới, không đổi stack.

## Nâng cấp giao diện Motion Kit v3 — 07/12/2026

Đọc [66](docs/66_ui_motion_upgrade_v3.md) và
[React_TS_UI_Motion_Kit_For_Codex-v3.docx](docs/Bang_do_giao_dien_ProjectDesign.docx).
Tái thiết kế toàn bộ giao diện theo đặc tả motion kit: token đổ bóng phân tầng,
kính mờ, gradient trang trí, đường cong và thời lượng chuyển động; thêm
`frontend/src/styles/motion-interactive.css` (vệt sáng nút, spotlight theo con
trỏ, tab trượt, viền conic xoay, aurora, shimmer, ripple bước hiện tại, trượt
tuần lịch, thanh tiến độ toast). Nhân vật AI vẽ lại bằng SVG nhiều lớp có
chiều sâu, nhấp nháy mắt, ánh nhìn theo trạng thái, vệt quét màn kính, tia lấp
lánh và miệng đổi hình theo mood; mọi chuyển động nằm trong `ai-mascot.css`.
Chỉ định nghĩa gradient nằm trong `tokens.css`/`ui.css`, tệp khác dùng
`var(--pd-…)` để không vi phạm quy tắc MCP; không hiển thị phần trăm tiến độ
chung, dùng số đếm `x/y`. Giữ nguyên stack, URL, quyền và nghiệp vụ.

Lịch công việc phóng to toàn màn hình 07/12/2026: nút "Phóng to lịch" ở
`frontend/src/workspace/task-calendar.tsx` phải hiện **đủ 24 giờ** (không thu
gọn giờ trống) và trả lại trạng thái cũ khi thu nhỏ; thẻ lịch dùng
`position: fixed; inset: 0; z-index: 1000` và khoá cuộn trang. Công cụ dựng tài
liệu Word tổng hợp mã nguồn giao diện: `npm run docs:ui-reference` (nay ở
`tools/ui-reference/`, chạy `npm --prefix tools/ui-reference run build`) sinh `D:\Giao_dien_toan_bo_ma_nguon.docx` từ `frontend/src`
(dùng `jszip`, không thêm dependency). Tài liệu bàn giao phải đặt **ngoài dự
án**; không commit file `.docx` vào repo.
