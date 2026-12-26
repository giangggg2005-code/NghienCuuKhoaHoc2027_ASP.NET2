-- 025: Trợ lý AI cục bộ (Ollama/Whisper chạy trên máy chủ). Kết quả AI chỉ là gợi ý, lưu tách khỏi
-- dữ liệu nghiệp vụ gốc; người dùng xác nhận trước khi dùng. Không lưu nội dung gửi ra dịch vụ ngoài.

-- Mỗi lần chạy một chức năng AI (BT-AI-01..11). result_json là gợi ý; review_state ghi người dùng đã
-- chấp nhận hay bỏ qua, không bao giờ ghi đè dữ liệu gốc.
CREATE TABLE dbo.ai_runs (
  id uniqueidentifier NOT NULL PRIMARY KEY,
  feature varchar(40) NOT NULL,
  group_id uniqueidentifier NULL REFERENCES dbo.project_groups(id),
  course_id uniqueidentifier NULL REFERENCES dbo.courses(id),
  target_type varchar(40) NULL,
  target_id uniqueidentifier NULL,
  requested_by uniqueidentifier NOT NULL REFERENCES dbo.users(id),
  role varchar(20) NOT NULL CHECK(role IN ('student','lecturer','expert','admin','system')),
  engine varchar(20) NOT NULL DEFAULT 'ollama' CHECK(engine IN ('ollama','rules','whisper')),
  model nvarchar(120) NOT NULL DEFAULT N'',
  status varchar(20) NOT NULL DEFAULT 'Running' CHECK(status IN ('Running','Completed','Failed')),
  input_digest char(64) NOT NULL DEFAULT '',
  result_json nvarchar(max) NULL CHECK(result_json IS NULL OR ISJSON(result_json)=1),
  error_code varchar(60) NULL,
  review_state varchar(20) NOT NULL DEFAULT 'Pending' CHECK(review_state IN ('Pending','Accepted','Dismissed')),
  reviewed_by uniqueidentifier NULL REFERENCES dbo.users(id),
  reviewed_at datetime2 NULL,
  created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  completed_at datetime2 NULL
);
CREATE INDEX IX_ai_runs_target ON dbo.ai_runs(feature, target_id, created_at DESC);
CREATE INDEX IX_ai_runs_group ON dbo.ai_runs(group_id, feature, created_at DESC);

-- Cảnh báo AI hiển thị ở bong bóng trợ lý (BT-AI-03). Một khóa chống trùng cho mỗi người nhận.
CREATE TABLE dbo.ai_alerts (
  id uniqueidentifier NOT NULL PRIMARY KEY,
  user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
  group_id uniqueidentifier NULL REFERENCES dbo.project_groups(id),
  feature varchar(40) NOT NULL,
  severity varchar(20) NOT NULL CHECK(severity IN ('info','warning','critical')),
  title nvarchar(200) NOT NULL,
  body nvarchar(1000) NOT NULL DEFAULT N'',
  path nvarchar(2000) NOT NULL DEFAULT N'',
  run_id uniqueidentifier NULL REFERENCES dbo.ai_runs(id),
  dedupe_key nvarchar(200) NOT NULL,
  created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  read_at datetime2 NULL,
  dismissed_at datetime2 NULL,
  CONSTRAINT UQ_ai_alerts_dedupe UNIQUE(user_id, dedupe_key)
);
CREATE INDEX IX_ai_alerts_user ON dbo.ai_alerts(user_id, dismissed_at, created_at DESC);

-- Hội thoại của trợ lý theo ngữ cảnh: chỉ chủ tài khoản đọc được.
CREATE TABLE dbo.ai_conversations (
  id uniqueidentifier NOT NULL PRIMARY KEY,
  user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
  role varchar(20) NOT NULL,
  title nvarchar(200) NOT NULL DEFAULT N'',
  created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX IX_ai_conversations_user ON dbo.ai_conversations(user_id, updated_at DESC);

CREATE TABLE dbo.ai_messages (
  id uniqueidentifier NOT NULL PRIMARY KEY,
  conversation_id uniqueidentifier NOT NULL REFERENCES dbo.ai_conversations(id),
  sender varchar(20) NOT NULL CHECK(sender IN ('user','assistant')),
  content nvarchar(max) NOT NULL,
  context_path nvarchar(500) NOT NULL DEFAULT N'',
  payload_json nvarchar(max) NULL CHECK(payload_json IS NULL OR ISJSON(payload_json)=1),
  created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX IX_ai_messages_conversation ON dbo.ai_messages(conversation_id, created_at);

-- Kho tài liệu học phần do giảng viên/quản trị chọn: hướng dẫn, biểu mẫu, bài mẫu khóa trước (đã được
-- phép dùng làm mẫu). Trợ lý chỉ tra cứu mục published; không tự lấy báo cáo của nhóm khác làm mẫu.
CREATE TABLE dbo.ai_knowledge_items (
  id uniqueidentifier NOT NULL PRIMARY KEY,
  course_id uniqueidentifier NULL REFERENCES dbo.courses(id),
  subject_id uniqueidentifier NULL REFERENCES dbo.academic_subjects(id),
  kind varchar(20) NOT NULL CHECK(kind IN ('Guide','Template','Sample','Rubric','Reference')),
  level varchar(3) NULL CHECK(level IS NULL OR level IN ('PD1','PD2','PD3')),
  title nvarchar(200) NOT NULL,
  description nvarchar(4000) NOT NULL DEFAULT N'',
  body nvarchar(max) NOT NULL DEFAULT N'',
  tags nvarchar(500) NOT NULL DEFAULT N'',
  attachment_id uniqueidentifier NULL REFERENCES dbo.attachments(id),
  url nvarchar(2000) NOT NULL DEFAULT N'',
  published bit NOT NULL DEFAULT 1,
  created_by uniqueidentifier NOT NULL REFERENCES dbo.users(id),
  version int NOT NULL DEFAULT 1,
  created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  deleted_at datetime2 NULL,
  CHECK(course_id IS NOT NULL OR subject_id IS NOT NULL)
);
CREATE INDEX IX_ai_knowledge_scope ON dbo.ai_knowledge_items(course_id, subject_id, deleted_at);

-- Cấp độ Project Design (PD1–PD3) và công tắc AI theo lớp, do giảng viên phụ trách đặt.
CREATE TABLE dbo.ai_course_settings (
  course_id uniqueidentifier NOT NULL PRIMARY KEY REFERENCES dbo.courses(id),
  level varchar(3) NULL CHECK(level IS NULL OR level IN ('PD1','PD2','PD3')),
  ai_enabled bit NOT NULL DEFAULT 1,
  updated_by uniqueidentifier NOT NULL REFERENCES dbo.users(id),
  updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
