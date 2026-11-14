ALTER TABLE dbo.tasks ADD command_hash nvarchar(64) NULL;
ALTER TABLE dbo.group_decisions ADD command_hash nvarchar(64) NULL;
ALTER TABLE dbo.task_assignees ADD submitted_at datetime2 NULL,result_note nvarchar(2000) NOT NULL DEFAULT N'';
