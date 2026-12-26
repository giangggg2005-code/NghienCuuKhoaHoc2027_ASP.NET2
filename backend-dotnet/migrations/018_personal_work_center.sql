CREATE TABLE dbo.task_checklist_items (
 id uniqueidentifier NOT NULL PRIMARY KEY,task_id uniqueidentifier NOT NULL REFERENCES dbo.tasks(id),
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),label nvarchar(300) NOT NULL,
 checked bit NOT NULL DEFAULT 0,version int NOT NULL DEFAULT 1,created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX IX_checklist_owner ON dbo.task_checklist_items(task_id,user_id,created_at,id);
CREATE TABLE dbo.task_checklist_commands (
 task_id uniqueidentifier NOT NULL REFERENCES dbo.tasks(id),user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 client_id uniqueidentifier NOT NULL,digest varchar(64) NOT NULL,item_ids_json nvarchar(max) NOT NULL,
 PRIMARY KEY(task_id,user_id,client_id)
);
CREATE TABLE dbo.task_personal_pins (
 task_id uniqueidentifier NOT NULL REFERENCES dbo.tasks(id),user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 PRIMARY KEY(task_id,user_id),created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
