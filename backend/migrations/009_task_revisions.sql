CREATE TABLE dbo.task_revisions (
 id bigint IDENTITY NOT NULL PRIMARY KEY,task_id uniqueidentifier NOT NULL REFERENCES dbo.tasks(id),
 actor_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),before_json nvarchar(max) NOT NULL CHECK(ISJSON(before_json)=1),
 after_json nvarchar(max) NOT NULL CHECK(ISJSON(after_json)=1),reason nvarchar(2000) NOT NULL DEFAULT N'',
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX IX_task_revisions ON dbo.task_revisions(task_id,id);
UPDATE dbo.group_invitations SET expires_at=DATEADD(day,3,created_at)
WHERE status='Pending' AND expires_at>DATEADD(day,3,created_at);
