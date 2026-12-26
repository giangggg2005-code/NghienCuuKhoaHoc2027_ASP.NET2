EXEC(N'ALTER TABLE dbo.project_groups ADD
 group_kind varchar(20) NOT NULL CONSTRAINT DF_group_kind DEFAULT ''Project'',
 min_members int NULL CONSTRAINT DF_group_min DEFAULT 3,
 max_members int NULL CONSTRAINT DF_group_max DEFAULT 5,
 activities_json nvarchar(1000) NOT NULL CONSTRAINT DF_group_activities DEFAULT N''{"chat":true,"polls":true,"leaderElection":true,"topics":true,"tasks":true,"reports":true,"surveys":true,"expert":true}'',
 approval_state varchar(24) NOT NULL CONSTRAINT DF_group_approval DEFAULT ''Forming'',
 review_note nvarchar(2000) NOT NULL CONSTRAINT DF_group_review_note DEFAULT N'''',
 leader_state varchar(16) NOT NULL CONSTRAINT DF_group_leader_state DEFAULT ''Temporary'';
');

EXEC(N'ALTER TABLE dbo.project_groups ADD CONSTRAINT CK_group_kind CHECK(group_kind IN (''Project'',''Class'',''Council'',''Collaboration'')),
 CONSTRAINT CK_group_capacity CHECK((min_members IS NULL OR min_members>=1) AND (max_members IS NULL OR max_members>=1) AND (min_members IS NULL OR max_members IS NULL OR min_members<=max_members)),
 CONSTRAINT CK_group_activities CHECK(ISJSON(activities_json)=1),
 CONSTRAINT CK_group_approval CHECK(approval_state IN (''Forming'',''Submitted'',''Approved'',''ChangesRequested'')),
 CONSTRAINT CK_group_leader_state CHECK(leader_state IN (''Temporary'',''Official'',''Electing''));
UPDATE dbo.project_groups SET approval_state=CASE WHEN status IN (''Active'',''Archived'') THEN ''Approved'' ELSE ''Forming'' END,leader_state=CASE WHEN status IN (''Active'',''Archived'') OR elected_at IS NOT NULL THEN ''Official'' ELSE ''Temporary'' END;
ALTER TABLE dbo.project_groups ADD CONSTRAINT UQ_group_kind_identity UNIQUE(id,group_kind);
');

EXEC(N'ALTER TABLE dbo.group_members ADD group_kind varchar(20) NOT NULL CONSTRAINT DF_member_group_kind DEFAULT ''Project'',project_seat bit NOT NULL CONSTRAINT DF_member_project_seat DEFAULT 1;
');

EXEC(N'ALTER TABLE dbo.group_members ADD CONSTRAINT FK_member_group_kind FOREIGN KEY(group_id,group_kind) REFERENCES dbo.project_groups(id,group_kind);
DROP INDEX UQ_membership_course ON dbo.group_members;
CREATE UNIQUE INDEX UQ_membership_course ON dbo.group_members(course_id,user_id) WHERE active=1 AND group_kind=''Project'' AND project_seat=1;
CREATE TABLE dbo.group_join_requests (
 id uniqueidentifier NOT NULL PRIMARY KEY,
 group_id uniqueidentifier NOT NULL REFERENCES dbo.project_groups(id),
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 status varchar(20) NOT NULL DEFAULT ''Pending'' CHECK(status IN (''Pending'',''Accepted'',''Rejected'',''Cancelled'')),
 note nvarchar(1000) NOT NULL DEFAULT N'''',
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 reviewed_by uniqueidentifier NULL REFERENCES dbo.users(id),reviewed_at datetime2 NULL
);
CREATE UNIQUE INDEX UQ_group_join_pending ON dbo.group_join_requests(group_id,user_id) WHERE status=''Pending'';
');
