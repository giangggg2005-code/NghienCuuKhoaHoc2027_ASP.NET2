# Hướng dẫn làm việc với Project Design UEF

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

**Cập nhật 06/11/2026:** đã có frontend React/Vite/TypeScript và MCP UI trong UI/uef-pd-ui. kit/ là nguồn chuẩn; mcp/kit/ và các dist/ là sản phẩm build. Với yêu cầu UI, đọc nguyên tắc và màn mẫu qua MCP uef-pd-ui, rồi dùng token/component của kit; không tự viết lại sang Razor hoặc thêm một frontend trùng. Backend ASP.NET/SQL Server vẫn là phương án chưa triển khai. Xem docs/23_ui_setup_and_validation.md để biết lệnh chạy và bằng chứng kiểm tra hiện tại.


## Chọn skill

- ASP.NET/C#/MVC/API/EF/Identity/kiểm thử và vận hành .NET: ưu tiên skill aspnet-core tại .agents/skills/aspnet-core/SKILL.md khi đã được cài cục bộ. Đọc stack-selection, rồi reference đúng module; không đọc/chạy mọi tài nguyên mặc định.
- Browser/UI thật: playwright; debug liên tục có đủ công cụ và quyền phù hợp: playwright-interactive. PDF có yêu cầu bố cục: pdf.
- Figma: chọn workflow đúng nhiệm vụ; đọc figma-use trước mỗi use_figma. Giữ stack Razor/Bootstrap khi chuyển thiết kế vào ứng dụng.
- GitHub review/CI: gh-address-comments hoặc gh-fix-ci đúng trigger. yeet chỉ khi có yêu cầu trọn luồng stage + commit + push + mở PR; commit/push đơn thuần dùng Git.
- security-best-practices chỉ hỗ trợ Python/JS/TS/Go; bảo mật backend C# dùng aspnet-core và nguồn Microsoft/OWASP. Threat model/ownership chỉ khi có yêu cầu tương ứng.
- Hosting, AI/OpenAI, notebook, pet, âm thanh và các dịch vụ ngoài: chỉ chọn khi nhiệm vụ cần. Kiểm tra runtime/tool/auth thực tế; sự hiện diện của skill không chứng minh dịch vụ đã kết nối.

Ưu tiên skill trong .agents/skills của workspace. skills/ và các cây lồng là bản nguồn/tham khảo; lần đồng bộ theo yêu cầu mới nhất bao gồm cả hai cây. Bản clone nhận các snapshot đã versioned, nhưng điều đó không chứng minh mọi skill/tool đã hoạt động. Không nạp/chạy lặp bản trùng hoặc tự cài lại/di chuyển/xóa skill. Nếu phiên hiện tại chưa liệt kê skill, kiểm tra file và hướng dẫn thực tế; không nhận là đã kích hoạt hoặc chạy khi chỉ mới đọc.

## Các quy tắc cần giữ nhất quán

- Theo docs/01, 05, 06, 13, 14: Active group 3–5 do Instructor duyệt; một membership hiệu lực mỗi học phần; invitation/capacity phải atomic.
- Policy gồm role + enrollment + ownership/ReviewerAssignments + state. Admin kỹ thuật không có quyền học thuật mặc định; Reviewer chỉ đọc/Comment nhóm được giao, không mặc định đọc điểm/rubric/dashboard.
- Leader quản lý plan/task/assignment và sửa/nộp Draft report; assignee cập nhật own progress. Report đã nộp bất biến, sửa bằng version mới. Chỉ Instructor finalize/publish; điểm cũ giữ tới atomic replacement.
- Điểm decimal: raw chuẩn hóa 9 số AwayFromZero, display 2 số từ raw; G/I/C riêng, F disabled đến khi công thức được duyệt. Khảo sát anonymous không nối response với user/invitation; receipt/idempotency không chứa responseId.
- File private, chỉ Clean được tải/đính kèm; dùng server UTC, rowversion/ETag, audit đã redacted. AI không thuộc MVP; export/notifications ở giai đoạn sau.
- Khi đổi nghiệp vụ phải cập nhật đồng bộ requirement/rule, schema, quyền, API/UI, test thiết kế và ADR có liên quan.

## Kiểm chứng và Git

Các lệnh .NET/EF/test trong docs/08 là kế hoạch khi project tương lai tồn tại. Trước khi chạy, kiểm tra solution, SDK, DB và phạm vi được yêu cầu. Kiểm tra tài liệu không phải bằng chứng app/test/deploy đã thành công.

Phạm vi đồng bộ theo yêu cầu mới nhất của người dùng. Lần cập nhật này bao gồm toàn bộ nội dung workspace trong ảnh, cả .agents/ và skills/; metadata .git vẫn giữ cục bộ. Không tự loại hoặc thêm lại thư mục dựa trên quy tắc của lượt trước khi yêu cầu mới đã rõ. Trước commit/push kiểm tra diff, secrets, file ngoài tác vụ và remote; không force-push hoặc cuốn thay đổi chưa được giao. Không biến yêu cầu push thành yêu cầu mở PR.

Các node_modules/, dist/, cache Vite, MCP mirror và artifact Playwright sinh khi chạy không phải source; giữ chúng trong .gitignore. Không đưa cấu hình cá nhân, trust backup hoặc credential vào commit.
