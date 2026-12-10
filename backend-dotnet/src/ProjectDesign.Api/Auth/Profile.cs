using ProjectDesign.Api.Db;
using ProjectDesign.Api.Files;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Auth;

/// <summary>Port of backend/src/auth/profile.js (the signed-in account's own profile).</summary>
public static class Profile
{
    private static Schema Text(int max) => Z.String().Trim().Max(max).Optional();

    private static readonly Schema BirthDate = Z.IsoDate().Nullable().Optional().Refine(value =>
    {
        if (!Js.Truthy(value)) return true;
        // Today in Viet Nam (UTC+7), as the Node backend computes it.
        var today = Js.DateIso(DateTime.UnixEpoch.AddMilliseconds(Js.NowMs() + 7 * 3600000))[..10];
        var date = (string)value!;
        return string.CompareOrdinal(date, "1900-01-01") >= 0 && string.CompareOrdinal(date, today) <= 0;
    });

    private static bool ValidPhone(object? value)
    {
        if (!Js.Truthy(value)) return true;
        var phone = (string)value!;
        var digits = Js.Re(@"\D", "g").Replace(phone, "").Length;
        return Js.Re(@"^\+?[0-9 ()-]+$").IsMatch(phone) && digits >= 7 && digits <= 15;
    }

    public static readonly Schema ProfileInput = Z.Object(
        ("name", Z.String().Trim().Min(2).Max(120)),
        ("phone", Text(32).Refine(ValidPhone)),
        ("birthDate", BirthDate),
        ("gender", Z.Enum("Unspecified", "Male", "Female", "Other").Optional()),
        ("institutionCode", Text(40)),
        ("faculty", Text(150)),
        ("major", Text(150)),
        ("cohort", Text(40)),
        ("className", Text(80)),
        ("organization", Text(200)),
        ("jobTitle", Text(150)),
        ("contactAddress", Text(300)),
        ("biography", Text(2000)),
        ("avatarId", Z.Uuid().Nullable().Optional()),
        ("version", Z.Number().Int().Min(0).Optional())).Strict();

    private static readonly (string Key, string Column)[] Columns =
    [
        ("phone", "phone"),
        ("birthDate", "birth_date"),
        ("gender", "gender"),
        ("institutionCode", "institution_code"),
        ("faculty", "faculty"),
        ("major", "major"),
        ("cohort", "cohort"),
        ("className", "class_name"),
        ("organization", "organization"),
        ("jobTitle", "job_title"),
        ("contactAddress", "contact_address"),
        ("biography", "biography"),
        ("avatarId", "avatar_id"),
    ];

    private static Obj Defaults() => new()
    {
        ["phone"] = "",
        ["birthDate"] = null,
        ["gender"] = "Unspecified",
        ["institutionCode"] = "",
        ["faculty"] = "",
        ["major"] = "",
        ["cohort"] = "",
        ["className"] = "",
        ["organization"] = "",
        ["jobTitle"] = "",
        ["contactAddress"] = "",
        ["biography"] = "",
        ["avatarId"] = null,
        ["version"] = 0,
        ["updatedAt"] = null,
    };

    public static async Task<Obj> PersonalProfile(Database db, string userId)
    {
        var user = await Repository.GetUser(db, userId);
        Errors.Ensure(user is not null, 401, "UNAUTHENTICATED", "Phiên đăng nhập đã hết hạn.");
        var profile = await db.One(
            "SELECT phone,birth_date AS birthDate,gender,institution_code AS institutionCode,faculty,major,cohort,class_name AS className,organization,job_title AS jobTitle,contact_address AS contactAddress,biography,avatar_id AS avatarId,version,updated_at AS updatedAt FROM dbo.user_profiles WHERE user_id=@id",
            new { id = userId });
        return user!.ToJson().Merge(Defaults()).Merge(profile).With(
            ("birthDate", profile?.Date("birthDate") is { } birthDate ? Js.DateIso(birthDate)[..10] : null));
    }

    public static async Task<Obj> UpdatePersonalProfile(Database db, string userId, Obj input)
    {
        await db.Transaction(async tx =>
        {
            var user = await db.One(
                "SELECT id,active FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
                new { id = userId }, tx);
            Errors.Ensure(user?.Truthy("active") == true, 401, "UNAUTHENTICATED", "Phiên đăng nhập đã hết hạn.");
            var current = await db.One(
                "SELECT version FROM dbo.user_profiles WITH(UPDLOCK,HOLDLOCK) WHERE user_id=@id",
                new { id = userId }, tx);
            Errors.Ensure(
                !input.Has("version") || input.Dbl("version") == (current?.Dbl("version") ?? 0),
                409, "PROFILE_CHANGED", "Thông tin vừa thay đổi. Tải lại hồ sơ trước khi lưu.");
            if (input.Truthy("avatarId"))
            {
                var avatarId = input.Str("avatarId")!;
                var file = await db.One(
                    "SELECT owner_id,status,mime,byte_size FROM dbo.attachments WHERE id=@id",
                    new { id = avatarId }, tx);
                Errors.Ensure(
                    file is not null &&
                    file.Str("owner_id") == userId &&
                    file.Str("status") == "Clean" &&
                    (file.Str("mime") is "image/png" or "image/jpeg") &&
                    file.Dbl("byte_size") <= 5000000,
                    422, "PROFILE_AVATAR", "Chọn ảnh PNG/JPEG của bạn, đã quét an toàn và không quá 5 MB.");
                await FileService.BindAttachment(db, userId, avatarId, "user-avatar", userId, tx: tx);
            }
            if (current is null)
                await db.Exec(
                    "INSERT dbo.user_profiles(user_id,version) VALUES(@id,0)",
                    new { id = userId }, tx);
            var changed = Columns.Where(column => input.Has(column.Key)).ToList();
            var parameters = new Obj { ["id"] = userId };
            foreach (var (key, _) in changed) parameters[key] = input.Get(key);
            await db.Exec(
                "UPDATE dbo.user_profiles SET " +
                string.Join(",", changed
                    .Select(column => column.Column + "=@" + column.Key)
                    .Concat(["version=version+1", "updated_at=SYSUTCDATETIME()"])) +
                " WHERE user_id=@id",
                parameters, tx);
            await db.Exec(
                "UPDATE dbo.users SET display_name=@name,updated_at=SYSUTCDATETIME() WHERE id=@id",
                new { id = userId, name = input.Str("name") }, tx);
            var fields = new List<object?> { "name" };
            fields.AddRange(changed.Select(column => (object?)column.Key));
            await Repository.Audit(db, tx, userId, "profile.updated", "user", userId, new Obj { ["fields"] = fields });
        });
        return await PersonalProfile(db, userId);
    }
}
