ALTER TABLE dbo.polls ADD client_id uniqueidentifier NULL,command_hash varchar(64) NULL;
EXEC(N'CREATE UNIQUE INDEX UQ_poll_client_command ON dbo.polls(group_id,created_by,client_id) WHERE client_id IS NOT NULL');
