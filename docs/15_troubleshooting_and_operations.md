# 15. Troubleshooting và runbook vận hành

[PROPOSED] Các tình huống **dự kiến**, không phải lỗi đã xảy ra. Chưa có ứng dụng chạy, log runtime hoặc incident thực tế. Mục tiêu là thống nhất cách kiểm tra, khắc phục và xác minh sau khi triển khai.

## 1. Nguyên tắc chẩn đoán

1. Xác định environment, app/schema version, UTC, thao tác, mã lỗi và correlationId.
2. Thu bằng chứng tối thiểu đã che dữ liệu; không yêu cầu người dùng gửi mật khẩu, raw invitation token, connection string hoặc bảng điểm.
3. Phân biệt policy từ chối hợp lệ với lỗi hệ thống; không bỏ kiểm tra quyền để “sửa” 403/404.
4. Tái hiện bằng SAMPLE trên môi trường thử; tránh sửa DB production thủ công.
5. Chọn khắc phục có thể review và rollback; xác minh cùng kịch bản và một ca sai quyền.
6. Ghi incident, nguyên nhân, tác động và việc phòng ngừa; chỉ kết luận đã sửa khi có chứng cứ.

Admin kỹ thuật chỉ xem thông tin vận hành trong phạm vi cấp. Truy cập nội dung học phần để hỗ trợ cần quyền riêng có thời hạn và audit, không lấy role Admin làm quyền đọc toàn bộ.

## 2. Ma trận sự cố dự kiến

