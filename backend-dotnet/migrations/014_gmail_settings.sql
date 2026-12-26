CREATE TABLE dbo.mail_settings (
 id int NOT NULL PRIMARY KEY CHECK(id=1),mode varchar(10) NOT NULL CHECK(mode IN('smtp','capture')),
 enabled bit NOT NULL,smtp_user nvarchar(320) NOT NULL,sender_name nvarchar(100) NOT NULL,
 password_encrypted nvarchar(max) NULL,public_origin nvarchar(500) NOT NULL,
 sample_recipients_json nvarchar(max) NOT NULL CHECK(ISJSON(sample_recipients_json)=1),
 version int NOT NULL,last_checked_at datetime2 NULL,last_verified bit NULL,last_error varchar(60) NULL,
 updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),updated_by uniqueidentifier NULL REFERENCES dbo.users(id)
);
CREATE TABLE dbo.mail_test_logs (
 id uniqueidentifier NOT NULL PRIMARY KEY,actor_id uniqueidentifier NULL REFERENCES dbo.users(id),
 recipient nvarchar(320) NOT NULL,mode varchar(10) NOT NULL,status varchar(20) NOT NULL,
 message_id nvarchar(255) NULL,error_code varchar(60) NULL,response_code int NULL,
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
ALTER TABLE dbo.email_outbox ADD delivery_mode varchar(10) NULL,recipient_email nvarchar(320) NULL,
 message_id nvarchar(255) NULL,last_attempt_at datetime2 NULL,response_code int NULL;
