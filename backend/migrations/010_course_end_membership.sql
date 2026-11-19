ALTER TABLE dbo.group_members ADD course_end_member bit NOT NULL DEFAULT 0;
EXEC(N'UPDATE m SET course_end_member=1 FROM dbo.group_members m JOIN dbo.project_groups g ON g.id=m.group_id WHERE g.status=''Archived'' AND m.active=1');
