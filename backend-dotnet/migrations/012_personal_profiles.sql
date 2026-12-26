CREATE TABLE dbo.user_profiles (
 user_id uniqueidentifier NOT NULL PRIMARY KEY REFERENCES dbo.users(id),
 phone nvarchar(32) NOT NULL DEFAULT N'',
 birth_date date NULL,
 gender varchar(16) NOT NULL DEFAULT 'Unspecified' CHECK(gender IN ('Unspecified','Male','Female','Other')),
 institution_code nvarchar(40) NOT NULL DEFAULT N'',
 faculty nvarchar(150) NOT NULL DEFAULT N'',
 major nvarchar(150) NOT NULL DEFAULT N'',
 cohort nvarchar(40) NOT NULL DEFAULT N'',
 class_name nvarchar(80) NOT NULL DEFAULT N'',
 organization nvarchar(200) NOT NULL DEFAULT N'',
 job_title nvarchar(150) NOT NULL DEFAULT N'',
 contact_address nvarchar(300) NOT NULL DEFAULT N'',
 biography nvarchar(2000) NOT NULL DEFAULT N'',
 avatar_id uniqueidentifier NULL REFERENCES dbo.attachments(id),
 version int NOT NULL DEFAULT 1,
 updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
