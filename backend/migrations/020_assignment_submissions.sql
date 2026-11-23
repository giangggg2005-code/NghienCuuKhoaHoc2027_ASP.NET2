CREATE TABLE dbo.task_submissions (
 id uniqueidentifier NOT NULL PRIMARY KEY,task_id uniqueidentifier NOT NULL REFERENCES dbo.tasks(id),
 assignee_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),revision int NOT NULL,
 content nvarchar(2000) NOT NULL,submitted_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),late bit NOT NULL,
 review_status varchar(24) NOT NULL DEFAULT 'Pending' CHECK(review_status IN ('Pending','Approved','RevisionRequested')),
 review_note nvarchar(2000) NOT NULL DEFAULT N'',reviewed_by uniqueidentifier NULL REFERENCES dbo.users(id),reviewed_at datetime2 NULL,
 UNIQUE(task_id,assignee_id,revision)
);
CREATE TABLE dbo.task_submission_files (
 submission_id uniqueidentifier NOT NULL REFERENCES dbo.task_submissions(id),attachment_id uniqueidentifier NOT NULL REFERENCES dbo.attachments(id),PRIMARY KEY(submission_id,attachment_id)
);
CREATE TABLE dbo.milestone_materials (
 milestone_id uniqueidentifier NOT NULL REFERENCES dbo.group_milestones(id),attachment_id uniqueidentifier NOT NULL REFERENCES dbo.attachments(id),PRIMARY KEY(milestone_id,attachment_id)
);
CREATE TABLE dbo.submission_drafts (
 kind varchar(10) NOT NULL CHECK(kind IN ('task','report')),resource_id uniqueidentifier NOT NULL,owner_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 content nvarchar(max) NOT NULL DEFAULT N'',drive_url nvarchar(2000) NOT NULL DEFAULT N'',file_ids_json nvarchar(max) NOT NULL DEFAULT N'[]' CHECK(ISJSON(file_ids_json)=1),
 version int NOT NULL DEFAULT 1,updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),PRIMARY KEY(kind,resource_id,owner_id)
);
