CREATE TABLE dbo.users (
 id uniqueidentifier NOT NULL PRIMARY KEY,
 email nvarchar(320) NOT NULL,
 normalized_email nvarchar(320) NOT NULL,
 display_name nvarchar(120) NOT NULL,
 password_hash nvarchar(300) NOT NULL,
 active bit NOT NULL CONSTRAINT DF_users_active DEFAULT 1,
 created_at datetime2 NOT NULL CONSTRAINT DF_users_created DEFAULT SYSUTCDATETIME(),
 updated_at datetime2 NOT NULL CONSTRAINT DF_users_updated DEFAULT SYSUTCDATETIME(),
 CONSTRAINT UQ_users_email UNIQUE(normalized_email)
);
CREATE TABLE dbo.user_roles (
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 role varchar(20) NOT NULL,
 PRIMARY KEY(user_id,role),
 CONSTRAINT CK_user_roles CHECK(role IN ('student','lecturer','expert','admin'))
);
CREATE TABLE dbo.sessions (
 id_hash nvarchar(64) NOT NULL PRIMARY KEY,
 session_json nvarchar(max) NOT NULL,
 expires_at datetime2 NOT NULL,
 CONSTRAINT CK_sessions_json CHECK(ISJSON(session_json)=1)
);
CREATE INDEX IX_sessions_expiry ON dbo.sessions(expires_at);
CREATE TABLE dbo.audit_logs (
 id bigint IDENTITY NOT NULL PRIMARY KEY,
 actor_id uniqueidentifier NULL REFERENCES dbo.users(id),
 action varchar(80) NOT NULL,
 resource_type varchar(60) NOT NULL,
 resource_id nvarchar(80) NULL,
 detail_json nvarchar(max) NOT NULL DEFAULT N'{}',
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 CONSTRAINT CK_audit_json CHECK(ISJSON(detail_json)=1)
);
CREATE INDEX IX_audit_resource ON dbo.audit_logs(resource_type,resource_id,created_at);
CREATE TABLE dbo.notifications (
 id uniqueidentifier NOT NULL PRIMARY KEY,
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 kind varchar(50) NOT NULL,
 title nvarchar(200) NOT NULL,
 resource_path nvarchar(300) NOT NULL,
 read_at datetime2 NULL,
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX IX_notifications_user ON dbo.notifications(user_id,created_at DESC);
