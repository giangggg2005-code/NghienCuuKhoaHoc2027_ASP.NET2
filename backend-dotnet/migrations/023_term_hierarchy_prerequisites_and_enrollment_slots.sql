ALTER TABLE dbo.semesters ADD
 parent_id uniqueidentifier NULL,
 term_kind varchar(20) NOT NULL CONSTRAINT DF_semester_term_kind DEFAULT 'Legacy',
 term_code nvarchar(20) NULL;

EXEC(N'ALTER TABLE dbo.semesters ADD CONSTRAINT FK_semester_parent
 FOREIGN KEY(parent_id) REFERENCES dbo.semesters(id);
ALTER TABLE dbo.semesters ADD CONSTRAINT CK_semester_term_kind
 CHECK(term_kind IN (''Legacy'',''Semester'',''Subterm'',''Summer''));
ALTER TABLE dbo.semesters ADD CONSTRAINT CK_semester_not_own_parent
 CHECK(parent_id IS NULL OR parent_id<>id);
CREATE UNIQUE INDEX UX_semester_school_year_term_code
 ON dbo.semesters(school_year,term_code) WHERE term_code IS NOT NULL;');

CREATE TABLE dbo.subject_prerequisites (
 subject_id uniqueidentifier NOT NULL REFERENCES dbo.academic_subjects(id),
 prerequisite_subject_id uniqueidentifier NOT NULL REFERENCES dbo.academic_subjects(id),
 minimum_score decimal(4,2) NOT NULL CONSTRAINT DF_subject_prerequisite_score DEFAULT 5.00,
 created_by uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 CONSTRAINT PK_subject_prerequisites PRIMARY KEY(subject_id,prerequisite_subject_id),
 CONSTRAINT CK_subject_prerequisite_not_self CHECK(subject_id<>prerequisite_subject_id),
 CONSTRAINT CK_subject_prerequisite_score CHECK(minimum_score>=0 AND minimum_score<=10)
);

CREATE TABLE dbo.student_enrollment_slots (
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 subject_id uniqueidentifier NOT NULL REFERENCES dbo.academic_subjects(id),
 semester_id uniqueidentifier NOT NULL REFERENCES dbo.semesters(id),
 course_id uniqueidentifier NOT NULL REFERENCES dbo.courses(id),
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 CONSTRAINT PK_student_enrollment_slots PRIMARY KEY(user_id,subject_id,semester_id),
 CONSTRAINT UQ_student_enrollment_slot_course UNIQUE(course_id,user_id)
);

CREATE TABLE dbo.enrollment_rule_conflicts (
 id uniqueidentifier NOT NULL PRIMARY KEY DEFAULT NEWID(),
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 subject_id uniqueidentifier NOT NULL REFERENCES dbo.academic_subjects(id),
 semester_id uniqueidentifier NOT NULL REFERENCES dbo.semesters(id),
 course_ids_json nvarchar(max) NOT NULL,
 detected_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 resolved_at datetime2 NULL,
 resolved_by uniqueidentifier NULL REFERENCES dbo.users(id),
 note nvarchar(2000) NOT NULL DEFAULT N'',
 CONSTRAINT CK_enrollment_conflict_courses_json CHECK(ISJSON(course_ids_json)=1),
 CONSTRAINT UQ_enrollment_rule_conflict UNIQUE(user_id,subject_id,semester_id)
);

INSERT dbo.enrollment_rule_conflicts(user_id,subject_id,semester_id,course_ids_json)
 SELECT e.user_id,c.subject_id,c.semester_id,
  N'["'+STRING_AGG(CONVERT(nvarchar(max),e.course_id),N'","')+N'"]'
 FROM dbo.enrollments e JOIN dbo.courses c ON c.id=e.course_id
 WHERE e.role='student' AND e.active=1
 GROUP BY e.user_id,c.subject_id,c.semester_id HAVING COUNT(*)>1;

INSERT dbo.student_enrollment_slots(user_id,subject_id,semester_id,course_id)
 SELECT user_id,subject_id,semester_id,course_id FROM (
  SELECT e.user_id,c.subject_id,c.semester_id,e.course_id,
   ROW_NUMBER() OVER(PARTITION BY e.user_id,c.subject_id,c.semester_id ORDER BY c.starts_at,c.id) AS choice
  FROM dbo.enrollments e JOIN dbo.courses c ON c.id=e.course_id
  WHERE e.role='student' AND e.active=1
 ) x WHERE choice=1;

EXEC(N'CREATE TRIGGER dbo.TR_enrollment_student_slots ON dbo.enrollments
AFTER INSERT,UPDATE,DELETE AS
BEGIN
 SET NOCOUNT ON;
 DELETE s FROM dbo.student_enrollment_slots s
 JOIN deleted d ON d.user_id=s.user_id AND d.course_id=s.course_id
 WHERE d.role=''student'' AND d.active=1
 AND NOT EXISTS(SELECT 1 FROM inserted i WHERE i.course_id=d.course_id AND i.user_id=d.user_id AND i.role=''student'' AND i.active=1);

 INSERT dbo.student_enrollment_slots(user_id,subject_id,semester_id,course_id)
 SELECT i.user_id,c.subject_id,c.semester_id,i.course_id
 FROM inserted i JOIN dbo.courses c ON c.id=i.course_id
 WHERE i.role=''student'' AND i.active=1
 AND NOT EXISTS(SELECT 1 FROM dbo.student_enrollment_slots s WHERE s.user_id=i.user_id AND s.course_id=i.course_id);

 ;WITH affected AS (
  SELECT DISTINCT d.user_id,c.subject_id,c.semester_id
  FROM deleted d JOIN dbo.courses c ON c.id=d.course_id WHERE d.role=''student''
 ),candidate AS (
  SELECT e.user_id,c.subject_id,c.semester_id,e.course_id,
   ROW_NUMBER() OVER(PARTITION BY e.user_id,c.subject_id,c.semester_id ORDER BY c.starts_at,c.id) AS choice
  FROM dbo.enrollments e JOIN dbo.courses c ON c.id=e.course_id
  JOIN affected a ON a.user_id=e.user_id AND a.subject_id=c.subject_id AND a.semester_id=c.semester_id
  WHERE e.role=''student'' AND e.active=1
 )
 INSERT dbo.student_enrollment_slots(user_id,subject_id,semester_id,course_id)
 SELECT c.user_id,c.subject_id,c.semester_id,c.course_id FROM candidate c
 WHERE c.choice=1 AND NOT EXISTS(SELECT 1 FROM dbo.student_enrollment_slots s WHERE s.user_id=c.user_id AND s.subject_id=c.subject_id AND s.semester_id=c.semester_id);
END');
