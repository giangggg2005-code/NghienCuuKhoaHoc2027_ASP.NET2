# 43 — Trang nộp bài theo yêu cầu giảng viên và công việc nhóm

Cập nhật 23/11/2026 theo hai ảnh LMS chủ dự án cung cấp. Giữ ReactJS/Node.js/SQL Server và quy trình Project Design; bố cục dùng token hiện có, không sao chép thương hiệu hoặc theme ngoài.

## Hai giao diện riêng

- Bài giảng viên giao: `/project-design/{sinh-vien|giang-vien}/bai-nop/giang-vien/:milestoneId`. Được mở từ kế hoạch hoặc danh mục bài báo cáo của nhóm. Giảng viên giao mốc cho nhóm; trưởng nhóm đại diện nhóm nộp, thành viên khác xem bài của nhóm. Giảng viên phụ trách xem và phản hồi tại cùng hồ sơ.
- Công việc thống nhất/phân công trong nhóm: `/project-design/{sinh-vien|giang-vien}/bai-nop/nhom/:taskId`. Mở từ nhiệm vụ. Mỗi người được giao có bản soạn và lịch sử riêng; trưởng nhóm duyệt công việc. Nhiệm vụ từ Work poll giữ quyết định và người được phân công theo luồng hiện hành.
- Phần đầu gồm breadcrumb học phần/nhóm, tên bài, thời điểm mở/bắt đầu, hạn nộp, người giao, yêu cầu, kết quả cần có và tài liệu hướng dẫn.
- Phần trạng thái gồm tình trạng bài làm/phản hồi, thời gian nộp hoặc thời gian còn lại, lần chỉnh sửa cuối, tệp nộp và nội dung. Bài giảng viên có lối vào điểm đã công bố; công việc nhóm chỉ duyệt kết quả, không tự đặt điểm.
- Lịch sử có từng lần nộp, người nộp, thời gian, cờ trễ, tệp, nội dung và phản hồi; dùng khung mở khi cần. Mobile chuyển bảng trạng thái sang các cặp nhãn–giá trị, tên tệp dài xuống dòng, không tràn ngang.

## Soạn, nộp và sửa bài

Bấm Thêm bài làm/Sửa bài làm để soạn nội dung và đính kèm, sau đó Lưu bài làm. Bản soạn lưu trong SQL, tiếp tục được sau tải lại; đóng/mở vùng soạn giữ phần đang nhập trong phiên trang. Nộp bài là bước xác nhận riêng, gửi bản đã lưu. Khi đang soạn không hiện nút nộp bản cũ để tránh gửi nhầm nội dung chưa lưu.

Loại bỏ bản soạn chỉ xóa nội dung đang chuẩn bị, có xác nhận và kiểm tra version. Tệp đã tải lên vẫn thuộc thư viện cá nhân; các bài đã nộp giữ nguyên. Ảnh tham khảo có nút sửa/loại bỏ bài đã nộp; dự án áp dụng quy tắc Word: sửa bằng lần nộp mới sau yêu cầu chỉnh sửa, không ghi đè/xóa bản đã nộp.

- Thành viên cần tiếp nhận việc trước khi chuẩn bị kết quả. Một người không nộp lại hoặc đổi tiến độ sau khi đã nộp, kể cả đồng thực hiện chưa nộp; server chặn cả API cũ. Khi mọi người đã nộp, nhiệm vụ chuyển PendingReview. Leader duyệt hoặc yêu cầu sửa với lý do; bản mới có revision riêng và giữ tệp/nhận xét cũ.
- Báo cáo của nhóm giữ report_versions hiện có; chỉ tạo phiên bản kế khi giảng viên RevisionRequested. Mốc chưa mở không nhận bài; nộp trễ theo allowLate và cờ trễ lấy thời gian server. Sau cuối kỳ sinh viên chỉ xem; giảng viên vẫn hoàn tất phản hồi khi học phần chưa bị admin khóa.
- Tệp PDF/PNG/JPEG tối đa 50 MB, private và Clean theo policy cũ. Tài liệu giảng viên được liên kết tới từng nhóm được giao; nhóm khác không tải được. Tệp kết quả riêng liên kết với đúng lần nộp; chỉnh tài liệu yêu cầu không làm mất quyền đọc tệp lịch sử trong nhóm có quyền.
- Bản soạn chỉ chủ sở hữu đọc, kể cả giảng viên/đồng thực hiện; group/role/enrollment/state kiểm trên server. PUT/DELETE dùng CSRF và version; lỗi 409 giữ nội dung để người dùng kiểm tra. Không tự seed Dev.

