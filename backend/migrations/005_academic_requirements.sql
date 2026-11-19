CREATE TABLE dbo.semesters (
 id uniqueidentifier NOT NULL PRIMARY KEY,name nvarchar(120) NOT NULL,school_year nvarchar(30) NOT NULL,
 starts_at datetime2 NOT NULL,ends_at datetime2 NOT NULL,version int NOT NULL DEFAULT 1,
 CONSTRAINT CK_semester_dates CHECK(ends_at>starts_at)
);
ALTER TABLE dbo.courses ADD semester_id uniqueidentifier NULL REFERENCES dbo.semesters(id),
 starts_at datetime2 NULL,ends_at datetime2 NULL,process_weight decimal(10,9) NOT NULL DEFAULT 0.5,
 final_weight decimal(10,9) NOT NULL DEFAULT 0.5,selection_opens_at datetime2 NULL,selection_closes_at datetime2 NULL,
 final_due_at datetime2 NULL,allow_late bit NOT NULL DEFAULT 0,peer_grades bit NOT NULL DEFAULT 0,
 deleted_at datetime2 NULL,version int NOT NULL DEFAULT 1;
EXEC(N'ALTER TABLE dbo.courses ADD CONSTRAINT CK_course_weights CHECK(process_weight>=0 AND final_weight>=0 AND process_weight+final_weight=1)');
CREATE TABLE dbo.enrollment_requests (
 id uniqueidentifier NOT NULL PRIMARY KEY,course_id uniqueidentifier NOT NULL REFERENCES dbo.courses(id),
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),role varchar(20) NOT NULL CHECK(role IN ('student','lecturer')),
 status varchar(20) NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Approved','Rejected')),
 note nvarchar(2000) NOT NULL DEFAULT N'',created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE UNIQUE INDEX UQ_enrollment_request ON dbo.enrollment_requests(course_id,user_id,role) WHERE status='Pending';
