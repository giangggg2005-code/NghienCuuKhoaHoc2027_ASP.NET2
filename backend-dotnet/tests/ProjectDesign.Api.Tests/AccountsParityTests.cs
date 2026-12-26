using ProjectDesign.Api.Lib;
using ProjectDesign.Api.Platform;

namespace ProjectDesign.Api.Tests;

/// <summary>Port of backend/test/accounts.test.js.</summary>
public class AccountsParityTests
{
    private static Obj User(string id, bool active, params string[] roles) =>
        new() { ["id"] = id, ["roles"] = roles.Cast<object?>().ToList(), ["active"] = active };

    [Fact]
    public void Permission_version_reflects_effective_permissions_and_ignores_role_order()
    {
        const string id = "AAAAAAAA-AAAA-AAAA-AAAA-AAAAAAAAAAAA";
        var u = User(id, true, "student", "expert");
        Assert.Equal(
            Accounts.PermissionVersion(u),
            Accounts.PermissionVersion(User(id.ToLowerInvariant(), true, "expert", "student")));
        Assert.NotEqual(Accounts.PermissionVersion(u), Accounts.PermissionVersion(User(id, false, "student", "expert")));
        Assert.NotEqual(Accounts.PermissionVersion(u), Accounts.PermissionVersion(User(id, true, "student")));
    }

    [Fact]
    public void Last_active_admin_stays_protected_while_other_role_changes_remain_possible()
    {
        const string id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
        var admins = new List<Obj> { new() { ["user_id"] = id } };
        Obj Next(bool active, params string[] roles) => new() { ["roles"] = roles.Cast<object?>().ToList(), ["active"] = active };

        foreach (var next in new[] { Next(true, "student"), Next(false, "admin") })
        {
            var error = Assert.Throws<AppError>(() => Accounts.AssertAdminRetention(id, admins, next));
            Assert.Equal(409, error.Status);
            Assert.Equal("LAST_ADMIN", error.Code);
        }
        Accounts.AssertAdminRetention(id, admins, Next(true, "admin", "expert"));
        Accounts.AssertAdminRetention(id, [.. admins, new Obj { ["user_id"] = "other" }], Next(true, "student"));
        Accounts.AssertAdminRetention("other", admins, Next(false, "student"));
    }
}
