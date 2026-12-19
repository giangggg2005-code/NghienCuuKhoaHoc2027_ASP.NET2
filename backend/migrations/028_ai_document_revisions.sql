-- Bản sửa tài liệu AI là các revision bất biến, nối theo parent.
-- Không sửa migration đã áp dụng.
-- Trình chạy gửi nguyên tệp trong một batch, nên không dùng dấu phân lô GO.
SET XACT_ABORT ON;
IF COL_LENGTH('dbo.ai_documents','parent_document_id') IS NULL
  ALTER TABLE dbo.ai_documents ADD parent_document_id uniqueidentifier NULL;
IF COL_LENGTH('dbo.ai_documents','version') IS NULL
  ALTER TABLE dbo.ai_documents ADD version int NOT NULL CONSTRAINT DF_ai_documents_version DEFAULT 1;
IF OBJECT_ID('dbo.FK_ai_documents_parent','F') IS NULL
  ALTER TABLE dbo.ai_documents ADD CONSTRAINT FK_ai_documents_parent
   FOREIGN KEY(parent_document_id) REFERENCES dbo.ai_documents(id);
IF NOT EXISTS(SELECT 1 FROM sys.indexes WHERE name=N'IX_ai_documents_request_owner_version' AND object_id=OBJECT_ID(N'dbo.ai_documents'))
  CREATE INDEX IX_ai_documents_request_owner_version
   ON dbo.ai_documents(request_id,user_id,version DESC,created_at DESC);
