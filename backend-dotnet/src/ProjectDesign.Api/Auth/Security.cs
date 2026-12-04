using System.Security.Cryptography;
using System.Text;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;
using ProjectDesign.Api.Shared;

namespace ProjectDesign.Api.Auth;

/// <summary>Port of backend/src/auth/security.js (password recovery, change and admin reset).</summary>
public static class Security
{
    /// <summary>passwordInput: 6–128 characters with an uppercase letter and a special character.</summary>
    public static Schema PasswordInput() => Z.String().Min(6).Max(128).Regex(@"\p{Lu}").Regex(@"[^\p{L}\p{N}\s]");

    public static string TemporaryPassword() => "Pd!" + Base64Url(RandomNumberGenerator.GetBytes(12));

    public static string Base64Url(byte[] bytes) =>
        Convert.ToBase64String(bytes).Replace('+', '-').Replace('/', '_').TrimEnd('=');

    public static byte[] FromBase64Url(string text)
    {
        var s = text.Replace('-', '+').Replace('_', '/');
        return Convert.FromBase64String(s.PadRight(s.Length + (4 - s.Length % 4) % 4, '='));
    }

    private static string Digest(string token) => Database.HashKey(token);

    private static byte[] TokenKey(string? secret)
    {
        Errors.Ensure(secret is { Length: >= 32 }, 503, "MAIL_CONFIGURATION", "Chưa cấu hình dịch vụ khôi phục tài khoản.");
        return HKDF.DeriveKey(HashAlgorithmName.SHA256, Encoding.UTF8.GetBytes(secret!), 32,
            Encoding.UTF8.GetBytes("ProjectDesign"), Encoding.UTF8.GetBytes("recovery-mail-v1"));
    }

    /// <summary>AES-256-GCM: base64url(iv).base64url(tag).base64url(ciphertext).</summary>
    public static string SealRecovery(string token, string? secret)
    {
        var iv = RandomNumberGenerator.GetBytes(12);
        var plain = Encoding.UTF8.GetBytes(token);
        var data = new byte[plain.Length];
        var tag = new byte[16];
        using var aes = new AesGcm(TokenKey(secret), 16);
        aes.Encrypt(iv, plain, data, tag);
        return string.Join(".", Base64Url(iv), Base64Url(tag), Base64Url(data));
    }

    public static string OpenRecovery(string value, string? secret)
    {
        var parts = value.Split('.').Select(FromBase64Url).ToArray();
        var (iv, tag, data) = (parts[0], parts[1], parts[2]);
        var plain = new byte[data.Length];
        using var aes = new AesGcm(TokenKey(secret), 16);
        aes.Decrypt(iv, data, tag, plain);
        return Encoding.UTF8.GetString(plain);
    }

    public static async Task RevokeCredentials(Database db, Tx tx, string id, string hash, bool mustChange = true)
    {
        await db.Exec(
            "UPDATE dbo.users SET password_hash=@hash,must_change_password=@mustChange,credential_version=credential_version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
            new { id, hash, mustChange }, tx);
        await db.Exec(
            "DELETE dbo.sessions WHERE TRY_CONVERT(uniqueidentifier,JSON_VALUE(session_json,'$.userId'))=@id",
            new { id }, tx);
        await db.Exec(
            "UPDATE dbo.password_resets SET used_at=COALESCE(used_at,SYSUTCDATETIME()) WHERE user_id=@id",
            new { id }, tx);
        await db.Exec(
            "UPDATE o SET status='Failed',last_error='RESET_REPLACED',payload_encrypted=NULL FROM dbo.email_outbox o JOIN dbo.password_resets r ON r.id=o.reset_id WHERE r.user_id=@id AND o.status IN ('Pending','Sending')",
            new { id }, tx);
    }

    public static async Task RequestRecovery(
        Database db, string email, string? secret, bool capture = false, IReadOnlyCollection<string>? allowedSampleRecipients = null)
    {
        allowedSampleRecipients ??= [];
        var token = Js.Hex(RandomNumberGenerator.GetBytes(32));
        var encrypted = SealRecovery(token, secret);
        await db.Transaction(async tx =>
        {
            var user = await db.One(
                "SELECT id,active,is_sample FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE normalized_email=@email",
                new { email }, tx);
            if (user is null || !user.Truthy("active") ||
                (user.Truthy("is_sample") && !capture && !allowedSampleRecipients.Contains(email)))
                return;
            var userId = user.Str("id")!;
            var recent = await db.One(
                "SELECT id FROM dbo.password_resets WHERE user_id=@id AND created_at>DATEADD(minute,-2,SYSUTCDATETIME())",
                new { id = userId }, tx);
            if (recent is not null) return;
            await db.Exec(
                "UPDATE dbo.password_resets SET used_at=SYSUTCDATETIME() WHERE user_id=@id AND used_at IS NULL",
                new { id = userId }, tx);
            await db.Exec(
                "UPDATE o SET status='Failed',last_error='RESET_REPLACED',payload_encrypted=NULL FROM dbo.email_outbox o JOIN dbo.password_resets r ON r.id=o.reset_id WHERE r.user_id=@id AND o.status IN ('Pending','Sending')",
                new { id = userId }, tx);
            var id = Repository.NewId();
            await db.Exec(
                "INSERT dbo.password_resets(id,user_id,token_hash,expires_at) VALUES(@id,@user,@hash,DATEADD(minute,30,SYSUTCDATETIME()))",
                new { id, user = userId, hash = Digest(token) }, tx);
            await db.Exec(
                "INSERT dbo.email_outbox(id,user_id,subject,resource_path,kind,reset_id,payload_encrypted) VALUES(@id,@user,N'Project Design · Xác minh đặt lại mật khẩu',@path,'PasswordRecovery',@reset,@payload)",
                new
                {
                    id = Repository.NewId(),
                    user = userId,
                    path = WebNavigation.WebBase + "/cong-khai/dat-lai-mat-khau",
                    reset = id,
                    payload = encrypted,
                }, tx);
            await Repository.Audit(db, tx, userId, "account.recovery.request", "user", userId);
        });
    }

