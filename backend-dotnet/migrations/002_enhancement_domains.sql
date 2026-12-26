CREATE TABLE dbo.courses (
 id uniqueidentifier NOT NULL PRIMARY KEY,code nvarchar(60) NOT NULL UNIQUE,name nvarchar(200) NOT NULL,
 active bit NOT NULL DEFAULT 1,created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE TABLE dbo.enrollments (
 course_id uniqueidentifier NOT NULL REFERENCES dbo.courses(id),user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 role varchar(20) NOT NULL CHECK(role IN ('student','lecturer')),active bit NOT NULL DEFAULT 1,
 PRIMARY KEY(course_id,user_id,role)
);
CREATE TABLE dbo.project_groups (
 id uniqueidentifier NOT NULL PRIMARY KEY,course_id uniqueidentifier NOT NULL REFERENCES dbo.courses(id),
 name nvarchar(120) NOT NULL,description nvarchar(2000) NOT NULL DEFAULT N'',
 status varchar(20) NOT NULL DEFAULT 'Draft' CHECK(status IN ('Draft','Active','Archived')),version int NOT NULL DEFAULT 1,
 created_by uniqueidentifier NOT NULL REFERENCES dbo.users(id),created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),UNIQUE(id,course_id)
);
CREATE TABLE dbo.group_members (
 group_id uniqueidentifier NOT NULL,course_id uniqueidentifier NOT NULL,user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 is_leader bit NOT NULL DEFAULT 0,active bit NOT NULL DEFAULT 1,joined_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 PRIMARY KEY(group_id,user_id),FOREIGN KEY(group_id,course_id) REFERENCES dbo.project_groups(id,course_id)
);
CREATE UNIQUE INDEX UQ_membership_course ON dbo.group_members(course_id,user_id) WHERE active=1;
CREATE UNIQUE INDEX UQ_group_leader ON dbo.group_members(group_id) WHERE is_leader=1 AND active=1;
CREATE TABLE dbo.group_invitations (
 id uniqueidentifier NOT NULL PRIMARY KEY,group_id uniqueidentifier NOT NULL REFERENCES dbo.project_groups(id),
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),invited_by uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 status varchar(20) NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Accepted','Declined','Revoked')),
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),expires_at datetime2 NOT NULL
);
CREATE UNIQUE INDEX UQ_pending_invite ON dbo.group_invitations(group_id,user_id) WHERE status='Pending';
CREATE TABLE dbo.surveys (
 id uniqueidentifier NOT NULL PRIMARY KEY,owner_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 group_id uniqueidentifier NULL REFERENCES dbo.project_groups(id),title nvarchar(200) NOT NULL,
 description nvarchar(4000) NOT NULL DEFAULT N'',audience nvarchar(300) NOT NULL DEFAULT N'',
 status varchar(20) NOT NULL DEFAULT 'Draft' CHECK(status IN ('Draft','Open','Paused','Closed')),
 access_mode varchar(20) NOT NULL DEFAULT 'Public' CHECK(access_mode IN ('Public','Authenticated')),
 anonymous bit NOT NULL DEFAULT 1,duplicate_policy varchar(20) NOT NULL DEFAULT 'Browser' CHECK(duplicate_policy IN ('Browser','Account','Unlimited')),
 public_slug nvarchar(80) NOT NULL UNIQUE,opens_at datetime2 NULL,closes_at datetime2 NULL,
 audience_size int NULL CHECK(audience_size IS NULL OR audience_size>0),version int NOT NULL DEFAULT 1,
 deleted_at datetime2 NULL,created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX IX_surveys_owner ON dbo.surveys(owner_id,status,created_at DESC);
CREATE TABLE dbo.survey_questions (
 id uniqueidentifier NOT NULL PRIMARY KEY,survey_id uniqueidentifier NOT NULL REFERENCES dbo.surveys(id),
 position int NOT NULL,prompt nvarchar(1000) NOT NULL,description nvarchar(1000) NOT NULL DEFAULT N'',
 type varchar(30) NOT NULL CHECK(type IN ('short','long','single','multiple','rating','yesno','date')),
 required bit NOT NULL DEFAULT 0,min_value int NULL,max_value int NULL,condition_json nvarchar(max) NULL,
 UNIQUE(survey_id,position),UNIQUE(id,survey_id)
);
CREATE TABLE dbo.survey_options (
 id uniqueidentifier NOT NULL PRIMARY KEY,question_id uniqueidentifier NOT NULL REFERENCES dbo.survey_questions(id),
 label nvarchar(500) NOT NULL,position int NOT NULL,UNIQUE(question_id,position)
);
CREATE TABLE dbo.survey_responses (
 id uniqueidentifier NOT NULL PRIMARY KEY,survey_id uniqueidentifier NOT NULL REFERENCES dbo.surveys(id),
 anonymous bit NOT NULL,respondent_id uniqueidentifier NULL REFERENCES dbo.users(id),
 status varchar(20) NOT NULL DEFAULT 'Received' CHECK(status IN ('Received','Excluded')),
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 CHECK(anonymous=0 OR respondent_id IS NULL),UNIQUE(id,survey_id)
);
CREATE INDEX IX_responses_survey ON dbo.survey_responses(survey_id,created_at);
CREATE TABLE dbo.survey_answers (
 response_id uniqueidentifier NOT NULL,survey_id uniqueidentifier NOT NULL,question_id uniqueidentifier NOT NULL,
 value_json nvarchar(max) NOT NULL CHECK(ISJSON(value_json)=1),PRIMARY KEY(response_id,question_id),
 FOREIGN KEY(response_id,survey_id) REFERENCES dbo.survey_responses(id,survey_id),
 FOREIGN KEY(question_id,survey_id) REFERENCES dbo.survey_questions(id,survey_id)
);
CREATE TABLE dbo.survey_submission_keys (
 survey_id uniqueidentifier NOT NULL REFERENCES dbo.surveys(id),key_hash nvarchar(64) NOT NULL,
 request_hash nvarchar(64) NOT NULL,created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 PRIMARY KEY(survey_id,key_hash)
);
CREATE TABLE dbo.expertise_categories (
 id uniqueidentifier NOT NULL PRIMARY KEY,name nvarchar(120) NOT NULL UNIQUE,
 description nvarchar(1000) NOT NULL DEFAULT N'',active bit NOT NULL DEFAULT 1
);
CREATE TABLE dbo.expert_profiles (
 user_id uniqueidentifier NOT NULL PRIMARY KEY REFERENCES dbo.users(id),
 title nvarchar(150) NOT NULL DEFAULT N'',organization nvarchar(200) NOT NULL DEFAULT N'',
 biography nvarchar(4000) NOT NULL DEFAULT N'',experience nvarchar(2000) NOT NULL DEFAULT N'',
 availability nvarchar(1000) NOT NULL DEFAULT N'',accepting bit NOT NULL DEFAULT 1,active bit NOT NULL DEFAULT 1,
 updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE TABLE dbo.expert_expertise (
 expert_id uniqueidentifier NOT NULL REFERENCES dbo.expert_profiles(user_id),
 category_id uniqueidentifier NOT NULL REFERENCES dbo.expertise_categories(id),PRIMARY KEY(expert_id,category_id)
);
CREATE TABLE dbo.evaluation_requests (
 id uniqueidentifier NOT NULL PRIMARY KEY,student_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 expert_id uniqueidentifier NOT NULL REFERENCES dbo.expert_profiles(user_id),category_id uniqueidentifier NOT NULL REFERENCES dbo.expertise_categories(id),
 title nvarchar(200) NOT NULL,description nvarchar(max) NOT NULL,objective nvarchar(2000) NOT NULL DEFAULT N'',
 mode varchar(20) NOT NULL CHECK(mode IN ('Questions','Written','Video')),
 status varchar(30) NOT NULL DEFAULT 'Draft' CHECK(status IN ('Draft','Submitted','Pending','Accepted','InProgress','NeedMoreInformation','Scheduled','Completed','Rejected','Cancelled')),
 due_at datetime2 NULL,version int NOT NULL DEFAULT 1,created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX IX_requests_student ON dbo.evaluation_requests(student_id,created_at DESC);
CREATE INDEX IX_requests_expert ON dbo.evaluation_requests(expert_id,status,created_at DESC);
CREATE TABLE dbo.evaluation_questions (
 id uniqueidentifier NOT NULL PRIMARY KEY,request_id uniqueidentifier NOT NULL REFERENCES dbo.evaluation_requests(id),
 prompt nvarchar(1000) NOT NULL,position int NOT NULL,UNIQUE(request_id,position)
);
CREATE TABLE dbo.evaluation_responses (
 request_id uniqueidentifier NOT NULL PRIMARY KEY REFERENCES dbo.evaluation_requests(id),
 title nvarchar(200) NOT NULL DEFAULT N'',body nvarchar(max) NOT NULL DEFAULT N'',
 recommendations nvarchar(4000) NOT NULL DEFAULT N'',answers_json nvarchar(max) NOT NULL DEFAULT N'{}' CHECK(ISJSON(answers_json)=1),
 submitted_at datetime2 NULL,updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE TABLE dbo.expert_appointments (
 id uniqueidentifier NOT NULL PRIMARY KEY,request_id uniqueidentifier NOT NULL REFERENCES dbo.evaluation_requests(id),
 proposed_by uniqueidentifier NOT NULL REFERENCES dbo.users(id),starts_at datetime2 NOT NULL,ends_at datetime2 NOT NULL,
 meeting_url nvarchar(2000) NOT NULL DEFAULT N'',status varchar(20) NOT NULL DEFAULT 'Proposed' CHECK(status IN ('Proposed','Confirmed','Completed','Cancelled')),
 summary nvarchar(4000) NOT NULL DEFAULT N'',created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),CHECK(ends_at>starts_at)
);
CREATE TABLE dbo.evaluation_activity (
 id bigint IDENTITY NOT NULL PRIMARY KEY,request_id uniqueidentifier NOT NULL REFERENCES dbo.evaluation_requests(id),
 actor_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),action varchar(60) NOT NULL,
 note nvarchar(2000) NOT NULL DEFAULT N'',created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE TABLE dbo.attachments (
 id uniqueidentifier NOT NULL PRIMARY KEY,owner_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 original_name nvarchar(200) NOT NULL,mime varchar(80) NOT NULL,byte_size int NOT NULL CHECK(byte_size>0),
 storage_name nvarchar(80) NOT NULL UNIQUE,status varchar(20) NOT NULL CHECK(status IN ('Quarantined','Clean','Rejected')),
 target_type varchar(30) NULL,target_id uniqueidentifier NULL,created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE TABLE dbo.evaluation_attachments (
 request_id uniqueidentifier NOT NULL REFERENCES dbo.evaluation_requests(id),attachment_id uniqueidentifier NOT NULL REFERENCES dbo.attachments(id),
 PRIMARY KEY(request_id,attachment_id)
);
CREATE TABLE dbo.chat_messages (
 id bigint IDENTITY NOT NULL PRIMARY KEY,group_id uniqueidentifier NOT NULL REFERENCES dbo.project_groups(id),
 sender_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),client_id uniqueidentifier NOT NULL,
 body nvarchar(4000) NOT NULL DEFAULT N'',attachment_id uniqueidentifier NULL REFERENCES dbo.attachments(id),
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),UNIQUE(group_id,sender_id,client_id)
);
CREATE INDEX IX_messages_group ON dbo.chat_messages(group_id,id DESC) INCLUDE(sender_id,created_at);
CREATE TABLE dbo.chat_message_reads (
 group_id uniqueidentifier NOT NULL REFERENCES dbo.project_groups(id),user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 last_message_id bigint NOT NULL DEFAULT 0,updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),PRIMARY KEY(group_id,user_id)
);
CREATE TABLE dbo.polls (
 id uniqueidentifier NOT NULL PRIMARY KEY,group_id uniqueidentifier NOT NULL REFERENCES dbo.project_groups(id),
 created_by uniqueidentifier NOT NULL REFERENCES dbo.users(id),title nvarchar(200) NOT NULL,description nvarchar(2000) NOT NULL DEFAULT N'',
 status varchar(20) NOT NULL DEFAULT 'Open' CHECK(status IN ('Open','Closed')),opens_at datetime2 NOT NULL,closes_at datetime2 NOT NULL,
 multiple bit NOT NULL DEFAULT 0,allow_change bit NOT NULL DEFAULT 0,results_visibility varchar(20) NOT NULL DEFAULT 'AfterClose' CHECK(results_visibility IN ('Live','AfterClose')),
 closed_at datetime2 NULL,closed_by uniqueidentifier NULL REFERENCES dbo.users(id),close_reason nvarchar(1000) NULL,
 snapshot_json nvarchar(max) NULL,version int NOT NULL DEFAULT 1,created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 CHECK(closes_at>opens_at)
);
CREATE INDEX IX_polls_deadline ON dbo.polls(status,closes_at);
CREATE TABLE dbo.poll_options (
 id uniqueidentifier NOT NULL PRIMARY KEY,poll_id uniqueidentifier NOT NULL REFERENCES dbo.polls(id),
 label nvarchar(500) NOT NULL,position int NOT NULL,UNIQUE(id,poll_id),UNIQUE(poll_id,position)
);
CREATE TABLE dbo.poll_ballots (
 id uniqueidentifier NOT NULL PRIMARY KEY,poll_id uniqueidentifier NOT NULL REFERENCES dbo.polls(id),
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),UNIQUE(poll_id,user_id),UNIQUE(id,poll_id)
);
CREATE TABLE dbo.poll_vote_items (
 ballot_id uniqueidentifier NOT NULL,poll_id uniqueidentifier NOT NULL,option_id uniqueidentifier NOT NULL,
 PRIMARY KEY(ballot_id,option_id),FOREIGN KEY(ballot_id,poll_id) REFERENCES dbo.poll_ballots(id,poll_id),
 FOREIGN KEY(option_id,poll_id) REFERENCES dbo.poll_options(id,poll_id)
);
CREATE TABLE dbo.poll_activity (
 id bigint IDENTITY NOT NULL PRIMARY KEY,poll_id uniqueidentifier NOT NULL REFERENCES dbo.polls(id),
 actor_id uniqueidentifier NULL REFERENCES dbo.users(id),action varchar(60) NOT NULL,
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE TABLE dbo.group_decisions (
 id uniqueidentifier NOT NULL PRIMARY KEY,poll_id uniqueidentifier NOT NULL UNIQUE,option_id uniqueidentifier NOT NULL,
 confirmed_by uniqueidentifier NOT NULL REFERENCES dbo.users(id),note nvarchar(2000) NOT NULL DEFAULT N'',
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 FOREIGN KEY(option_id,poll_id) REFERENCES dbo.poll_options(id,poll_id)
);
CREATE TABLE dbo.tasks (
 id uniqueidentifier NOT NULL PRIMARY KEY,group_id uniqueidentifier NOT NULL REFERENCES dbo.project_groups(id),
 decision_id uniqueidentifier NULL REFERENCES dbo.group_decisions(id),title nvarchar(200) NOT NULL,
 description nvarchar(4000) NOT NULL DEFAULT N'',priority varchar(20) NOT NULL DEFAULT 'Normal' CHECK(priority IN ('Low','Normal','High','Urgent')),
 starts_at datetime2 NULL,due_at datetime2 NOT NULL,status varchar(30) NOT NULL DEFAULT 'Draft' CHECK(status IN ('Draft','Assigned','Accepted','InProgress','PendingReview','Completed','Rejected','Cancelled')),
 created_by uniqueidentifier NOT NULL REFERENCES dbo.users(id),version int NOT NULL DEFAULT 1,command_id uniqueidentifier NOT NULL,
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 UNIQUE(group_id,command_id),CHECK(starts_at IS NULL OR due_at>=starts_at)
);
CREATE INDEX IX_tasks_group ON dbo.tasks(group_id,status,due_at);
CREATE TABLE dbo.task_assignees (
 task_id uniqueidentifier NOT NULL REFERENCES dbo.tasks(id),user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),
 progress int NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),accepted_at datetime2 NULL,
 PRIMARY KEY(task_id,user_id)
);
CREATE INDEX IX_assignees_user ON dbo.task_assignees(user_id,task_id);
CREATE TABLE dbo.task_comments (
 id bigint IDENTITY NOT NULL PRIMARY KEY,task_id uniqueidentifier NOT NULL REFERENCES dbo.tasks(id),
 user_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),body nvarchar(4000) NOT NULL,
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE TABLE dbo.task_attachments (
 task_id uniqueidentifier NOT NULL REFERENCES dbo.tasks(id),attachment_id uniqueidentifier NOT NULL REFERENCES dbo.attachments(id),
 PRIMARY KEY(task_id,attachment_id)
);
CREATE TABLE dbo.task_activity (
 id bigint IDENTITY NOT NULL PRIMARY KEY,task_id uniqueidentifier NOT NULL REFERENCES dbo.tasks(id),
 actor_id uniqueidentifier NOT NULL REFERENCES dbo.users(id),action varchar(60) NOT NULL,note nvarchar(2000) NOT NULL DEFAULT N'',
 created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
