-- Trợ lý AI dùng chung cho báo cáo, nội dung phỏng vấn và nhiệm vụ.
-- Nối tiếp 025 (gộp từ nhánh Node 025_ai_assistant_hub ngày 27/12/2026; đổi tên bảng hội thoại thành ai_hub_* để không trùng 025_ai_assistants). Không sửa migration đã áp dụng.
--
-- Lưu ý quyền riêng tư: hội thoại AI chỉ thuộc tài khoản đã đăng nhập;
-- kết quả đối chiếu không tự động ghi điểm và không suy ra mức đóng góp.

-- 1. Hội thoại trợ lý AI: mỗi tài khoản một hội thoại riêng theo ngữ cảnh.
CREATE TABLE dbo.ai_hub_conversations (
 id uniqueidentifier NOT NULL PRIMARY KEY,
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 scope varchar(24) NOT NULL DEFAULT 'general' CHECK(scope IN ('general','report','interview','task')),
 title nvarchar(200) NOT NULL DEFAULT N'',
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 UNIQUE(user_id,scope)
);
EXEC(N'CREATE INDEX IX_ai_conversations_user ON dbo.ai_hub_conversations(user_id,updated_at)');

-- 2. Tin nhắn trong hội thoại AI (người dùng và trợ lý luân phiên).
CREATE TABLE dbo.ai_hub_messages (
 id uniqueidentifier NOT NULL PRIMARY KEY,
 conversation_id uniqueidentifier NOT NULL REFERENCES dbo.ai_hub_conversations(id),
 author varchar(12) NOT NULL CHECK(author IN ('user','assistant')),
 body nvarchar(max) NOT NULL,
 kind varchar(24) NOT NULL DEFAULT 'text' CHECK(kind IN ('text','warning','proposal','result')),
 payload_json nvarchar(max) NULL CHECK(payload_json IS NULL OR ISJSON(payload_json)=1),
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
EXEC(N'CREATE INDEX IX_ai_messages_conversation ON dbo.ai_hub_messages(conversation_id,created_at)');

-- 3. Kết quả đối chiếu nội dung: báo cáo, nội dung trao đổi phỏng vấn.
CREATE TABLE dbo.ai_assessments (
 id uniqueidentifier NOT NULL PRIMARY KEY,
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 subject_kind varchar(20) NOT NULL CHECK(subject_kind IN ('report','interview','task')),
 subject_id uniqueidentifier NULL,
 group_id uniqueidentifier NULL REFERENCES dbo.project_groups(id),
 model_version varchar(40) NOT NULL,
 score int NULL,
 level varchar(12) NULL CHECK(level IS NULL OR level IN ('warning','high')),
 result_json nvarchar(max) NOT NULL CHECK(ISJSON(result_json)=1),
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
EXEC(N'CREATE INDEX IX_ai_assessments_user ON dbo.ai_assessments(user_id,subject_kind,created_at)');

-- 4. Chỉ số ghi hình phỏng vấn: máy chủ nhận kết quả đo phía trình duyệt.
CREATE TABLE dbo.ai_recording_metrics (
 id uniqueidentifier NOT NULL PRIMARY KEY,
 request_id uniqueidentifier NOT NULL REFERENCES dbo.evaluation_requests(id),
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 metrics_json nvarchar(max) NOT NULL CHECK(ISJSON(metrics_json)=1),
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 UNIQUE(request_id,user_id)
);

-- 5. Thông báo nhỏ của trợ lý AI: sinh khi có việc cần người dùng xem.
CREATE TABLE dbo.ai_notices (
 id uniqueidentifier NOT NULL PRIMARY KEY,
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 topic varchar(40) NOT NULL,
 title nvarchar(200) NOT NULL,
 body nvarchar(1000) NOT NULL DEFAULT N'',
 link nvarchar(400) NOT NULL DEFAULT N'',
 read_at datetime2 NULL,
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
EXEC(N'CREATE INDEX IX_ai_notices_user ON dbo.ai_notices(user_id,read_at,created_at)');

-- 6. Tài liệu Word do trợ lý AI tổng hợp từ hội thoại phỏng vấn.
CREATE TABLE dbo.ai_documents (
 id uniqueidentifier NOT NULL PRIMARY KEY,
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 request_id uniqueidentifier NULL REFERENCES dbo.evaluation_requests(id),
 conversation_id uniqueidentifier NULL REFERENCES dbo.ai_hub_conversations(id),
 title nvarchar(200) NOT NULL,
 file_name nvarchar(200) NOT NULL,
 content_json nvarchar(max) NOT NULL CHECK(ISJSON(content_json)=1),
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
EXEC(N'CREATE INDEX IX_ai_documents_user ON dbo.ai_documents(user_id,created_at)');
