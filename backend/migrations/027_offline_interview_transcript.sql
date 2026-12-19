-- Trợ lý AI: nội dung trao đổi của buổi phỏng vấn trực tiếp (ngoại tuyến).
-- Nối tiếp 026; không sửa migration đã áp dụng.
--
-- Phỏng vấn trực tiếp không có video_session vì không có lịch hẹn web,
-- nên nội dung trao đổi được lưu riêng và do người gửi hoặc chuyên gia
-- cập nhật trong thời gian yêu cầu còn mở.

CREATE TABLE dbo.evaluation_transcripts (
 request_id uniqueidentifier NOT NULL PRIMARY KEY REFERENCES dbo.evaluation_requests(id),
 questions nvarchar(4000) NOT NULL DEFAULT N'',
 answers nvarchar(4000) NOT NULL DEFAULT N'',
 summary nvarchar(4000) NOT NULL DEFAULT N'',
 updated_by uniqueidentifier NULL REFERENCES dbo.users(id),
 updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME()
);
