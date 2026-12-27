-- Trợ lý AI: phỏng vấn trực tiếp (offline) và đánh giá cân bằng khối lượng công việc.
-- Nối tiếp 026; không sửa migration đã áp dụng.
--
-- Lưu ý quyền riêng tư: bảng đánh giá chỉ đọc dữ liệu khối lượng công việc và
-- tiến độ đã ghi nhận; không suy ra điểm, không tự sửa bảng đóng góp.

-- 1. Cho phép thêm hình thức phỏng vấn trực tiếp (quay video ngoại tuyến).
--    'Video' giữ nguyên nghĩa là họp trực tuyến qua web và tự ghi hình.
DECLARE @modeConstraint sysname = (
  SELECT name FROM sys.check_constraints
  WHERE parent_object_id = OBJECT_ID('dbo.evaluation_requests')
    AND definition LIKE '%mode%'
);
IF @modeConstraint IS NOT NULL
  EXEC('ALTER TABLE dbo.evaluation_requests DROP CONSTRAINT ' + @modeConstraint);
ALTER TABLE dbo.evaluation_requests WITH CHECK
  ADD CONSTRAINT CK_evaluation_requests_mode
  CHECK(mode IN ('Questions','Written','Video','VideoOffline'));

-- 2. Tệp minh chứng của buổi phỏng vấn trực tiếp: video bắt buộc, ghi chú tuỳ chọn.
CREATE TABLE dbo.evaluation_recordings (
 request_id uniqueidentifier NOT NULL REFERENCES dbo.evaluation_requests(id),
 attachment_id uniqueidentifier NOT NULL REFERENCES dbo.attachments(id),
 kind varchar(20) NOT NULL CHECK(kind IN ('offline-video','offline-notes')),
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 PRIMARY KEY(request_id,attachment_id)
);
EXEC(N'CREATE INDEX IX_evaluation_recordings_request ON dbo.evaluation_recordings(request_id,kind)');

-- 3. Kết quả đối chiếu khối lượng công việc giữa các thành viên của nhóm.
CREATE TABLE dbo.ai_workload_checks (
 id uniqueidentifier NOT NULL PRIMARY KEY,
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 group_id uniqueidentifier NOT NULL REFERENCES dbo.project_groups(id),
 milestone_id uniqueidentifier NULL REFERENCES dbo.group_milestones(id),
 result_json nvarchar(max) NOT NULL CHECK(ISJSON(result_json)=1),
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
EXEC(N'CREATE INDEX IX_ai_workload_checks_group ON dbo.ai_workload_checks(group_id,created_at)');
