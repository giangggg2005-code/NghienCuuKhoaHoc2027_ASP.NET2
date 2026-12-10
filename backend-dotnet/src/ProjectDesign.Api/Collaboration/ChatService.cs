using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>Port of backend/src/collaboration/chat-service.js.</summary>
public static class ChatService
{
    /// <summary>messageId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER) (parses to double).</summary>
    public static readonly Schema MessageId = Z.CoerceNumber().Int().Positive().Max(9007199254740991d);

    public static readonly string MessageSelect =
        "SELECT m.id,m.group_id AS groupId,m.sender_id AS senderId,u.display_name AS senderName,\n" +
        " (SELECT p.avatar_id FROM dbo.user_profiles p WHERE p.user_id=u.id) AS senderAvatarId,\n" +
        " m.body,m.attachment_id AS attachmentId,m.created_at AS createdAt,m.edited_at AS editedAt,m.recalled_at AS recalledAt,m.version,\n" +
        " m.cleared_at AS clearedAt,\n" +
        " m.reply_to_id AS replyToId,q.sender_id AS replySenderId,qu.display_name AS replySenderName,\n" +
        " CASE WHEN q.recalled_at IS NULL THEN q.body ELSE N'Tin nhắn đã thu hồi' END AS replyBody,\n" +
        " f.original_name AS fileName,f.mime AS fileMime\n" +
        " FROM dbo.chat_messages m JOIN dbo.users u ON u.id=m.sender_id\n" +
        " LEFT JOIN dbo.attachments f ON f.id=m.attachment_id\n" +
        " LEFT JOIN dbo.chat_messages q ON q.id=m.reply_to_id AND q.group_id=m.group_id\n" +
        " LEFT JOIN dbo.users qu ON qu.id=q.sender_id ";

    /// <summary>
    /// enrichMessages(db, userId, items, tx): adds reactions and mentionIds; id and replyToId become numbers.
    /// An empty list is returned unchanged.
    /// </summary>
    public static async Task<List<Obj>> EnrichMessages(Database db, string userId, List<Obj> items, Tx? tx = null)
    {
        if (items.Count == 0) return items;
        var parameters = new Obj { ["userId"] = userId };
        var placeholders = string.Join(",", items.Select((m, i) =>
        {
            parameters["m" + i] = m.Get("id");
            return "@m" + i;
        }));
        var reactions = await db.Rows(
            $"SELECT message_id AS messageId,reaction,COUNT(*) AS count,MAX(CASE WHEN user_id=@userId THEN 1 ELSE 0 END) AS mine FROM dbo.chat_reactions WHERE message_id IN ({placeholders}) GROUP BY message_id,reaction",
            parameters, tx);
        var mentions = await db.Rows(
            $"SELECT message_id AS messageId,user_id AS userId FROM dbo.chat_mentions WHERE message_id IN ({placeholders})",
            parameters, tx);
        return MapMessages(items, reactions, mentions);
    }

    private static List<Obj> MapMessages(List<Obj> items, List<Obj> reactions, List<Obj> mentions) =>
        items.Select(m => m.With(
            ("id", Js.Number(m.Get("id"))),
            ("replyToId", m.Get("replyToId") is null ? null : Js.Number(m.Get("replyToId"))),
            ("reactions", reactions
                .Where(r => Js.JsString(r.Get("messageId")) == Js.JsString(m.Get("id")))
                .Select(r => (object?)new Obj
                {
                    ["reaction"] = r.Get("reaction"),
                    ["count"] = r.Get("count"),
                    ["mine"] = r.Truthy("mine"),
                })
                .ToList()),
            ("mentionIds", mentions
                .Where(r => Js.JsString(r.Get("messageId")) == Js.JsString(m.Get("id")))
                .Select(r => r.Get("userId"))
                .ToList()))).ToList();

