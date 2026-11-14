# 12. Deployment và vận hành

> **Cập nhật 14/11/2026:** Có môi trường local React/Node/SQL và hướng dẫn cấu hình; chưa triển khai hosting/SSO/backup drill production. [Bản triển khai, API và kiểm chứng](28_enhancement_implementation_and_operations.md).

**Stack hiện hành 06/11/2026: ReactJS + Node.js/Express theo yêu cầu người dùng và ADR-014.** Các ví dụ/công nghệ/lệnh .NET, EF, Identity, Razor hoặc IIS trong baseline bên dưới là lịch sử, không dùng làm hướng dẫn chạy hiện tại. Xem [09 — Source](09_codebase_structure.md), [24 — Setup](24_frontend_backend_setup.md). Quy tắc nghiệp vụ/bảo mật độc lập framework vẫn phải giữ.

[PROPOSED] Kế hoạch cho ứng dụng web sau M6 kiểm thử; **chưa có CI/CD, artifact, server, migration hoặc deployment đã chạy**. [NOT APPLICABLE] MLOps, model registry, drift và retraining không áp dụng cho MVP.

## 1. Môi trường và trách nhiệm

| Môi trường | Dữ liệu / mục đích | Kiểm soát |
|---|---|---|
| Development | SAMPLE, phát triển và unit/integration | Secrets riêng dev; không bản sao dữ liệu sinh viên thật |
| CI | Database test dùng một lần và fixture SAMPLE | Không dùng credential production; artifacts không chứa secrets |
| Staging | UAT bằng dữ liệu mô phỏng hoặc được phép đã khử nhận diện | Hạ tầng gần production, HTTPS và policy đầy đủ |
| Production | Dữ liệu học phần thực tế sau chấp thuận | DB/file/keys/secrets/domain riêng, truy cập tối thiểu và audit |

[NEEDS CONFIRMATION] Đơn vị vận hành, domain, host, TLS certificate, SQL Server edition/license, malware scanner, lịch bảo trì, người trực và kênh thông báo chưa được xác định. Chưa thể tuyên bố production ready.

| Trách nhiệm | Người/nhóm đề xuất |
|---|---|
| Duyệt nghiệp vụ, phạm vi điểm công bố | Giảng viên phụ trách và chủ nhiệm dự án |
| Review code/migration và đóng gói | Technical Lead |
| Thiết lập host, TLS, backup và khôi phục | Người vận hành được chỉ định |
| Quản trị tài khoản kỹ thuật | Admin; không tự động quyền đọc nội dung học phần |
| UAT và xác nhận kịch bản | Đại diện giảng viên/sinh viên dùng SAMPLE |

Một người có thể kiêm nhiệm trong nhóm nhỏ nhưng không bỏ bước review cho thay đổi điểm, quyền, schema hoặc khôi phục production.

## 2. Phương án host

[PROPOSED] Một bản phát hành modular monolith trên Windows Server/IIS + ASP.NET Core Hosting Bundle tương thích .NET 10; SQL Server có backup riêng; kho evidence và Data Protection keys ngoài cây deploy. Phiên bản OS/runtime/Hosting Bundle phải VERIFY trên ma trận hỗ trợ tại thời điểm triển khai. Căn cứ chung: [Microsoft IIS hosting](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/iis/?view=aspnetcore-10.0).

