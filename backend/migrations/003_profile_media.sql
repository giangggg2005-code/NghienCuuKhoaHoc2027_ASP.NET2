ALTER TABLE dbo.expert_profiles ADD avatar_id uniqueidentifier NULL REFERENCES dbo.attachments(id);
CREATE INDEX IX_appointments_time ON dbo.expert_appointments(starts_at,ends_at,status);