| Dấu hiệu / mã | Nguyên nhân có thể | Kiểm tra an toàn | Khắc phục đề xuất | Xác minh |
|---|---|---|---|---|
| Login thất bại, 401 hoặc redirect lặp | Tài khoản khóa, cookie, sai scheme/returnUrl, clock lệch | Trạng thái Identity đã che email, HTTPS, cookie flags, thời gian server | Mở khóa theo quy trình; sửa cookie/scheme; đồng bộ clock | Đăng nhập SAMPLE hợp lệ; sai mật khẩu vẫn bị từ chối, returnUrl ngoài site bị chặn |
| Mất session sau deploy | Data Protection keys không bền vững/không đọc được | Key directory, ACL service account, app name và host nodes | Khôi phục cấu hình key store phù hợp; rotate có kiểm soát nếu cần | Session/re-login ổn định qua recycle; token hết hạn không hồi sinh |
| 403/404 khi mở nhóm hoặc evidence | Không enrollment, sai CourseOfferingId, đã đổi nhóm hoặc policy lỗi | Chain học phần–nhóm–resource và Enrollment/ReviewerAssignments hiện hành | Sửa phân công qua use case được phép; không đổi ID client để vượt scope | Người đúng nhóm truy cập; tài khoản khác nhóm vẫn 404 |
| Không kích hoạt nhóm / 409 lúc nhận lời mời | Dưới 3 thành viên, đã đủ 5, trùng nhóm hoặc rowversion cũ | Count GroupMembers, lời mời Pending, nhóm chưa Archived trong học phần | Hoàn tất mời; tải lại; giảng viên xử lý archive theo lý do | Nhóm 3–5 Active; concurrent accepts không tạo người thứ 6 hoặc 2 nhóm |
| Task không đổi trạng thái / 422 hoặc 409 | Sai transition, percent không hợp lệ, assignee ngoài nhóm | State/percent và quyền thành viên hiện tại | Sửa input đúng contract, tải version mới; không update SQL trực tiếp | Done=100, Todo=0; Cancelled không nằm mẫu số dashboard |
| Không nộp báo cáo | Quá hạn, file chưa Clean, thiếu dữ liệu hoặc version xung đột | ReportPeriod, AllowLate, UTC, trạng thái evidence và rowversion | Sửa Draft hoặc chờ scan; giảng viên cấu hình thời hạn theo quyền | Nộp đúng tạo bản bất biến; AllowLate=false vẫn chặn quá hạn |
| Sửa báo cáo đã nộp bị chặn | Quy tắc lịch sử phiên bản hoạt động đúng | ProgressReport state và ReportVersions | Giảng viên yêu cầu sửa; tạo Draft revision từ bản cũ | Bản Submitted cũ không đổi, attachment snapshot giữ nguyên |
| Upload 413/422 | Quá giới hạn host/app, extension/signature không hợp lệ | Kích thước byte, allowlist, reverse proxy limits; không mở file trên máy cá nhân | Dùng định dạng/dung lượng được phép; đồng bộ giới hạn host với app | File hợp lệ vào Quarantined; fake extension vẫn bị từ chối |
| File Quarantined kéo dài | Scanner lỗi/hết quota/worker không chạy | Queue age, scanner health và storage ACL | Khôi phục scanner, retry giới hạn; giữ fail closed | File chỉ tải khi Clean; Rejected không tải và không attach bản nộp |
| Metadata tồn tại nhưng file mất | Deploy đè storage, ACL thay đổi hoặc backup thiếu file | Storage key đã chuẩn hóa, tồn tại object, checksum và manifest | Khôi phục đúng object hoặc khóa tải và thông báo trạng thái; không tạo file trống | Hash/size đúng, tải có quyền; backup rehearsal phát hiện missing object |
| SQL connection thất bại | Instance/service/DNS/firewall, TLS hoặc principal quyền sai | Health check, trạng thái service, trust certificate; che connection string | Sửa hạ tầng/cert/quyền tối thiểu; không bật TrustServerCertificate production để né lỗi | Kết nối TLS hợp lệ, runtime principal vẫn không có schema admin |
| EF migration không áp dụng | Sai target/environment, schema lệch, unique vi phạm hoặc quyền không đủ | Migration history, script đã review, DB target và backup ID | Dừng rollout; sửa forward migration hoặc kế hoạch restore theo [12](12_deployment_and_mlops.md) | Staging từ schema trước lên được, constraint và dữ liệu giữ đúng |
| Survey token không dùng được | Hết hạn, đã dùng, Closed hoặc token sai | Hash lookup và trạng thái, không log token thô | Cấp lời mời mới theo policy nếu được phép; không reset Used tùy tiện | Token cũ vẫn bị chặn, token mới chỉ nhận đúng một lượt |
| Survey nhận trùng hoặc thiếu answers | Thiếu atomic consume/insert, retry sau timeout hoặc validation thiếu | Transaction receipt, count response, answer validation, audit metadata | Đóng nhận nếu có lỗi toàn vẹn; sửa transaction, đối soát theo quyền | Hai request đồng thời chỉ một commit; không có used-token mà thiếu response do rollback lỗi |
| Điểm rubric sai hoặc lệch làm tròn | Sai scale/weight, chia số nguyên, double, làm tròn từng tiêu chí | Snapshot rubric, điểm tiêu chí, total weight=1, decimal formula | Tính lại bằng engine với test oracle; chưa công bố thì sửa Draft, đã công bố thì revision | SAMPLE 40/35/25 với 8/7/9 cho 7.90; rounding midpoint theo AwayFromZero |
| Sinh viên thấy điểm chưa công bố | Query/DTO/cache không lọc Published hoặc thiếu scope | Endpoint trả fields, server policy, cache keys và correlationId | Chặn lộ ngay, vô hiệu cache, đánh giá phạm vi incident, sửa projection | Draft/Finalized bị ẩn trên mọi route, dashboard và export |
| Dashboard chậm hoặc số khác report | N+1, thiếu index/filter, dùng bản Draft, đếm Cancelled/phiên bản cũ | Query plan đã che dữ liệu, thời gian query và công thức KPI | Sửa projection/index/pagination; đối chiếu định nghĩa chỉ số | Cùng dữ liệu oracle ra cùng kết quả; đo lại đúng workload, không tự ghi pass |
| IIS 500/502 hoặc app không khởi động | Thiếu Hosting Bundle/runtime, sai architecture, ACL/cấu hình | Event log đã che secrets, runtime version, app pool identity | Cài runtime đã duyệt, sửa ACL/config và deploy artifact đúng | Health checks, login, scoped read/write và file download qua HTTPS |
| Audit không ghi được | Quyền/DB/constraint hoặc dung lượng | Error metadata, transaction rollback và storage quota | Khôi phục nguyên nhân; giữ fail closed cho thay đổi nhạy cảm | Thay quyền/điểm có audit cùng commit, lỗi audit không để đổi điểm một phần |
| Restore thành công SQL nhưng thiếu minh chứng | Chỉ sao lưu DB hoặc manifest không nhất quán | Backup scope, object keys, hash và mốc thời gian | Restore file/keys đúng manifest; không mở hệ thống trước đối soát | Ca báo cáo có 2 minh chứng tải được theo quyền, replay token vẫn bị kiểm soát |

