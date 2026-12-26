using ProjectDesign.Api.Demo;
using ProjectDesign.Api.Lib;
using static ProjectDesign.Api.Scripts.ScriptSupport;

namespace ProjectDesign.Api.Scripts;

/// <summary>
/// Port of backend/scripts/refresh-business-labels.js (verb demo:refresh-labels): replaces old sample labels only
/// where the stored value still equals the planned previous value.
/// dotnet run --project backend-dotnet/src/ProjectDesign.Api -- demo:refresh-labels --database ProjectDesign2027_Test [--allow-dev]
/// </summary>
public static class RefreshBusinessLabels
{
    private const string Resource = "ProjectDesign.Api.Demo.label-updates.json";

    /// <summary>The label manifest (Demo/label-updates.json, embedded in the assembly).</summary>
    public static List<Obj> LabelPlan()
    {
        using var stream = typeof(RefreshBusinessLabels).Assembly.GetManifestResourceStream(Resource)
            ?? throw new InvalidOperationException("Missing embedded label manifest.");
        using var reader = new StreamReader(stream);
        return ((List<object?>)Js.Parse(reader.ReadToEnd())!).Cast<Obj>().ToList();
    }

    public static async Task<int> Run(AppConfig config, string[] args)
    {
        UseUtf8Console();
        var values = ParseArgs(args.Skip(1), ("database", Kind.String), ("allow-dev", Kind.Boolean));
        var databaseName = values.Str("database");
        var allowDev = values.Truthy("allow-dev");
        DemoSeed.AssertDemoTarget(databaseName, databaseName, allowDev, config.Production);
        var plan = LabelPlan();
        var db = Connect(config, databaseName);
        var actual = await db.One("SELECT DB_NAME() name");
        DemoSeed.AssertDemoTarget(databaseName, actual?.Str("name"), allowDev, config.Production);
        var changed = 0;
        await db.Transaction(async tx =>
        {
            foreach (var p in plan)
            {
                foreach (var identifier in new[] { p.Get("table"), p.Get("key"), p.Get("column") })
                    if (!Js.Re("^[a-z_]+$").IsMatch(Js.JsString(identifier)))
                        throw new InvalidOperationException("Invalid label manifest");
                var result = await db.One(
                    "UPDATE dbo." + p.Str("table") + " SET " + p.Str("column") + "=@value WHERE " + p.Str("key") +
                    "=@id AND " + p.Str("column") + "=@previous" +
                    (p.Truthy("targetId") ? " AND target_id=@targetId" : "") +
                    ";SELECT @@ROWCOUNT AS changed",
                    p, tx);
                var count = result?.Int("changed") ?? 0;
                changed += count;
                if (count != 0)
                    await Repository.Audit(db, tx, null, "labels.refresh", p.Str("table")!, p.Get("id"), new Obj
                    {
                        ["column"] = p.Get("column"),
                        ["count"] = count,
                    });
            }
        });
        Console.WriteLine(Js.Stringify(new Obj
        {
            ["database"] = actual?.Get("name"),
            ["labelsUpdated"] = changed,
            ["planned"] = plan.Count,
        }));
        return 0;
    }
}