    /// <summary>
    /// chatAccess(db, user, id, { write = false, capability, leader = false } = {}, tx):
    /// the group row of groupAccess plus <c>settings</c>.
    /// </summary>
    public static async Task<Obj> ChatAccess(
        Database db, CurrentUser user, string id, bool write = false, string? capability = null, bool leader = false, Tx? tx = null)
    {
        var group = await GroupAccess.Check(db, user, id,
            new GroupAccessOptions(MemberOnly: true, Write: write, Leader: leader, Activity: "chat"), tx);
        var saved = await db.One(
            "SELECT members_can_send AS membersCanSend,members_can_pin AS membersCanPin,members_can_note AS membersCanNote,members_can_manage_polls AS membersCanManagePolls,members_can_edit_info AS membersCanEditInfo,version FROM dbo.chat_settings WHERE group_id=@id",
            new { id }, tx);
        var settings = saved ?? new Obj
        {
            ["membersCanSend"] = true,
            ["membersCanPin"] = true,
            ["membersCanNote"] = true,
            ["membersCanManagePolls"] = true,
            ["membersCanEditInfo"] = false,
            ["version"] = 0,
        };
        if (write && !string.IsNullOrEmpty(capability))
            Errors.Ensure(group.Truthy("isLeader") || settings.Truthy(capability), 403, "CHAT_RESTRICTED",
                "Trưởng nhóm đã giới hạn thao tác này.");
        return group.With(("settings", settings));
    }

    /// <summary>getMessage(db, userId, groupId, id, tx): <paramref name="id"/> is the numeric message id (double, long or numeric string).</summary>
    public static async Task<Obj> GetMessage(Database db, string userId, string groupId, object id, Tx? tx = null)
    {
        var item = await db.One(MessageSelect + "WHERE m.group_id=@groupId AND m.id=@id", new { groupId, id }, tx);
        Errors.Ensure(item is not null, 404, "NOT_FOUND", "Không tìm thấy tin nhắn.");
        return (await EnrichMessages(db, userId, [item!], tx))[0];
    }

    /// <summary>
    /// Tin đã bị trưởng nhóm xoá lịch sử vẫn còn trong bảng để giữ dữ liệu học
    /// thuật, nhưng không hiện với thành viên nữa. Mọi truy vấn hiển thị cho
    /// thành viên đều phải thêm điều kiện này.
    /// </summary>
    public static readonly string ClearedFilter = "m.cleared_at IS NULL";

    public static async Task DueChatReminders(Database db)
    {
        var due = await db.Rows(
            "SELECT TOP(100) id,group_id FROM dbo.chat_notes WHERE remind_at<=SYSUTCDATETIME() AND notified_at IS NULL AND cancelled_at IS NULL ORDER BY remind_at");
        foreach (var note in due)
            await db.Transaction(async tx =>
            {
                var row = await db.One(
                    "UPDATE dbo.chat_notes WITH(UPDLOCK,HOLDLOCK) SET notified_at=SYSUTCDATETIME() OUTPUT INSERTED.id WHERE id=@id AND notified_at IS NULL AND cancelled_at IS NULL",
                    new { id = note.Get("id") }, tx);
                if (row is null) return;
                var members = await db.Rows(
                    "SELECT m.user_id FROM dbo.group_members m JOIN dbo.enrollments e ON e.user_id=m.user_id AND e.course_id=m.course_id AND e.role='student' AND e.active=1 JOIN dbo.courses c ON c.id=m.course_id JOIN dbo.project_groups g ON g.id=m.group_id WHERE m.group_id=@id AND m.active=1 AND g.status<>'Archived' AND c.active=1 AND c.deleted_at IS NULL AND (c.ends_at IS NULL OR c.ends_at>SYSUTCDATETIME()) AND NOT EXISTS(SELECT 1 FROM dbo.chat_preferences p WHERE p.group_id=m.group_id AND p.user_id=m.user_id AND p.muted=1)",
                    new { id = note.Get("group_id") }, tx);
                foreach (var m in members)
                    await Repository.Notify(db, tx, m.Str("user_id")!, "chat.reminder",
                        "Bạn có nhắc hẹn trong nhóm dự án", "/lam-viec/tin-nhan/" + note.Str("group_id"));
            });
    }
}
