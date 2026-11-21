-- Chat belongs to the existing academic group; no public join links or independent rooms.
ALTER TABLE dbo.chat_messages ADD reply_to_id bigint NULL REFERENCES dbo.chat_messages(id),
 edited_at datetime2 NULL,recalled_at datetime2 NULL,version int NOT NULL DEFAULT 1,
 command_hash varchar(64) NULL;
CREATE TABLE dbo.chat_reactions (
 message_id bigint NOT NULL REFERENCES dbo.chat_messages(id),user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 reaction varchar(20) NOT NULL CHECK(reaction IN ('like','heart','laugh','surprise','thanks')),
 PRIMARY KEY(message_id,user_id,reaction)
);
CREATE TABLE dbo.chat_mentions (
 message_id bigint NOT NULL REFERENCES dbo.chat_messages(id),user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 PRIMARY KEY(message_id,user_id)
);
CREATE TABLE dbo.chat_pins (
 message_id bigint NOT NULL PRIMARY KEY REFERENCES dbo.chat_messages(id),group_id uniqueidentifier NOT NULL REFERENCES dbo.project_groups(id),
 pinned_by uniqueidentifier NOT NULL REFERENCES dbo.users(id),created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX IX_chat_pins_group ON dbo.chat_pins(group_id,created_at DESC);
CREATE TABLE dbo.chat_settings (
 group_id uniqueidentifier NOT NULL PRIMARY KEY REFERENCES dbo.project_groups(id),
 members_can_send bit NOT NULL DEFAULT 1,members_can_pin bit NOT NULL DEFAULT 1,members_can_note bit NOT NULL DEFAULT 1,
 version int NOT NULL DEFAULT 1
);
CREATE TABLE dbo.chat_preferences (
 group_id uniqueidentifier NOT NULL REFERENCES dbo.project_groups(id),user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 muted bit NOT NULL DEFAULT 0,pinned bit NOT NULL DEFAULT 0,PRIMARY KEY(group_id,user_id)
);
CREATE TABLE dbo.chat_notes (
 id uniqueidentifier NOT NULL PRIMARY KEY,group_id uniqueidentifier NOT NULL REFERENCES dbo.project_groups(id),
 author_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),client_id uniqueidentifier NOT NULL,
 title nvarchar(200) NOT NULL,body nvarchar(4000) NOT NULL DEFAULT N'',remind_at datetime2 NULL,
 notified_at datetime2 NULL,cancelled_at datetime2 NULL,version int NOT NULL DEFAULT 1,
 command_hash varchar(64) NOT NULL,created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),UNIQUE(group_id,author_id,client_id)
);
CREATE INDEX IX_chat_notes_due ON dbo.chat_notes(remind_at) INCLUDE(notified_at,cancelled_at);
DECLARE @check sysname;
SELECT @check=name FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.polls') AND definition LIKE '%kind%';
IF @check IS NOT NULL BEGIN DECLARE @ddl nvarchar(4000)=N'ALTER TABLE dbo.polls DROP CONSTRAINT '+QUOTENAME(@check); EXEC(@ddl); END;
ALTER TABLE dbo.polls ADD CONSTRAINT CK_polls_kind CHECK(kind IN ('Work','Leader','Topic','General'));
