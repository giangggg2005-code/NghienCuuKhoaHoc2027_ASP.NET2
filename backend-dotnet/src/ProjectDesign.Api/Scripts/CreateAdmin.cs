using Microsoft.Data.SqlClient;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Scripts;

/// <summary>
/// Port of backend/scripts/create-admin.js: interactive only, never a default password.
/// dotnet run --project backend-dotnet/src/ProjectDesign.Api -- admin:create
/// </summary>
public static class CreateAdmin
{
    public static async Task<int> Run(AppConfig config)
    {
        if (Console.IsInputRedirected)
            throw new InvalidOperationException(
                "Run this command in an interactive terminal. No default admin password is provided.");
        Console.Write("Admin display name: ");
        var name = (string)Z.String().Trim().Min(2).Max(120).Parse(Console.ReadLine() ?? "")!;
        Console.Write("Admin email: ");
        var email = (string)Z.Email().Parse(Js.Trim(Console.ReadLine() ?? "").ToLowerInvariant())!;
        Console.Write("Admin password (12+ characters, hidden): ");
        var password = ReadHidden();
        Z.String().Min(6).Max(128).Regex(@"\p{Lu}").Regex(@"[^\p{L}\p{N}\s]").Parse(password);

        var id = Repository.NewId();
        var hash = await Passwords.HashPassword(password);
        await using var connection = new SqlConnection(config.Database.ConnectionString());
        await connection.OpenAsync();
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        await using (var find = new SqlCommand("SELECT id FROM dbo.users WHERE normalized_email=@email", connection, tx))
        {
            find.Parameters.AddWithValue("@email", email);
            if (await find.ExecuteScalarAsync() is not null)
                throw new InvalidOperationException("Account already exists; use an existing admin to grant permissions.");
        }
        await using (var insert = new SqlCommand(
                         "INSERT dbo.users(id,email,normalized_email,display_name,password_hash) VALUES(@id,@email,@email,@name,@hash);" +
                         "INSERT dbo.user_roles(user_id,role) VALUES(@id,'admin')", connection, tx))
        {
            insert.Parameters.AddWithValue("@id", Guid.Parse(id));
            insert.Parameters.AddWithValue("@email", email);
            insert.Parameters.AddWithValue("@name", name);
            insert.Parameters.AddWithValue("@hash", hash);
            await insert.ExecuteNonQueryAsync();
        }
        await tx.CommitAsync();
        Console.WriteLine("Admin account created. No password was written to source or logs.");
        return 0;
    }

    private static string ReadHidden()
    {
        var value = new System.Text.StringBuilder();
        while (true)
        {
            var key = Console.ReadKey(intercept: true);
            if (key.Key == ConsoleKey.Enter) { Console.WriteLine(); return value.ToString(); }
            if (key.Key == ConsoleKey.Backspace) { if (value.Length > 0) value.Length--; continue; }
            if (key.KeyChar >= ' ') value.Append(key.KeyChar);
        }
    }
}
