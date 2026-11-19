CREATE TABLE dbo.deadline_alerts (
 resource_id uniqueidentifier NOT NULL,user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),kind varchar(20) NOT NULL,
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),PRIMARY KEY(resource_id,user_id,kind)
);
