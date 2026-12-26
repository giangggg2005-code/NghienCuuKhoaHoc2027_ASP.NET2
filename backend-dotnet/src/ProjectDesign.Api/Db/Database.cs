using System.Collections.Concurrent;
using System.Data;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Db;

/// <summary>Result of one SQL batch (mirrors the mssql result object used by the Node backend).</summary>
public sealed class SqlResult
{
    public List<List<Obj>> Recordsets { get; } = [];
    public List<Obj> Recordset => Recordsets.Count > 0 ? Recordsets[0] : [];
    public List<int> RowsAffected { get; } = [];
    /// <summary>Rows affected by the first statement (JS <c>rowsAffected[0]</c>), 0 when none.</summary>
    public int Affected => RowsAffected.Count > 0 ? RowsAffected[0] : 0;
}

/// <summary>A SERIALIZABLE transaction owned by one EF Core DbContext; commands are serialized.</summary>
public sealed class Tx
{
    internal ProjectDesignDbContext Context { get; }
    internal IDbContextTransaction Transaction { get; }
    internal SemaphoreSlim Gate { get; } = new(1, 1);
    internal Tx(ProjectDesignDbContext context, IDbContextTransaction transaction)
    {
        Context = context;
        Transaction = transaction;
    }
}

/// <summary>
/// Data access port of backend/src/db/database.js on top of EF Core.
/// EF Core owns connections, pooling and transactions; the SQL text that the Node backend
/// already verified is executed unchanged through the context connection.
/// </summary>
public sealed class Database(IDbContextFactory<ProjectDesignDbContext> factory)
{
    private static readonly Regex GuidPattern = new(
        "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\z",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled);
    private static readonly Regex NamePattern = new("^[a-z][a-z0-9_]*\\z", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled);
    private static readonly ConcurrentDictionary<Type, PropertyInfo[]> PropertyCache = new();

    public IDbContextFactory<ProjectDesignDbContext> Factory => factory;

    public static bool IsGuid(string value) => GuidPattern.IsMatch(value);

    public async Task<SqlResult> Exec(string text, object? parameters = null, Tx? tx = null)
    {
        if (tx is not null)
        {
            await tx.Gate.WaitAsync();
            try
            {
                var connection = (SqlConnection)tx.Context.Database.GetDbConnection();
                return await Run(connection, (SqlTransaction)tx.Transaction.GetDbTransaction(), text, parameters);
            }
            finally { tx.Gate.Release(); }
        }
        await using var context = await factory.CreateDbContextAsync();
        await context.Database.OpenConnectionAsync();
        try
        {
            return await Run((SqlConnection)context.Database.GetDbConnection(), null, text, parameters);
        }
        finally { await context.Database.CloseConnectionAsync(); }
    }

    public async Task<List<Obj>> Rows(string text, object? parameters = null, Tx? tx = null) =>
        (await Exec(text, parameters, tx)).Recordset;

    public async Task<Obj?> One(string text, object? parameters = null, Tx? tx = null) =>
        (await Rows(text, parameters, tx)).FirstOrDefault();

    /// <summary>
    /// SERIALIZABLE transaction. Khi SQL Server chọn giao dịch làm nạn nhân deadlock (1205), mọi thay đổi đã
    /// được rollback nên chạy lại toàn bộ là an toàn; thử lại tối đa 2 lần rồi mới trả lỗi như cũ.
    /// </summary>
    public async Task<T> Transaction<T>(Func<Tx, Task<T>> work)
    {
        for (var attempt = 0; ; attempt++)
        {
            try { return await TransactionOnce(work); }
            catch (SqlException error) when (error.Number == 1205 && attempt < 2)
            {
                await Task.Delay(Random.Shared.Next(20, 80) * (attempt + 1));
            }
        }
    }

    private async Task<T> TransactionOnce<T>(Func<Tx, Task<T>> work)
    {
        await using var context = await factory.CreateDbContextAsync();
        await using var transaction = await context.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var tx = new Tx(context, transaction);
        try
        {
            var result = await work(tx);
            await transaction.CommitAsync();
            return result;
        }
        catch
        {
            try { await transaction.RollbackAsync(); }
            catch { /* The server may already have rolled back. */ }
            throw;
        }
    }

    public Task Transaction(Func<Tx, Task> work) =>
        Transaction<object?>(async tx => { await work(tx); return null; });

