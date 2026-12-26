using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.EntityFrameworkCore;
using ProjectDesign.Api;
using ProjectDesign.Api.Academics;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Collaboration;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Jobs;
using ProjectDesign.Api.Lib;
using ProjectDesign.Api.Notifications;
using ProjectDesign.Api.Middleware;
using ProjectDesign.Api.Platform;
using ProjectDesign.Api.Routes;
using ProjectDesign.Api.Scripts;
using ProjectDesign.Api.Shared;

// Port of backend/src/server.js + app.js. Same environment variables, routes and startup checks.
EnvFile.Load();
// CLI verbs that must work before the configuration is complete (they never read AppConfig, like the Node scripts).
if (args.Length > 0 && args[0] == "db:configure") return await ConfigureLocal.Run();
if (args.Length > 0 && args[0] == "mail:capture") return await CaptureMail.Run(args);
var config = AppConfig.Read();
PrivacyPolicy.Load(config.RepositoryRoot);

// Explicit CLI verbs (never run at server start): dotnet run -- db:migrate [--database NAME]
if (args.Length > 0 && args[0] == "db:migrate") return await Migrate.Run(config, args);
if (args.Length > 0 && args[0] == "admin:create") return await CreateAdmin.Run(config);
// Explicit sample-data and mail tooling (ports of backend/scripts/*.js); never run at server start.
if (args.Length > 0 && args[0] == "demo:seed") return await SeedDemoCommand.Run(config, args);
if (args.Length > 0 && args[0] == "demo:accounts") return await ImportStandardAccountsCommand.Run(config, args);
if (args.Length > 0 && args[0] == "demo:refresh-labels") return await RefreshBusinessLabels.Run(config, args);
if (args.Length > 0 && args[0] == "mail:test") return await MailCommands.TestMail(config, args);
if (args.Length > 0 && args[0] == "mail:configure") return await MailCommands.ConfigureGmail(config, args);
if (args.Length > 0 && args[0] == "mail:verify") return await MailCommands.VerifyMail(config);

var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = args });
builder.Logging.ClearProviders();
builder.Logging.AddSimpleConsole(o => o.SingleLine = true);
builder.Logging.SetMinimumLevel(LogLevel.Warning);
builder.WebHost.ConfigureKestrel(kestrel =>
{
    kestrel.AddServerHeader = false;
    // Node's HTTP parser accepts any byte in header values (read as latin1); Kestrel would answer 400 instead.
    kestrel.RequestHeaderEncodingSelector = _ => System.Text.Encoding.Latin1;
    kestrel.Limits.MaxRequestBodySize = null; // each route enforces its own limit (JSON 1 MB, uploads 50 MB)
});
builder.WebHost.UseUrls("http://" + config.Host + ":" + config.Port);
builder.Services.AddSingleton(config);

var databaseEnabled = config.Database.Enabled;
if (databaseEnabled)
{
    builder.Services.AddPooledDbContextFactory<ProjectDesignDbContext>(options =>
        options.UseSqlServer(config.Database.ConnectionString()));
    builder.Services.AddSingleton<Database>();
    builder.Services.AddSingleton<SessionManager>();
    builder.Services.AddSingleton<Realtime>();
    builder.Services.AddSingleton<RealtimeEvents>(services => services.GetRequiredService<Realtime>());
}

var app = builder.Build();
Database? database = databaseEnabled ? app.Services.GetRequiredService<Database>() : null;
if (database is not null)
{
    var schema = await database.One("SELECT OBJECT_ID(N'dbo.schema_migrations') AS id");
    if (schema?.Get("id") is null)
        throw new InvalidOperationException("Run database migrations before starting the application.");
}

app.Use(RequestPipeline.RequestContext);
app.Use(ProblemDetails.Handle);
app.Use(next => RequestPipeline.Cors(next, config.AllowedOrigins, databaseEnabled));
if (database is not null)
{
    // attachRealtime(server, sessionMiddleware, db, config): Socket.IO owns /socket.io/ before the API pipeline.
    var realtime = app.Services.GetRequiredService<Realtime>();
    app.UseWebSockets();
    app.Use(async (ctx, next) =>
    {
        if (ctx.Request.Path.StartsWithSegments("/socket.io")) await realtime.Io.HandleRequest(ctx);
        else await next(ctx);
    });
    app.Lifetime.ApplicationStopping.Register(() => realtime.Io.Close().GetAwaiter().GetResult());
}
app.Use(RequestPipeline.JsonBody);
app.Use(RequestPipeline.HeadAsGet);
if (database is not null)
{
    var sessions = app.Services.GetRequiredService<SessionManager>();
    app.UseWhen(
        ctx => ctx.Request.Path.StartsWithSegments("/api/v1") && !ctx.Request.Path.StartsWithSegments("/api/v1/system"),
        branch => branch.Use(sessions.Middleware));
    app.Use(ClassAliases.Rewrite);
}
app.UseRouting();

app.MapGet("/health", () => Results.Text("Healthy", "text/plain; charset=utf-8"));
SystemRoutes.Map(app, databaseEnabled);
if (database is not null)
    PlatformRouter.Map(app, database, config, app.Services.GetRequiredService<SessionManager>());
TestBridge.Map(app, config); // only with PD_TEST_BRIDGE_TOKEN on ProjectDesign2027_Test outside production
app.MapFallback((HttpContext ctx) => ProblemDetails.Result(404, "Not Found"));

// server.js: background jobs and the mail worker run only outside the Test database.
Scheduler? scheduler = null;
if (database is not null && config.Database.Name != "ProjectDesign2027_Test")
{
    var events = app.Services.GetRequiredService<RealtimeEvents>();
    scheduler = Scheduler.StartScheduler(database, onPollClosed: poll =>
        events.Group(poll.Str("groupId")!, "poll:changed", new Obj { ["id"] = poll.Get("id") }));
    app.Lifetime.ApplicationStopping.Register(scheduler.Stop);
    var mailer = Mailer.StartMailer(database);
    app.Lifetime.ApplicationStopping.Register(mailer.Stop);
}
if (scheduler is not null) await scheduler.Ready;

await app.StartAsync();
var address = app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()?.Addresses.FirstOrDefault();
Console.WriteLine("Project Design API: " + (address ?? "http://" + config.Host + ":" + config.Port));
await app.WaitForShutdownAsync();
return 0;
