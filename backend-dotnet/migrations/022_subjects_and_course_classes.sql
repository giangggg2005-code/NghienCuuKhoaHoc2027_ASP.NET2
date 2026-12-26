-- Existing dbo.courses IDs remain the identity of course classes.
EXEC(N'CREATE TABLE dbo.academic_subjects (
 id uniqueidentifier NOT NULL PRIMARY KEY,
 code nvarchar(60) NOT NULL UNIQUE,
 name nvarchar(200) NOT NULL,
 description nvarchar(4000) NOT NULL DEFAULT N'''',
 credits decimal(4,1) NULL CHECK(credits IS NULL OR (credits>0 AND credits<=30)),
 active bit NOT NULL DEFAULT 1,
 version int NOT NULL DEFAULT 1,
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 deleted_at datetime2 NULL
);
ALTER TABLE dbo.courses ADD subject_id uniqueidentifier NULL;
');

EXEC(N'SELECT id,CASE
 WHEN code LIKE N''PD1-%'' OR code LIKE N''PD-MAU-DUYET%'' OR name LIKE N''%Project Design 1%'' THEN N''Project Design 1''
 WHEN code LIKE N''PD2-%'' OR code LIKE N''PD-MAU-HIENTAI%'' OR name LIKE N''%Project Design 2%'' THEN N''Project Design 2''
 WHEN code LIKE N''PD3-%'' OR code LIKE N''PD-MAU-LICHSU%'' OR code LIKE N''PD-MAU-SAPTOI%'' OR name LIKE N''%Project Design 3%'' THEN N''Project Design 3''
 ELSE LTRIM(RTRIM(name)) END AS subject_name INTO #ClassSubjects FROM dbo.courses;
INSERT dbo.academic_subjects(id,code,name)
 SELECT NEWID(),CASE subject_name WHEN N''Project Design 1'' THEN N''PD1'' WHEN N''Project Design 2'' THEN N''PD2'' WHEN N''Project Design 3'' THEN N''PD3'' ELSE N''HP-''+MIN(CONVERT(nvarchar(36),id)) END,subject_name FROM #ClassSubjects GROUP BY subject_name;
UPDATE c SET subject_id=s.id FROM dbo.courses c JOIN #ClassSubjects m ON m.id=c.id JOIN dbo.academic_subjects s ON s.name=m.subject_name;
UPDATE c SET semester_id=(SELECT TOP(1) s.id FROM dbo.semesters s WHERE s.starts_at<=COALESCE(c.starts_at,c.created_at) AND s.ends_at>=COALESCE(c.ends_at,c.starts_at,c.created_at) ORDER BY s.starts_at DESC,s.id) FROM dbo.courses c WHERE c.semester_id IS NULL;
IF EXISTS(SELECT 1 FROM dbo.courses WHERE semester_id IS NULL)
BEGIN
 DECLARE @start datetime2=(SELECT MIN(COALESCE(starts_at,created_at)) FROM dbo.courses WHERE semester_id IS NULL),@end datetime2=(SELECT MAX(COALESCE(ends_at,starts_at,created_at)) FROM dbo.courses WHERE semester_id IS NULL),@semester uniqueidentifier=NEWID();
 INSERT dbo.semesters(id,name,school_year,starts_at,ends_at) VALUES(@semester,N''Học kỳ bổ sung ''+CONVERT(nvarchar(4),YEAR(@start)),CONVERT(nvarchar(4),YEAR(@start))+N''–''+CONVERT(nvarchar(4),YEAR(@end)+1),DATEFROMPARTS(YEAR(@start),1,1),DATEFROMPARTS(YEAR(@end)+1,1,1));
 UPDATE dbo.courses SET semester_id=@semester WHERE semester_id IS NULL;
END;
DROP TABLE #ClassSubjects;
');

EXEC(N'ALTER TABLE dbo.courses ALTER COLUMN subject_id uniqueidentifier NOT NULL;
ALTER TABLE dbo.courses ADD CONSTRAINT FK_class_subject FOREIGN KEY(subject_id) REFERENCES dbo.academic_subjects(id);
ALTER TABLE dbo.courses ALTER COLUMN semester_id uniqueidentifier NOT NULL;
CREATE INDEX IX_class_subject_semester ON dbo.courses(subject_id,semester_id) INCLUDE(code,name,active,deleted_at);
');

