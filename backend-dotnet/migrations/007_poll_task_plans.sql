ALTER TABLE dbo.poll_options ADD task_plan_json nvarchar(max) NULL;
EXEC(N'ALTER TABLE dbo.poll_options ADD CONSTRAINT CK_poll_task_plan CHECK(task_plan_json IS NULL OR ISJSON(task_plan_json)=1)');
