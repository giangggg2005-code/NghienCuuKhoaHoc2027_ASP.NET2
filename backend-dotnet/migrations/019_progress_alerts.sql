CREATE TABLE dbo.progress_alert_receipts (
 task_id uniqueidentifier NOT NULL REFERENCES dbo.tasks(id),
 assignee_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 recipient_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 alert_day date NOT NULL,
 level varchar(12) NOT NULL CHECK(level IN ('warning','high')),
 model_version varchar(40) NOT NULL,
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 PRIMARY KEY(task_id,assignee_id,recipient_id,alert_day,level)
);
CREATE INDEX IX_progress_alert_recipient ON dbo.progress_alert_receipts(recipient_id,created_at);
