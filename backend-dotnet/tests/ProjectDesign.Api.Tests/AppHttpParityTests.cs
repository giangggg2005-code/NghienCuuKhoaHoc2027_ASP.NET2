using System.Collections;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc.Testing;

namespace ProjectDesign.Api.Tests;

/// <summary>
/// Runs Program.cs in-process (TestServer) with the database disabled, the way app.test.js runs
/// createApp({ allowedOrigins: ["http://127.0.0.1:5173"] }) without a database.
/// Program reads its configuration from process environment variables, so the fixture pins them
/// (and points PD_ENV_FILE at an empty file so backend-dotnet/.env is not loaded), then restores the
/// environment afterwards. The collection is not run in parallel with other tests for that reason.
/// </summary>
public sealed class ApiWithoutDatabaseFixture : IAsyncLifetime
{
    private readonly Dictionary<string, string?> saved = new(StringComparer.OrdinalIgnoreCase);
    private string? emptyEnvFile;
    private WebApplicationFactory<Program>? factory;

    public HttpClient Client { get; private set; } = null!;

    public Task InitializeAsync()
    {
        foreach (DictionaryEntry entry in Environment.GetEnvironmentVariables())
            saved[(string)entry.Key] = (string?)entry.Value;
        emptyEnvFile = Path.Combine(Path.GetTempPath(), "pd-app-test-" + Guid.NewGuid().ToString("N") + ".env");
        File.WriteAllText(emptyEnvFile, "");
        Environment.SetEnvironmentVariable("PD_ENV_FILE", emptyEnvFile);
        Environment.SetEnvironmentVariable("DB_ENABLED", "false");
        Environment.SetEnvironmentVariable("CORS_ALLOWED_ORIGINS", "http://127.0.0.1:5173");
        Environment.SetEnvironmentVariable("NODE_ENV", null);
        Environment.SetEnvironmentVariable("PD_TEST_BRIDGE_TOKEN", null);
        Environment.SetEnvironmentVariable("HOST", "127.0.0.1");
        Environment.SetEnvironmentVariable("PORT", "0");
        factory = new WebApplicationFactory<Program>();
        Client = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });
        return Task.CompletedTask;
    }

    public async Task DisposeAsync()
    {
        Client?.Dispose();
        if (factory is not null) await factory.DisposeAsync();
        foreach (DictionaryEntry entry in Environment.GetEnvironmentVariables())
            if (!saved.ContainsKey((string)entry.Key)) Environment.SetEnvironmentVariable((string)entry.Key, null);
        foreach (var (key, value) in saved)
            if (Environment.GetEnvironmentVariable(key) != value) Environment.SetEnvironmentVariable(key, value);
        if (emptyEnvFile is not null) File.Delete(emptyEnvFile);
    }
}

[CollectionDefinition(Name, DisableParallelization = true)]
public sealed class ApiWithoutDatabaseCollection : ICollectionFixture<ApiWithoutDatabaseFixture>
{
    public const string Name = "API without database";
}

/// <summary>Port of backend/test/app.test.js.</summary>
[Collection(ApiWithoutDatabaseCollection.Name)]
public class AppHttpParityTests(ApiWithoutDatabaseFixture fixture)
{
    private HttpClient Client => fixture.Client;

    private static string? Header(HttpResponseMessage response, string name) =>
        response.Headers.TryGetValues(name, out var values) || response.Content.Headers.TryGetValues(name, out values)
            ? string.Join(",", values)
            : null;

    private static HttpRequestMessage Preflight(string origin)
    {
        var request = new HttpRequestMessage(HttpMethod.Options, "/api/v1/system/status");
        request.Headers.TryAddWithoutValidation("Origin", origin);
        request.Headers.TryAddWithoutValidation("Access-Control-Request-Method", "GET");
        return request;
    }

    [Fact]
    public async Task Health_reports_process_availability()
    {
        var response = await Client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Healthy", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Status_preserves_the_frontend_integration_contract()
    {
        var response = await Client.GetAsync("/api/v1/system/status");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement;
        Assert.Equal(
            ["service", "stage", "authenticationConfigured", "databaseConfigured"],
            body.EnumerateObject().Select(p => p.Name).ToArray());
        Assert.Equal("ProjectDesign.Api", body.GetProperty("service").GetString());
        Assert.Equal("foundation", body.GetProperty("stage").GetString());
        Assert.False(body.GetProperty("authenticationConfigured").GetBoolean());
        Assert.False(body.GetProperty("databaseConfigured").GetBoolean());
        Assert.Null(Header(response, "x-powered-by"));
    }

    [Fact]
    public async Task Unimplemented_identity_returns_ProblemDetails_without_mock_user_data()
    {
        var response = await Client.GetAsync("/api/v1/me");
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Contains("application/problem+json", Header(response, "content-type"));
        var problem = JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement;
        Assert.Equal(404, problem.GetProperty("status").GetInt32());
        var traceId = problem.GetProperty("traceId").GetString()!;
        Assert.Matches(new Regex("^[a-f0-9-]{36}$"), traceId);
        Assert.Equal(traceId, Header(response, "x-request-id"));
        Assert.False(problem.TryGetProperty("stackTrace", out _));
    }

    [Fact]
    public async Task Malformed_JSON_never_echoes_submitted_values_or_parser_exceptions()
    {
        var response = await Client.PostAsync("/api/v1/system/status",
            new StringContent("{\"private\":\"DO_NOT_ECHO\",", Encoding.UTF8, "application/json"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.Equal("Invalid JSON", JsonDocument.Parse(body).RootElement.GetProperty("title").GetString());
        Assert.DoesNotContain("DO_NOT_ECHO", body);
        Assert.DoesNotContain("SyntaxError", body);
        // .NET counterpart of the JS parser exception name.
        Assert.DoesNotContain("Exception", body);
    }

    [Fact]
    public async Task Oversized_JSON_is_rejected_with_a_safe_error()
    {
        var payload = JsonSerializer.Serialize(new { value = new string('x', 1024 * 1024) });
        var response = await Client.PostAsync("/api/v1/system/status",
            new StringContent(payload, Encoding.UTF8, "application/json"));
        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, response.StatusCode);
        var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement;
        Assert.Equal(413, body.GetProperty("status").GetInt32());
    }

    [Fact]
    public async Task Development_origin_is_allowed_without_credentials()
    {
        var response = await Client.SendAsync(Preflight("http://127.0.0.1:5173"));
        Assert.Equal("http://127.0.0.1:5173", Header(response, "access-control-allow-origin"));
        Assert.Null(Header(response, "access-control-allow-credentials"));
    }

    [Fact]
    public async Task Untrusted_origin_receives_no_CORS_access()
    {
        var response = await Client.SendAsync(Preflight("https://untrusted.invalid"));
        Assert.Null(Header(response, "access-control-allow-origin"));
    }

    [Fact]
    public void Production_defaults_to_a_closed_CORS_policy_and_invalid_ports_fail_early()
    {
        static Func<string, string?> Env(params (string Key, string Value)[] values) =>
            key => values.FirstOrDefault(v => v.Key == key).Value;
        Assert.Empty(AppConfig.Read(Env(("NODE_ENV", "production"))).AllowedOrigins);
        Assert.Equal("127.0.0.1", AppConfig.Read(Env()).Host);
        var error = Assert.ThrowsAny<Exception>(() => AppConfig.Read(Env(("PORT", "not-a-port"))));
        Assert.Contains("PORT", error.Message);
    }
}