## Dữ liệu và hợp đồng

Migration 020 tạo task_submissions, task_submission_files, milestone_materials, submission_drafts. Task submission lưu content, submitted_at, late, revision và phản hồi; submitted_at dùng cùng timestamp với task_assignees, không đổi kết quả trước. Bài nộp có trước migration được trình bày từ dữ liệu đã ghi nhận; không tự đoán tệp hoặc dựng các lần nộp trước đó. Không sửa migration đã áp dụng.

| API (tiền tố /api/v1) | Hành vi |
|---|---|
| GET /submissions/task/:id | Yêu cầu, tài liệu, người thực hiện, lịch sử và quyền; draft chỉ của người gọi |
| GET /submissions/report/:id | id là milestone; bài nhóm, tệp, phản hồi và quyền; draft chỉ owner |
| PUT /submission-drafts/:kind/:id | kind task/report; version, content, fileIds, driveUrl tùy report; validate owner/Clean/binding trước ghi |
| DELETE /submission-drafts/:kind/:id | version; chỉ xóa bản soạn có quyền, không xóa bản nộp |
| POST /tasks/:id/action | Giữ hợp đồng cũ; submit ghi snapshot/tệp và xóa draft cùng transaction; complete/reject cập nhật phản hồi bản Pending |
| POST /academic/groups/:id/reports | Giữ bản nộp bất biến; xóa draft của người nộp trong transaction |
| POST /academic/courses/:id/milestones | Thêm attachmentIds tùy chọn, tối đa 10; giảng viên đính tài liệu cho các nhóm đã chọn |

Trang mới gửi draftVersion khi nộp; server kiểm tra version và nội dung/tệp đang lưu cùng transaction, trả 409 nếu bản soạn đã đổi hoặc đã nộp ở phiên khác. Hợp đồng API cũ không có draftVersion tiếp tục hoạt động theo quyền/state/version nhiệm vụ hiện có.

API đọc trả private,no-store. Giữ URL mapping chung; Admin/Expert không có quyền học thuật mặc định, không suy quyền từ menu. Không thay cách tính điểm hoặc tỷ lệ đóng góp.

## Kiểm chứng

- Migration 020 áp dụng trên đúng Dev/Test đã được cho phép, không thêm dữ liệu vào Dev.
- Build React/Node/MCP, typecheck và unit đạt: frontend 28/28, backend 37/37. MCP smoke 11 tool, 2 prompt, 114 resource; review 102 file, 0 lỗi/cảnh báo.
- SQL integration đạt 125/125 theo hai đợt tuần tự 97 + 28, mã thoát 0. Kiểm tra riêng 6 case mới sau bổ sung tham chiếu bản soạn cũng đạt: role/group/file ACL, draft owner-only và stale version/CSRF, nộp từng người trước khi chờ duyệt, revision/file lịch sử, báo cáo giảng viên và immutable review, thời điểm mở/allowLate/khóa học phần. Bản soạn sai version khi nộp bị 409 và không tạo bài nộp.
- Playwright kiểm tra trực tiếp trên Test riêng: tiếp nhận → soạn → đóng/mở vẫn giữ nội dung → tải PDF thật qua bộ quét → lưu → reload → sửa → nộp có xác nhận → leader yêu cầu sửa → nộp lại → duyệt. Bài giảng viên: leader nộp và giảng viên phản hồi; xác nhận trạng thái Approved và thông báo đúng, không còn lời chờ duyệt sau khi đã duyệt. Kiểm tra sidebar theo đúng khu vực.
- Đã xem ảnh desktop 1440px và mobile 390×844: bảng nhãn–giá trị, tệp dài, phản hồi và lịch sử không tràn ngang. API chính vẫn hoạt động sau cập nhật; QA không chạy scheduler hoặc mail worker.
- Diff/UTF-8/mẫu credential và 718 liên kết tài liệu đạt. Artifact, tài khoản kiểm thử, storage, credential, dependency, build output và cấu hình cá nhân không vào commit.

Phạm vi kiểm chứng là local Dev/Test; không phải nghiệm thu hạ tầng production hoặc xác nhận thư Gmail/Drive đã được giao/cấp quyền ngoài hệ thống.