    /// <summary>Returns the account id and the one-time temporary password.</summary>
    public static async Task<(string UserId, string Password)> CompleteRecovery(Database db, string token)
    {
        var password = TemporaryPassword();
        var hash = await Passwords.HashPassword(password);
        var userId = "";
        await db.Transaction(async tx =>
        {
            // Resolve first, then lock the account; requests/reset/change use the same lock order.
            var found = await db.One(
                "SELECT user_id AS userId FROM dbo.password_resets WHERE token_hash=@hash",
                new { hash = Digest(token) }, tx);
            var user = found is not null
                ? await db.One("SELECT id,active FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE id=@id", new { id = found.Str("userId") }, tx)
                : null;
            var reset = user is not null
                ? await db.One(
                    "SELECT id FROM dbo.password_resets WITH(UPDLOCK,HOLDLOCK) WHERE token_hash=@hash AND used_at IS NULL AND expires_at>SYSUTCDATETIME()",
                    new { hash = Digest(token) }, tx)
                : null;
            Errors.Ensure(user?.Truthy("active") == true && reset is not null, 422, "RESET_INVALID",
                "Liên kết không hợp lệ, đã dùng hoặc hết hạn. Hãy yêu cầu liên kết mới.");
            userId = user!.Str("id")!;
            await RevokeCredentials(db, tx, userId, hash);
            await Repository.Audit(db, tx, userId, "account.password.recovered", "user", userId);
            await Repository.Notify(db, tx, userId, "account.security",
                "Mật khẩu đã được đặt lại. Nếu không phải bạn thực hiện, hãy liên hệ quản trị.", "/lam-viec/tai-khoan");
        });
        return (userId, password);
    }

    public static async Task ChangePassword(Database db, string userId, int version, string currentPassword, string newPassword)
    {
        PasswordInput().Parse(newPassword);
        Errors.Ensure(currentPassword != newPassword, 422, "PASSWORD_UNCHANGED", "Mật khẩu mới phải khác mật khẩu hiện tại.");
        var hash = await Passwords.HashPassword(newPassword);
        await db.Transaction(async tx =>
        {
            var u = await db.One(
                "SELECT id,password_hash,credential_version FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND active=1",
                new { id = userId }, tx);
            Errors.Ensure(u is not null && u.Int("credential_version") == version, 409, "CREDENTIAL_CHANGED",
                "Mật khẩu vừa thay đổi. Đăng nhập lại rồi thử lại.");
            Errors.Ensure(await Passwords.VerifyPassword(currentPassword, u!.Str("password_hash")), 422, "PASSWORD_INVALID",
                "Mật khẩu hiện tại không đúng.");
            await RevokeCredentials(db, tx, userId, hash, mustChange: false);
            await Repository.Audit(db, tx, userId, "account.password.changed", "user", userId);
            await Repository.Notify(db, tx, userId, "account.security",
                "Mật khẩu đã được thay đổi. Các phiên đăng nhập cũ đã kết thúc.", "/lam-viec/tai-khoan");
        });
    }

    /// <summary>resetByAdmin({ actorId, targetId, version, administratorPassword, reason }): returns the temporary password.</summary>
    public static async Task<string> ResetByAdmin(
        Database db, string actorId, string targetId, int version, string administratorPassword, string? reason)
    {
        var actor = await db.One("SELECT password_hash FROM dbo.users WHERE id=@id AND active=1", new { id = actorId });
        Errors.Ensure(await Passwords.VerifyPassword(administratorPassword, actor?.Str("password_hash")), 422, "PASSWORD_INVALID",
            "Mật khẩu quản trị hiện tại không đúng.");
        var password = TemporaryPassword();
        var hash = await Passwords.HashPassword(password);
        await db.Transaction(async tx =>
        {
            var u = await db.One(
                "SELECT id,credential_version FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
                new { id = targetId }, tx);
            Errors.Ensure(u is not null, 404, "NOT_FOUND", "Không tìm thấy tài khoản.");
            Errors.Ensure(u!.Int("credential_version") == version, 409, "CREDENTIAL_CHANGED",
                "Mật khẩu vừa thay đổi. Tải lại chi tiết trước khi đặt lại.");
            await RevokeCredentials(db, tx, targetId, hash);
            await Repository.Audit(db, tx, actorId, "account.password.admin-reset", "user", targetId,
                new Obj { ["reason"] = reason is null ? Js.Undefined : reason });
            await Repository.Notify(db, tx, targetId, "account.security",
                "Quản trị viên đã đặt lại mật khẩu tài khoản. Đổi mật khẩu khi đăng nhập tiếp theo.", "/lam-viec/tai-khoan");
        });
        return password;
    }
}
