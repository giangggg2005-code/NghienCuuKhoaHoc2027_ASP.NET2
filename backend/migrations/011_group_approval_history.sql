ALTER TABLE dbo.project_groups ADD approved_at datetime2 NULL;
EXEC(N'UPDATE dbo.project_groups SET approved_at=COALESCE(elected_at,created_at) WHERE status=''Active'' OR (status=''Archived'' AND elected_at IS NOT NULL)');
