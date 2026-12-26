using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Files;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>
/// Port of backend/src/collaboration/group-profile.js.
/// Hồ sơ nhóm theo mẫu Zalo: đổi tên nhóm, đổi ảnh đại diện nhóm và xoá
/// lịch sử trò chuyện.
///
/// Quyền: chỉ trưởng nhóm và đang còn học phần mới được đổi tên/ảnh nhóm;
/// xoá lịch sử là thao tác của trưởng nhóm và có xác nhận ở giao diện.
/// Dữ liệu học thuật (bài nộp, chấm điểm, nhật ký kiểm toán) không bị xoá:
/// tin nhắn chỉ bị ẩn khỏi hội thoại qua cột `cleared_at`.
/// </summary>
public static class GroupProfile
{
    /// <summary>z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER)</summary>
    private static Schema MessageId() => Z.CoerceNumber().Int().Positive().Max(9007199254740991d);

    public static void GroupProfileRoutes(RouteGroupBuilder router, Database db)
    {
        // Đổi tên nhóm. Không dùng lại PATCH /groups/:id vì endpoint đó chỉ cho
        // phép khi nhóm còn Draft; nhóm đã duyệt vẫn cần đổi tên trong học phần.
        router.MapPatch("/groups/{id}/chat-name", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = Z.Object(
                    ("name", Z.String().Trim().Min(2).Max(120)),
                    ("version", Z.Number().Int().Min(1).Optional()))
                .Strict()
                .ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                var group = await ChatService.ChatAccess(db, user, id, write: true, leader: true, tx: tx);
                Errors.Ensure(group.Str("status") != "Archived", 409, "GROUP_ARCHIVED", "Nhóm đã được lưu trữ.");
                if (input.Has("version"))
                    Errors.Ensure(group.Dbl("version") == input.Dbl("version"), 409, "GROUP_CHANGED",
                        "Thông tin nhóm vừa thay đổi. Tải lại rồi thử lại.");
                await db.Exec(
                    "UPDATE dbo.project_groups SET name=@name,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
                    new Obj { ["id"] = id, ["name"] = input.Get("name") }, tx);
                await Repository.Audit(db, tx, user.Id, "group.rename", "group", id);
            });
            ctx.Events().Group(id, "chat:board", new Obj { ["groupId"] = id });
            return Http.Json(new Obj { ["ok"] = true });
        });

        // Đổi ảnh đại diện nhóm bằng tệp PNG/JPEG đã quét an toàn.
        router.MapPut("/groups/{id}/chat-avatar", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = Z.Object(("avatarId", Z.Uuid().Nullable())).Strict().ParseObj(ctx.Body());
            var avatarId = input.Str("avatarId");
            await db.Transaction(async tx =>
            {
                var group = await ChatService.ChatAccess(db, user, id, write: true, leader: true, tx: tx);
                Errors.Ensure(group.Str("status") != "Archived", 409, "GROUP_ARCHIVED", "Nhóm đã được lưu trữ.");
                if (!string.IsNullOrEmpty(avatarId))
                {
                    var file = await db.One(
                        "SELECT owner_id,status,mime,byte_size FROM dbo.attachments WHERE id=@id",
                        new Obj { ["id"] = avatarId }, tx);
                    Errors.Ensure(
                        file is not null &&
                        file.Str("owner_id")!.ToLowerInvariant() == user.Id.ToLowerInvariant() &&
                        file.Str("status") == "Clean" &&
                        (file.Str("mime") == "image/png" || file.Str("mime") == "image/jpeg") &&
                        file.Dbl("byte_size") <= 5000000,
                        422, "GROUP_AVATAR", "Chọn ảnh PNG/JPEG của bạn, đã quét an toàn và không quá 5 MB.");
                    await FileService.BindAttachment(db, user.Id, avatarId, "group-avatar", id, tx);
                }
                await db.Exec(
                    "UPDATE dbo.project_groups SET avatar_id=@avatarId,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
                    new Obj { ["id"] = id, ["avatarId"] = avatarId }, tx);
                await Repository.Audit(db, tx, user.Id, "group.avatar", "group", id,
                    new Obj { ["hasAvatar"] = !string.IsNullOrEmpty(avatarId) });
            });
            ctx.Events().Group(id, "chat:board", new Obj { ["groupId"] = id });
            return Http.Json(new Obj { ["ok"] = true });
        });

        // Xoá lịch sử trò chuyện. Tin cũ bị ẩn khỏi hội thoại nhưng vẫn còn trong
        // bảng để giữ dữ liệu học thuật; tin mới sau mốc xoá vẫn hiện bình thường.
        router.MapPost("/groups/{id}/chat-history/clear", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var body = ctx.Body();
            var input = Z.Object(("beforeMessageId", MessageId().Optional()))
                .Strict()
                .ParseObj(body is null or JsUndefined ? new Obj() : body);
            var beforeMessageId = input.Get("beforeMessageId");
            double cleared = 0;
            await db.Transaction(async tx =>
            {
                var group = await ChatService.ChatAccess(db, user, id, write: true, leader: true, tx: tx);
                Errors.Ensure(group.Str("status") != "Archived", 409, "GROUP_ARCHIVED", "Nhóm đã được lưu trữ.");
                var condition = Js.Truthy(beforeMessageId)
                    ? "id<@beforeMessageId"
                    : "id<=(SELECT COALESCE(MAX(id),0) FROM dbo.chat_messages WHERE group_id=@id)";
                var row = await db.One(
                    "SELECT COUNT(*) total FROM dbo.chat_messages WITH(UPDLOCK,HOLDLOCK) WHERE group_id=@id AND cleared_at IS NULL AND " +
                    condition,
                    new Obj { ["id"] = id, ["beforeMessageId"] = beforeMessageId }, tx);
                cleared = Js.Number(row?.Get("total") ?? 0);
                await db.Exec(
                    "UPDATE dbo.chat_messages SET cleared_at=SYSUTCDATETIME() WHERE group_id=@id AND cleared_at IS NULL AND " +
                    condition,
                    new Obj { ["id"] = id, ["beforeMessageId"] = beforeMessageId }, tx);
                await db.Exec("DELETE dbo.chat_pins WHERE group_id=@id", new Obj { ["id"] = id }, tx);
                await db.Exec(
                    "UPDATE dbo.chat_notes SET cancelled_at=SYSUTCDATETIME(),version=version+1 WHERE group_id=@id AND cancelled_at IS NULL AND poll_id IS NULL",
                    new Obj { ["id"] = id }, tx);
                await Repository.Audit(db, tx, user.Id, "chat.history.cleared", "group", id,
                    new Obj { ["beforeMessageId"] = beforeMessageId });
            });
            ctx.Events().Group(id, "chat:board", new Obj { ["groupId"] = id });
            return Http.Json(new Obj { ["ok"] = true, ["cleared"] = cleared });
        });
    }
}