    private static async Task<SqlResult> Run(SqlConnection connection, SqlTransaction? transaction, string text, object? parameters)
    {
        await using var command = connection.CreateCommand();
        command.CommandText = text;
        command.CommandTimeout = 15;
        command.Transaction = transaction;
        foreach (var (name, value) in Enumerate(parameters))
        {
            if (!Regex.IsMatch(text, "@" + Regex.Escape(name) + "(?![a-z0-9_])", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant))
                continue;
            if (!NamePattern.IsMatch(name)) throw new InvalidOperationException("Invalid SQL parameter name.");
            command.Parameters.Add(Parameter(name, value));
        }
        var result = new SqlResult();
        void Completed(object sender, StatementCompletedEventArgs e) => result.RowsAffected.Add(e.RecordCount);
        command.StatementCompleted += Completed;
        await using var reader = await command.ExecuteReaderAsync();
        do
        {
            if (reader.FieldCount == 0) continue;
            var rows = new List<Obj>();
            var names = Enumerable.Range(0, reader.FieldCount).Select(reader.GetName).ToArray();
            while (await reader.ReadAsync())
            {
                var row = new Obj();
                for (var i = 0; i < names.Length; i++)
                {
                    var value = Convert(reader.IsDBNull(i) ? null : reader.GetValue(i));
                    if (!row.TryGetValue(names[i], out var existing)) row[names[i]] = value;
                    else if (existing is DuplicateColumn duplicate) duplicate.Add(value);
                    else row[names[i]] = new DuplicateColumn { existing, value };
                }
                rows.Add(row);
            }
            result.Recordsets.Add(rows);
        } while (await reader.NextResultAsync());
        return result;
    }

    /// <summary>mssql returns an array when one batch selects the same column name twice.</summary>
    private sealed class DuplicateColumn : List<object?>;

    private static object? Convert(object? value) => value switch
    {
        null => null,
        Guid g => g.ToString("D"),
        string s => GuidPattern.IsMatch(s) ? s.ToLowerInvariant() : s,
        DateTime dt => DateTime.SpecifyKind(dt, DateTimeKind.Utc),
        DateTimeOffset dto => dto.UtcDateTime,
        TimeSpan ts => DateTime.SpecifyKind(DateTime.UnixEpoch + ts, DateTimeKind.Utc),
        decimal m => (double)m,
        float f => (double)f,
        short s => (int)s,
        byte b => (int)b,
        _ => value,
    };

    private static IEnumerable<(string Name, object? Value)> Enumerate(object? parameters)
    {
        switch (parameters)
        {
            case null:
                yield break;
            case IEnumerable<KeyValuePair<string, object?>> pairs:
                foreach (var (key, value) in pairs) yield return (key, value);
                yield break;
            default:
                var props = PropertyCache.GetOrAdd(parameters.GetType(), t => t.GetProperties(BindingFlags.Public | BindingFlags.Instance));
                foreach (var p in props) yield return (p.Name, p.GetValue(parameters));
                yield break;
        }
    }

    /// <summary>Same type inference as the Node helper so SQL sees identical parameter types.</summary>
    private static SqlParameter Parameter(string name, object? value)
    {
        var p = new SqlParameter { ParameterName = "@" + name };
        switch (value)
        {
            case null or JsUndefined:
                p.SqlDbType = SqlDbType.NVarChar; p.Size = 4000; p.Value = DBNull.Value; break;
            case DateTime dt:
                p.SqlDbType = SqlDbType.DateTime2;
                p.Value = dt.Kind == DateTimeKind.Local ? dt.ToUniversalTime() : dt;
                break;
            case DateTimeOffset dto:
                p.SqlDbType = SqlDbType.DateTime2; p.Value = dto.UtcDateTime; break;
            case bool b:
                p.SqlDbType = SqlDbType.Bit; p.Value = b; break;
            case int or long or short or byte:
                Integer(p, System.Convert.ToInt64(value)); break;
            case double or float:
                var d = System.Convert.ToDouble(value);
                if (double.IsFinite(d) && Math.Floor(d) == d && Math.Abs(d) < 9.2e18) Integer(p, (long)d);
                else { p.SqlDbType = SqlDbType.Float; p.Value = d; }
                break;
            case decimal m:
                if (decimal.Truncate(m) == m && Math.Abs(m) < 9_000_000_000_000_000_000m) Integer(p, (long)m);
                else { p.SqlDbType = SqlDbType.Decimal; p.Precision = 38; p.Scale = (byte)Math.Min(18, (int)m.Scale); p.Value = m; }
                break;
            case byte[] bytes:
                p.SqlDbType = SqlDbType.VarBinary; p.Size = -1; p.Value = bytes; break;
            case Guid g:
                p.SqlDbType = SqlDbType.UniqueIdentifier; p.Value = g; break;
            case string s when GuidPattern.IsMatch(s):
                p.SqlDbType = SqlDbType.UniqueIdentifier; p.Value = Guid.Parse(s); break;
            case string s:
                p.SqlDbType = SqlDbType.NVarChar; p.Size = s.Length > 3500 ? -1 : 4000; p.Value = s; break;
            default:
                throw new InvalidOperationException("Unsupported SQL parameter type: " + value.GetType().Name);
        }
        return p;
    }

    private static void Integer(SqlParameter p, long value)
    {
        if (Math.Abs((decimal)value) > 2147483647m) { p.SqlDbType = SqlDbType.BigInt; p.Value = value; }
        else { p.SqlDbType = SqlDbType.Int; p.Value = (int)value; }
    }

    /// <summary>hashKey(): lowercase hex SHA-256 of the UTF-8 text.</summary>
    public static string HashKey(string value) =>
        System.Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(value)));
}
