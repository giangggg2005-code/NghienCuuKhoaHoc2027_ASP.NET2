using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;

namespace ProjectDesign.Api.Scripts;

/// <summary>
/// Port of backend/scripts/migrate.js. Applies the versioned SQL files in backend-dotnet/migrations (the single
/// source for both backends) with the same checksum table, so either runner recognises the other's work.
/// </summary>
public static class Migrate
{
    private static readonly string[] Approved = ["ProjectDesign2027_Dev", "ProjectDesign2027_Test"];

    public static async Task<int> Run(AppConfig config, string[] args)
    {
        var index = Array.IndexOf(args, "--database");
        var name = index >= 0 && index + 1 < args.Length ? args[index + 1] : config.Database.Name;
        if (!Approved.Contains(name))
            throw new InvalidOperationException("Migration target must be the approved dev/test database.");

        await using (var master = new SqlConnection(config.Database.ConnectionString("master")))
        {
            await master.OpenAsync();
            await using var find = new SqlCommand("SELECT name FROM sys.databases WHERE name=@name", master);
            find.Parameters.AddWithValue("@name", name);
            if (await find.ExecuteScalarAsync() is null)
            {
                await using var create = new SqlCommand("CREATE DATABASE [" + name + "]", master);
                await create.ExecuteNonQueryAsync();
            }
        }

        var directory = Path.Combine(config.RepositoryRoot, "backend-dotnet", "migrations");
        await using var connection = new SqlConnection(config.Database.ConnectionString(name));
        await connection.OpenAsync();
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        try
        {
            async Task<object?> Scalar(string sql, params (string, object)[] parameters)
            {
                await using var command = new SqlCommand(sql, connection, tx) { CommandTimeout = 300 };
                foreach (var (key, value) in parameters) command.Parameters.AddWithValue(key, value);
                var result = await command.ExecuteScalarAsync();
                return result is DBNull ? null : result;
            }
            async Task Execute(string sql, params (string, object)[] parameters)
            {
                await using var command = new SqlCommand(sql, connection, tx) { CommandTimeout = 300 };
                foreach (var (key, value) in parameters) command.Parameters.AddWithValue(key, value);
                await command.ExecuteNonQueryAsync();
            }

            await Execute("EXEC sys.sp_getapplock @Resource=N'ProjectDesignSchema',@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000");
            if (await Scalar("SELECT OBJECT_ID(N'dbo.schema_migrations') AS id") is null)
            {
                var existing = Convert.ToInt32(await Scalar("SELECT COUNT(*) AS count FROM sys.tables WHERE is_ms_shipped=0"));
                if (existing > 0)
                    throw new InvalidOperationException("Refusing to migrate a database with an unrecognized existing schema.");
                await Execute("CREATE TABLE dbo.schema_migrations(name nvarchar(180) NOT NULL PRIMARY KEY,checksum nvarchar(64) NOT NULL,applied_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME())");
            }
            foreach (var path in Directory.GetFiles(directory)
                         .Where(p => Regex.IsMatch(Path.GetFileName(p), @"^[0-9]+_.+\.sql\z"))
                         .OrderBy(p => Path.GetFileName(p), StringComparer.Ordinal))
            {
                var file = Path.GetFileName(path);
                var text = await File.ReadAllTextAsync(path, Encoding.UTF8);
                var checksum = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(text.Replace("\r\n", "\n"))));
                var applied = await Scalar("SELECT checksum FROM dbo.schema_migrations WHERE name=@name", ("@name", file)) as string;
                if (applied is not null)
                {
                    if (applied != checksum) throw new InvalidOperationException("An applied migration was modified: " + file);
                    continue;
                }
                await Execute(text);
                await Execute("INSERT dbo.schema_migrations(name,checksum) VALUES(@name,@checksum)", ("@name", file), ("@checksum", checksum));
                Console.WriteLine("Applied " + file + " to " + name);
            }
            await tx.CommitAsync();
        }
        catch
        {
            try { await tx.RollbackAsync(); } catch { /* already rolled back */ }
            throw;
        }
        return 0;
    }
}