Phương án thay thế: Linux + reverse proxy/Kestrel và SQL Server được hỗ trợ từ xa, chỉ chọn khi đội vận hành đáp ứng. Không cần Kubernetes hoặc microservices cho MVP. SQL Server Developer chỉ dùng dev/test theo [tài liệu edition](https://learn.microsoft.com/en-us/sql/sql-server/editions-and-components-of-sql-server-2022?view=sql-server-ver17); production edition chưa chốt.

Service account của app có quyền DML tối thiểu, không db_owner/schema admin. Migration principal tách biệt và chỉ dùng trong release job. File root không execute, không anonymous read, không nằm trong wwwroot. Cấu hình production vô hiệu developer exception page và buộc TLS.

## 3. Pipeline CI/CD dự kiến

```mermaid
flowchart LR
    Commit["Commit được review"] --> Restore["Restore từ version pins"]
    Restore --> Build["Build và static checks"]
    Build --> Test["Unit, integration, HTTP và security tests"]
    Test --> Scan["Dependency, license và secrets scan"]
    Scan --> Pack["Artifact bất biến và migration đã review"]
    Pack --> Stage["Deploy staging"]
    Stage --> UAT["Smoke, UAT và restore rehearsal"]
    UAT --> Gate["Duyệt phát hành theo đơn vị"]
    Gate --> Backup["Backup nhất quán và kiểm tra"]
    Backup --> Prod["Migration kiểm soát và deploy production"]
    Prod --> Verify["Smoke, quan sát và quyết định giữ hoặc rollback"]
```

Đây là luồng thiết kế; không có cấu hình pipeline đã tạo. Không ghi DONE khi mới mô tả. Gate do quy trình dự án tương lai xác định, không phải yêu cầu xác nhận từng file của đợt tài liệu hiện tại.

Điều kiện bắt buộc của artifact: commit ID, SDK/runtime và package versions thực tế, kết quả checks, migration target/version, thời gian đóng gói và checksum. Build một lần, dùng cùng artifact cho staging và production; không rebuild từ branch động trong lúc deploy.

## 4. Migration và tương thích

[PROPOSED] Dùng EF migration đã review; SQL script hoặc bundle là artifact riêng. Thực hiện trên staging từ schema hiện tại và dữ liệu thử trước production. Tài liệu Microsoft yêu cầu kiểm tra migration trước áp dụng và tách identity triển khai: [Applying migrations](https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/applying).

Quy trình:

1. Xác nhận target database, environment và version ứng dụng đang chạy.
2. Review thay đổi nullability, FK, unique/check/index, khóa bảng và nguy cơ mất dữ liệu; không tự đổi rename thành drop/add.
3. Tạo bản sao DB + evidence + key manifest nhất quán, kiểm tra khả năng đọc bản sao.
4. Tạm dừng ghi nếu thay đổi không tương thích; áp script/bundle bằng migration principal.
5. Deploy artifact tương thích schema mới; chạy smoke bằng dữ liệu/đối tượng kiểm thử được phép.
6. Mở ghi sau khi checks đạt; lưu thời điểm, người thực hiện, schema version và kết quả.

Ưu tiên expand/contract cho thay đổi ảnh hưởng bản cũ. Không auto-migrate lúc app startup trong production. Không áp down migration mù khi có dữ liệu mới; rollback ứng dụng chỉ khi schema vẫn tương thích.

## 5. Backup/restore — FR-018 và API-018 operations contract

[PROPOSED] Sao lưu là tác vụ vận hành, **không cung cấp HTTP restore endpoint cho người dùng app**. Tần suất, retention, RPO và RTO là [NEEDS CONFIRMATION]. Mốc tham khảo để lập pilot: RPO ≤24 giờ và RTO ≤4 giờ, chưa phải SLA và chưa có thử nghiệm chứng minh.

Phạm vi bản sao gồm:

- Database, lịch sử report/rubric/evaluation và AuditLogs theo chính sách lưu.
- File evidence với storage key, hash, size và trạng thái quét.
- Cấu hình không nhạy cảm cùng tham chiếu secret store; khóa cần thiết khôi phục phải sao lưu bằng kênh bảo vệ riêng.
- Manifest gồm backup ID, UTC, app/schema version, file snapshot boundary, checksum và người chịu trách nhiệm.

Không lưu secrets dạng rõ vào cùng gói backup. Quyền đọc backup tách khỏi Admin ứng dụng; mã hóa khi lưu/truyền, có ít nhất một bản sao tách khỏi host và kiểm soát truy cập.

Để nhất quán DB và file, có thể tạm dừng ghi trong pilot, chốt manifest rồi backup DB/file trong cùng cửa sổ; nếu vận hành liên tục phải có cơ chế snapshot/versioned storage và quy trình khôi phục được kiểm chứng. Không giả định copy thư mục trong khi upload là snapshot nhất quán.

Khôi phục thử:

1. Tạo môi trường cô lập không gửi thông báo ra ngoài.
2. Xác minh checksum, quyền đọc khóa và khả năng restore DB.
3. Restore file đúng manifest; đối soát metadata Clean và object tồn tại/hash khớp.
4. Kiểm tra nhóm, bản nộp, rubric snapshot, điểm Published và liên kết bản Superseded.
5. Kiểm tra token đã dùng vẫn bị chặn, quyền bị thu hồi vẫn bị chặn, người ngoài nhóm không đọc file.
6. Ghi thời gian thực đo và phần dữ liệu không khôi phục được; chỉ đánh dấu đạt RPO/RTO sau khi có chứng cứ.

Với backup cũ, có thể phát sinh token đã sử dụng sau snapshot nhưng chưa có trong DB phục hồi. Sau sự cố cần thu hồi/đóng các survey invitation còn hiệu lực, đổi secrets liên quan khi cần và đối soát giao dịch, thay vì chấp nhận replay như dữ liệu hợp lệ.

## 6. Rollback và sự cố

| Tình huống | Xử lý |
|---|---|
| Artifact mới lỗi, schema backward compatible | Chuyển về artifact trước, giữ file/keys bền vững; smoke lại |
| Migration lỗi trước commit | Dừng release, kiểm tra trạng thái transaction và migration history, không chạy lại mù |
| Migration đã làm mất dữ liệu | Dừng ghi, đánh giá restore/forward fix theo manifest và RPO; cần người có thẩm quyền quyết định |
| Lộ credentials hoặc invitation tokens | Thu hồi/rotate, giới hạn truy cập, bảo toàn log đã che dữ liệu, điều tra phạm vi |
| Sai công thức hoặc điểm đã công bố | Ngừng công bố mới; tạo revision theo [05](05_ai_model_design.md), không sửa trực tiếp lịch sử |
| Kho file bị thiếu/hỏng | Ngăn tải file sai, đối soát hash/backup; không đánh dấu Clean khi chưa có object |

Không xem restore backup là chức năng “undo” thông thường. Các thay đổi phát sinh sau snapshot có thể mất; ghi nhận và đối soát trước mở lại hệ thống.

## 7. Monitoring và audit

| Chỉ số | Hành động dự kiến |
|---|---|
| Tỷ lệ 5xx, health check SQL/file | Cảnh báo người trực khi vượt ngưỡng được duyệt |
| p95 request/dashboard | So mục tiêu thử nghiệm [07](07_experiment_and_evaluation.md), điều tra query scope/index |
| Tuổi backup gần nhất / restore rehearsal | Cảnh báo backup trễ hoặc chưa có bằng chứng restore |
| Dung lượng DB/file, số Quarantined | Cảnh báo trước hết quota; không bỏ bước quét để giải tắc |
| Xung đột 409, lời mời/survey bị replay | Phân biệt cạnh tranh bình thường và dấu hiệu lạm dụng |
| Thay role, chốt/công bố điểm, archive nhóm | Audit actor/scope/action/time/version và lý do theo quyền |

Log không chứa raw tokens, mật khẩu, connection string đầy đủ, nội dung phản hồi riêng hoặc bảng điểm. CorrelationId giúp truy vấn mà không phải chia sẻ dữ liệu nhạy cảm. Log vận hành và AuditLogs có quyền đọc/retention riêng. RULE-17 yêu cầu audit tối thiểu atomic với thay đổi nhạy cảm.

## 8. Checklist trước mở pilot

- [ ] Đã duyệt M0, phạm vi học phần và người chốt điểm rõ ràng.
- [ ] M6 có test artifacts, UAT và lỗi nghiêm trọng đã xử lý.
- [ ] HTTPS, secrets, cookie/CSRF, resource policies, upload scanning đã kiểm chứng.
- [ ] Runtime/DB license/version pins và migration target được ghi nhận.
- [ ] Backup/restore rehearsal thành công với file + DB + keys.
- [ ] Rollback rehearsed, người trực và runbook liên lạc được phân công.
- [ ] Không có tài khoản admin/password mặc định; SAMPLE không lẫn dữ liệu thật.
- [ ] Toàn bộ mục hiện chưa có bằng chứng thực thi; trạng thái ở [17](17_project_readiness_checklist.md).
