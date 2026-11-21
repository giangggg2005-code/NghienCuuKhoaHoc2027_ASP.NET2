ALTER TABLE dbo.users ADD is_sample bit NOT NULL CONSTRAINT DF_users_sample DEFAULT 0,
 must_change_password bit NOT NULL CONSTRAINT DF_users_password_change DEFAULT 0,
 credential_version int NOT NULL CONSTRAINT DF_users_credential_version DEFAULT 0;
EXEC(N'UPDATE dbo.users SET is_sample=1 WHERE normalized_email LIKE ''%@pd-demo%.invalid''');
CREATE TABLE dbo.password_resets (
 id uniqueidentifier NOT NULL PRIMARY KEY,user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 token_hash varchar(64) NOT NULL UNIQUE,expires_at datetime2 NOT NULL,used_at datetime2 NULL,
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX IX_password_resets_user ON dbo.password_resets(user_id,created_at);
ALTER TABLE dbo.email_outbox ADD kind varchar(30) NOT NULL CONSTRAINT DF_email_outbox_kind DEFAULT 'Notification',
 reset_id uniqueidentifier NULL REFERENCES dbo.password_resets(id),payload_encrypted nvarchar(max) NULL;
CREATE TABLE dbo.privacy_acceptances (
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),policy_version varchar(40) NOT NULL,
 accepted_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),PRIMARY KEY(user_id,policy_version)
);