ALTER TABLE dbo.project_groups ADD elected_at datetime2 NULL;
ALTER TABLE dbo.polls ADD kind varchar(20) NOT NULL DEFAULT 'Work' CHECK(kind IN ('Work','Leader','Topic'));
ALTER TABLE dbo.poll_options ADD candidate_id uniqueidentifier NULL REFERENCES dbo.users(id),topic_id uniqueidentifier NULL;
CREATE TABLE dbo.topics (
 id uniqueidentifier NOT NULL PRIMARY KEY,course_id uniqueidentifier NOT NULL REFERENCES dbo.courses(id),
 name nvarchar(200) NOT NULL,goal nvarchar(4000) NOT NULL DEFAULT N'',skills nvarchar(2000) NOT NULL DEFAULT N'',
 problem nvarchar(4000) NOT NULL DEFAULT N'',solution nvarchar(4000) NOT NULL DEFAULT N'',technology nvarchar(2000) NOT NULL DEFAULT N'',
 max_groups int NOT NULL DEFAULT 1 CHECK(max_groups>0),available bit NOT NULL DEFAULT 1,
 proposed_by_group uniqueidentifier NULL REFERENCES dbo.project_groups(id),deleted_at datetime2 NULL,version int NOT NULL DEFAULT 1
);
ALTER TABLE dbo.poll_options ADD CONSTRAINT FK_poll_topic FOREIGN KEY(topic_id) REFERENCES dbo.topics(id);
CREATE TABLE dbo.topic_selections (
 group_id uniqueidentifier NOT NULL PRIMARY KEY REFERENCES dbo.project_groups(id),topic_id uniqueidentifier NOT NULL REFERENCES dbo.topics(id),
 poll_id uniqueidentifier NULL REFERENCES dbo.polls(id),status varchar(25) NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Approved','RevisionRequested','Rejected')),
 reason nvarchar(2000) NOT NULL DEFAULT N'',version int NOT NULL DEFAULT 1,updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE TABLE dbo.group_milestones (
 id uniqueidentifier NOT NULL PRIMARY KEY,group_id uniqueidentifier NOT NULL REFERENCES dbo.project_groups(id),
 title nvarchar(200) NOT NULL,description nvarchar(4000) NOT NULL DEFAULT N'',expected_output nvarchar(4000) NOT NULL DEFAULT N'',
 starts_at datetime2 NOT NULL,due_at datetime2 NOT NULL,kind varchar(20) NOT NULL CHECK(kind IN ('Progress','Final')),
 created_by uniqueidentifier NOT NULL REFERENCES dbo.users(id),version int NOT NULL DEFAULT 1,CHECK(due_at>starts_at)
);
ALTER TABLE dbo.tasks ADD milestone_id uniqueidentifier NULL REFERENCES dbo.group_milestones(id),
 workload decimal(18,4) NOT NULL DEFAULT 1 CHECK(workload>0),expected_output nvarchar(4000) NOT NULL DEFAULT N'';
CREATE TABLE dbo.report_versions (
 id uniqueidentifier NOT NULL PRIMARY KEY,group_id uniqueidentifier NOT NULL REFERENCES dbo.project_groups(id),
 milestone_id uniqueidentifier NOT NULL REFERENCES dbo.group_milestones(id),version int NOT NULL,content nvarchar(max) NOT NULL,
 drive_url nvarchar(2000) NOT NULL DEFAULT N'',submitted_by uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 submitted_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),late bit NOT NULL DEFAULT 0,
 UNIQUE(group_id,milestone_id,version)
);
CREATE TABLE dbo.report_attachments (
 report_id uniqueidentifier NOT NULL REFERENCES dbo.report_versions(id),attachment_id uniqueidentifier NOT NULL REFERENCES dbo.attachments(id),PRIMARY KEY(report_id,attachment_id)
);
CREATE TABLE dbo.report_reviews (
 id uniqueidentifier NOT NULL PRIMARY KEY,report_id uniqueidentifier NOT NULL REFERENCES dbo.report_versions(id),
 actor_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),decision varchar(25) NOT NULL CHECK(decision IN ('Approved','RevisionRequested')),
 note nvarchar(4000) NOT NULL,created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE TABLE dbo.school_rubrics (
 id uniqueidentifier NOT NULL PRIMARY KEY,name nvarchar(200) NOT NULL,criteria_json nvarchar(max) NOT NULL,
 created_by uniqueidentifier NOT NULL REFERENCES dbo.users(id),created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),active bit NOT NULL DEFAULT 1
);
CREATE TABLE dbo.group_grades (
 id uniqueidentifier NOT NULL PRIMARY KEY,group_id uniqueidentifier NOT NULL REFERENCES dbo.project_groups(id),version int NOT NULL,
 rubric_id uniqueidentifier NOT NULL REFERENCES dbo.school_rubrics(id),process_json nvarchar(max) NOT NULL,final_json nvarchar(max) NOT NULL,
 process_score decimal(18,9) NOT NULL,final_score decimal(18,9) NOT NULL,group_score decimal(18,9) NOT NULL,
 contribution_id uniqueidentifier NULL,created_by uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 published_at datetime2 NULL,created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),UNIQUE(group_id,version)
);
CREATE TABLE dbo.individual_grades (
 grade_id uniqueidentifier NOT NULL REFERENCES dbo.group_grades(id),user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 score decimal(18,9) NOT NULL CHECK(score>=0 AND score<=10),note nvarchar(2000) NOT NULL DEFAULT N'',PRIMARY KEY(grade_id,user_id)
);
CREATE TABLE dbo.contribution_versions (
 id uniqueidentifier NOT NULL PRIMARY KEY,group_id uniqueidentifier NOT NULL REFERENCES dbo.project_groups(id),
 milestone_id uniqueidentifier NULL REFERENCES dbo.group_milestones(id),version int NOT NULL,snapshot_json nvarchar(max) NOT NULL,
 note nvarchar(2000) NOT NULL DEFAULT N'',status varchar(25) NOT NULL DEFAULT 'Proposed' CHECK(status IN ('Proposed','Agreed','Submitted','NotAgreed')),
 submitted_at datetime2 NULL,created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),UNIQUE(group_id,version)
);
ALTER TABLE dbo.group_grades ADD CONSTRAINT FK_grade_contribution FOREIGN KEY(contribution_id) REFERENCES dbo.contribution_versions(id);
CREATE TABLE dbo.contribution_confirmations (
 contribution_id uniqueidentifier NOT NULL REFERENCES dbo.contribution_versions(id),user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 agreed bit NOT NULL,note nvarchar(2000) NOT NULL DEFAULT N'',updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),PRIMARY KEY(contribution_id,user_id)
);
CREATE TABLE dbo.appeals (
 id uniqueidentifier NOT NULL PRIMARY KEY,user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),subject nvarchar(200) NOT NULL,
 content nvarchar(4000) NOT NULL,status varchar(20) NOT NULL DEFAULT 'Pending',resolution nvarchar(4000) NOT NULL DEFAULT N'',
 resolved_by uniqueidentifier NULL REFERENCES dbo.users(id),created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
ALTER TABLE dbo.evaluation_requests ADD group_id uniqueidentifier NULL REFERENCES dbo.project_groups(id);
CREATE TABLE dbo.expert_ratings (
 request_id uniqueidentifier NOT NULL PRIMARY KEY REFERENCES dbo.evaluation_requests(id),score int NOT NULL CHECK(score BETWEEN 1 AND 5),
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE TABLE dbo.video_sessions (
 request_id uniqueidentifier NOT NULL PRIMARY KEY REFERENCES dbo.evaluation_requests(id),appointment_id uniqueidentifier NOT NULL REFERENCES dbo.expert_appointments(id),
 started_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),ends_at datetime2 NOT NULL,ended_at datetime2 NULL,
 questions nvarchar(4000) NOT NULL DEFAULT N'',answers nvarchar(4000) NOT NULL DEFAULT N'',summary nvarchar(4000) NOT NULL DEFAULT N''
);
CREATE TABLE dbo.email_outbox (
 id uniqueidentifier NOT NULL PRIMARY KEY,user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),subject nvarchar(200) NOT NULL,
 resource_path nvarchar(2000) NOT NULL,status varchar(20) NOT NULL DEFAULT 'Pending',attempts int NOT NULL DEFAULT 0,
 next_attempt_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),sent_at datetime2 NULL,last_error nvarchar(80) NULL,
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX IX_outbox_due ON dbo.email_outbox(status,next_attempt_at);
