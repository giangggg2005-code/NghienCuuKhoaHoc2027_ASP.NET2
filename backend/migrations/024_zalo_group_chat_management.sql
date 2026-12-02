-- Nhóm chat theo mẫu Zalo: ảnh đại diện nhóm, quyền trò chuyện mở rộng,
-- ghi chú đi kèm khi ghim bình chọn và xoá lịch sử trò chuyện.
-- Nối tiếp 023; không sửa migration đã áp dụng.

-- 1. Ảnh đại diện của nhóm (tệp do thành viên tải lên, đã quét Clean).
ALTER TABLE dbo.project_groups ADD avatar_id uniqueidentifier NULL REFERENCES dbo.attachments(id);
EXEC(N'CREATE UNIQUE INDEX UX_project_groups_avatar ON dbo.project_groups(avatar_id) WHERE avatar_id IS NOT NULL');

-- 2. Quyền trò chuyện mở rộng cho trưởng nhóm (quản lý nhóm kiểu Zalo).
ALTER TABLE dbo.chat_settings ADD
 members_can_manage_polls bit NOT NULL CONSTRAINT DF_chat_settings_manage_polls DEFAULT 1,
 members_can_edit_info bit NOT NULL CONSTRAINT DF_chat_settings_edit_info DEFAULT 1;

-- 3. Ghi chú đi kèm khi ghim bình chọn: lưu trên máy chủ để mọi thành viên
--    thấy cùng nội dung, và bỏ ghim sẽ gỡ hẳn ghi chú.
ALTER TABLE dbo.polls ADD pin_note nvarchar(500) NULL;

-- 4. Xoá lịch sử trò chuyện: đánh dấu tin cũ bị ẩn với thành viên, giữ
--    dữ liệu học thuật (bài nộp, chấm điểm) và audit không ảnh hưởng.
ALTER TABLE dbo.chat_messages ADD cleared_at datetime2 NULL;
EXEC(N'CREATE INDEX IX_chat_messages_cleared ON dbo.chat_messages(group_id,cleared_at)');

-- 5. Ghi chú ghim của bình chọn được xoá khi bỏ ghim: cho phép truy vết ghi
--    chú đã huỷ theo bình chọn mà không cần bảng riêng.
EXEC(N'ALTER TABLE dbo.chat_notes ADD poll_id uniqueidentifier NULL REFERENCES dbo.polls(id)');
EXEC(N'CREATE INDEX IX_chat_notes_poll ON dbo.chat_notes(poll_id) WHERE poll_id IS NOT NULL');
