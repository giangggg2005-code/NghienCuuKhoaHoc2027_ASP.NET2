CREATE TABLE dbo.video_participants (
 request_id uniqueidentifier NOT NULL REFERENCES dbo.video_sessions(request_id),
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 consented_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 PRIMARY KEY(request_id,user_id)
);
