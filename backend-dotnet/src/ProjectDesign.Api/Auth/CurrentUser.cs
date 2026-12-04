using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Auth;

/// <summary>
/// The signed-in account (Express <c>req.user</c>) as produced by getUser() and narrowed by
/// the X-Project-Role context. <see cref="ToJson"/> keeps the exact JSON shape of the Node backend.
/// </summary>
public sealed class CurrentUser
{
    public required string Id { get; init; }
    public required string Name { get; init; }
    public required string Email { get; init; }
    public bool MustChangePassword { get; init; }
    public int CredentialVersion { get; init; }
    public string? AvatarId { get; init; }
    public bool IsDemo { get; init; }
    public required List<string> Roles { get; init; }
    public required string Initials { get; init; }
    public string? GroupId { get; set; }
    public string? CourseCode { get; set; }
    public bool IsGroupLeader { get; set; }
    /// <summary>All granted roles when a role context narrowed <see cref="Roles"/>; otherwise null.</summary>
    public List<string>? AllRoles { get; init; }
    public string? ActiveRole { get; init; }

    public bool Has(string role) => Roles.Contains(role);
    public bool HasAny(params string[] roles) => Roles.Any(roles.Contains);

    public Obj ToJson()
    {
        var json = new Obj
        {
            ["id"] = Id,
            ["name"] = Name,
            ["email"] = Email,
            ["mustChangePassword"] = MustChangePassword,
            ["credentialVersion"] = CredentialVersion,
            ["avatarId"] = AvatarId,
            ["isDemo"] = IsDemo,
            ["roles"] = Roles.Cast<object?>().ToList(),
            ["initials"] = Initials,
            ["groupId"] = GroupId,
            ["courseCode"] = CourseCode,
            ["isGroupLeader"] = IsGroupLeader,
        };
        if (AllRoles is not null) json["allRoles"] = AllRoles.Cast<object?>().ToList();
        if (ActiveRole is not null) json["activeRole"] = ActiveRole;
        return json;
    }
}

/// <summary>Port of backend/src/auth/role-context.js.</summary>
public static class RoleContext
{
    private static readonly string[] Known = ["student", "lecturer", "expert", "admin"];

    /// <summary>scopedUser(user, role): narrows roles to the requested role; never grants a role.</summary>
    public static CurrentUser ScopedUser(CurrentUser user, string? role)
    {
        if (string.IsNullOrEmpty(role)) return user;
        Errors.Ensure(Known.Contains(role) && user.Roles.Contains(role), 403, "ROLE_CONTEXT",
            "Vai trò này chưa được cấp cho tài khoản.");
        return new CurrentUser
        {
            Id = user.Id,
            Name = user.Name,
            Email = user.Email,
            MustChangePassword = user.MustChangePassword,
            CredentialVersion = user.CredentialVersion,
            AvatarId = user.AvatarId,
            IsDemo = user.IsDemo,
            Roles = [role],
            Initials = user.Initials,
            GroupId = user.GroupId,
            CourseCode = user.CourseCode,
            IsGroupLeader = user.IsGroupLeader,
            AllRoles = user.Roles,
            ActiveRole = role,
        };
    }

    /// <summary>roleContext middleware: applies the X-Project-Role header.</summary>
    public static Task Apply(HttpContext ctx)
    {
        ctx.SetCurrentUser(ScopedUser(ctx.CurrentUser(), ctx.Header("X-Project-Role")));
        return Task.CompletedTask;
    }
}
