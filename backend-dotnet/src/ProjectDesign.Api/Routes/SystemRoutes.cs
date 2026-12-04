using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Routes;

/// <summary>Port of backend/src/routes/system.routes.js.</summary>
public static class SystemRoutes
{
    public static void Map(IEndpointRouteBuilder app, bool databaseConfigured)
    {
        app.MapGet("/api/v1/system/status", () => Http.Json(new Obj
        {
            ["service"] = "ProjectDesign.Api",
            ["stage"] = databaseConfigured ? "enhancement" : "foundation",
            ["authenticationConfigured"] = databaseConfigured,
            ["databaseConfigured"] = databaseConfigured,
        }));
    }
}