Mã HTTP authoritative ở [13](13_api_and_interface_contracts.md): JSON chưa xác thực 401; role sai 403; tài nguyên ngoài scope 404; semantic validation 422; state/concurrency 409. API-018 là hợp đồng vận hành, không có HTTP endpoint restore trong MVP.

## 3. Kiểm tra đọc sau này — CHƯA CHẠY

Các lệnh mẫu cho môi trường tương lai, cần chọn đúng host; không chứa thông tin xác thực:

```powershell
dotnet --info
Get-Service -Name 'MSSQL*' -ErrorAction SilentlyContinue
Get-Item -LiteralPath 'D:\ProjectDesignData\evidence-dev' -ErrorAction SilentlyContinue
```

Đường dẫn là SAMPLE dev, chưa có trên máy và không phải production target. Không chạy lệnh sửa DB, reset quyền, xóa files, nới CORS/CSRF hay tắt scanner chỉ để vượt lỗi.

Khi chẩn đoán migration, so script/version và environment theo [08](08_environment_and_setup.md); không coi dotnet ef database update là bước sửa mặc định. Khi chẩn đoán upload, so metadata với storage key do server sinh; không ghép đường dẫn từ tên file người dùng.

## 4. Runbook phục hồi nghiệp vụ

**Nhóm không thể hoàn tất:** Giảng viên xem enrollment và membership đúng học phần, giải quyết nhóm Draft bỏ dở bằng archive có lý do nếu hợp lệ. Không cho trưởng nhóm tự archive để tránh lịch sử đóng góp. Không xóa cascade nhiệm vụ/báo cáo/điểm để giải quyết trùng nhóm.

**Sai điểm đã công bố:** Giữ bản Published hiện hành; giảng viên tạo Draft revision liên kết bản trước, sửa score theo rubric snapshot, Finalize rồi Publish thay thế atomically; bản cũ Superseded và vẫn audit được. Không sửa trọng số rubric đã dùng. Công thức F chưa được phê duyệt thì tiếp tục disabled.

**Khảo sát ẩn danh bị nghi lộ:** Hạn chế đọc dữ liệu, dừng công bố tổng hợp có nguy cơ nhận diện; kiểm tra response schema có user/invitation FK không, loại log/query string có token. Không hứa ẩn danh tuyệt đối hoặc xuất bảng mapping để tìm người trả lời.

**Nghi upload độc:** Giữ file ở Quarantined/Rejected, khóa tải, bảo toàn metadata/hash và evidence incident theo quyền; dùng môi trường phân tích được phép, không mở trực tiếp. File scanner trả lỗi không đồng nghĩa Clean.

## 5. Hồ sơ incident tối thiểu

```text
IncidentId: mã nội bộ
Environment: dev / staging / production
DetectedAtUtc: thời điểm UTC
AppVersion / SchemaVersion: bản thực tế
CorrelationId: ID truy vết đã lọc
Operation / Scope: hành động và phạm vi tối thiểu
Observed / Expected: hiện tượng và kỳ vọng theo contract
Impact: phạm vi người dùng/dữ liệu đã xác minh
Evidence: log hoặc artifact đã che dữ liệu
Mitigation / Owner / Verification: xử lý, người phụ trách, kết quả thực tế
FollowUp: nguyên nhân gốc, test hồi quy hoặc runbook cần sửa
```

[NEEDS CONFIRMATION] Người nhận incident, thời gian phản hồi, lịch trực, chính sách retention và quy trình thông báo sự cố dữ liệu do đơn vị phê duyệt; chưa có SLA hoặc thủ tục UEF được cung cấp. Security chi tiết ở [14](14_security_privacy_and_responsible_ai.md).
