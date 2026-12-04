using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Groups;

/// <summary>Port of backend/src/groups/configuration.js.</summary>
public static class GroupConfiguration
{
    public static readonly string[] ActivityKeys =
        ["chat", "polls", "leaderElection", "topics", "tasks", "reports", "surveys", "expert"];

    /// <summary>activityInput: strict object with one boolean per activity key.</summary>
    public static ObjectSchema ActivityInput() =>
        Z.Object(ActivityKeys.Select(key => (key, (Schema)Z.Boolean())).ToArray()).Strict();

    public static Obj Defaults() => new(ActivityKeys.Select(key => new KeyValuePair<string, object?>(key, true)));

    /// <summary>
    /// Every group has the same feature set. activities_json only remains for data created before
    /// group types were removed.
    /// </summary>
    public static Obj ParseActivities() => Defaults();

    public static void RequireActivity(Obj group, string key, bool write = false)
    {
        if (write && key != "chat")
            Errors.Ensure(group.Str("status") == "Active", 409, "GROUP_NOT_APPROVED",
                "Hoạt động được mở sau khi giảng viên duyệt thành lập nhóm.");
    }

    public static void ValidateConfiguration(double? min, double? max) =>
        Errors.Ensure(min is null || max is null || min <= max, 422, "GROUP_CAPACITY",
            "Sĩ số tối thiểu không được vượt sĩ số tối đa.");

    public static async Task<int> GroupSize(Database db, Obj group, Tx? tx = null) =>
        (await db.One("SELECT COUNT(*) AS n FROM dbo.group_members m WHERE m.group_id=@id AND m.active=1",
            new { id = group.Str("id") }, tx))!.Int("n") ?? 0;

    public static async Task CheckMemberAddition(Database db, Obj group, string userId, Tx? tx = null)
    {
        var existing = await db.One(
            "SELECT user_id FROM dbo.group_members WHERE group_id=@id AND user_id=@user AND active=1",
            new { id = group.Str("id"), user = userId }, tx);
        Errors.Ensure(existing is null, 409, "ALREADY_IN_GROUP", "Người này đã là thành viên của nhóm.");
        var size = await GroupSize(db, group, tx);
        Errors.Ensure(group.Get("maxMembers") is null || size < group.Int("maxMembers"), 409, "GROUP_CAPACITY",
            "Nhóm đã đạt sĩ số tối đa.");
    }
}
