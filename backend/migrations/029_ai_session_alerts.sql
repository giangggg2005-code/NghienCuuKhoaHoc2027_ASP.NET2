-- Trợ lý AI: lưu ý/cảnh báo ghim kiểu chat nhóm cho từng buổi phỏng vấn.
-- Nối tiếp 028; không sửa migration đã áp dụng.
--
-- Lưu ý quyền riêng tư: lưu ý chỉ thuộc buổi phỏng vấn mà người dùng đã có
-- quyền truy cập (chủ sở hữu, chuyên gia được giao, giảng viên phụ trách lớp).
-- Không lưu nội dung thô của video; mô tả là tổng hợp kỹ thuật.

CREATE TABLE dbo.ai_session_alerts (
 id uniqueidentifier NOT NULL PRIMARY KEY,
 request_id uniqueidentifier NOT NULL REFERENCES dbo.evaluation_requests(id),
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 source_type varchar(24) NOT NULL CHECK(source_type IN ('TIER1_META','TIER2_AUDIO','TIER3_TOPIC','VIDEO_WORD_DIFF','BIAS_DETECTOR','MANUAL_PIN')),
 severity varchar(10) NOT NULL CHECK(severity IN ('WARN','CRITICAL')),
 title nvarchar(200) NOT NULL,
 description nvarchar(1000) NOT NULL DEFAULT N'',
 suggestion nvarchar(1000) NOT NULL DEFAULT N'',
 timestamp_sec int NULL CHECK(timestamp_sec IS NULL OR timestamp_sec >= 0),
 document_id uniqueidentifier NULL REFERENCES dbo.ai_documents(id),
 status varchar(12) NOT NULL DEFAULT 'UNRESOLVED' CHECK(status IN ('UNRESOLVED','RESOLVED','EXPLAINED')),
 resolution_note nvarchar(1000) NULL,
 resolved_by uniqueidentifier NULL REFERENCES dbo.users(id),
 resolved_at datetime2 NULL,
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
EXEC(N'CREATE INDEX IX_ai_session_alerts_request_status ON dbo.ai_session_alerts(request_id,status,created_at DESC)');
