using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.EntityFrameworkCore;
using ProjectDesign.Api;
using ProjectDesign.Api.Academics;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Collaboration;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Middleware;
using ProjectDesign.Api.Platform;
using ProjectDesign.Api.Routes;
using ProjectDesign.Api.Scripts;
using ProjectDesign.Api.Shared;

// Port of backend/src/server.js + app.js. Same environment variables, routes and startup checks.
EnvFile.Load();
var config = AppConfig.Read();
PrivacyPolicy.Load(config.RepositoryRoot);

// Explicit CLI verbs (never run at server start): dotnet run -- db:migrate [--database NAME]
if (args.Length > 0 && args[0] == "db:migrate") return await Migrate.Run(config, args);

var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = args });
builder.Logging.ClearProviders();
builder.Logging.AddSimpleConsole(o => o.SingleLine = true);
builder.Logging.SetMinimumLevel(LogLevel.Warning);
builder.WebHost.ConfigureKestrel(kestrel =>
{
    kestrel.AddServerHeader = false;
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
app.MapFallback((HttpContext ctx) => ProblemDetails.Result(404, "Not Found"));

await app.StartAsync();
var address = app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()?.Addresses.FirstOrDefault();
Console.WriteLine("Project Design API: " + (address ?? "http://" + config.Host + ":" + config.Port));
await app.WaitForShutdownAsync();
return 0;
