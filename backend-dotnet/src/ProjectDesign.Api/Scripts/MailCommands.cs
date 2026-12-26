using ProjectDesign.Api.Lib;
using ProjectDesign.Api.Notifications;
using static ProjectDesign.Api.Scripts.ScriptSupport;

namespace ProjectDesign.Api.Scripts;

/// <summary>
/// Ports of backend/scripts/test-mail.js, configure-gmail.js and verify-mail.js (verbs mail:test, mail:configure,
/// mail:verify). They use the configured database (DB_NAME), like the Node scripts.
/// </summary>
public static class MailCommands
{
    /// <summary>
    /// mail:test --to EMAIL [--to EMAIL ...] [--capture] [--allow-real]
    /// Real delivery needs --allow-real; capture mode only reaches the loopback capture server.
    /// </summary>
    public static async Task<int> TestMail(AppConfig config, string[] args)
    {
        UseUtf8Console();
        var values = ParseArgs(args.Skip(1),
            ("to", Kind.MultipleString),
            ("allow-real", Kind.Boolean),
            ("capture", Kind.Boolean));
        var recipients = (List<object?>)Z.Array(Z.Email()).Min(1).Max(5)
            .Parse(values.Has("to") ? values.Get("to") : Js.Undefined)!;
        var db = Connect(config);
        var settings = values.Truthy("capture")
            ? MailConfig.Read().With(("mode", "capture"))
            : await MailSettings.ResolveMailConfig(db);
        if (settings.Get("mode") is not "capture" && !values.Truthy("allow-real"))
            throw new InvalidOperationException("Real delivery requires explicit --allow-real and an authorized recipient");
        var exitCode = 0;
        foreach (var to in recipients.Select(Js.JsString))
        {
            var r = await MailSettings.SendTestMail(db, to, config: settings);
            Console.WriteLine(Js.Stringify(new Obj
            {
                ["mode"] = Raw(r, "mode"),
                ["to"] = Raw(r, "to"),
                ["sent"] = Raw(r, "sent"),
                ["message"] = Raw(r, "message"),
                ["actualInboxVerified"] = false,
            }));
            if (!r.Truthy("sent")) exitCode = 1;
        }
        return exitCode;
    }

    /// <summary>
    /// mail:configure [--enabled] [--stdin]: stores Gmail SMTP settings (password encrypted) in dbo.mail_settings,
    /// only for the approved local databases. With --stdin a JSON object
    /// { user, appPassword, senderName, publicOrigin, sampleRecipients } is read from standard input.
    /// </summary>
    public static async Task<int> ConfigureGmail(AppConfig config, string[] args)
    {
        UseUtf8Console();
        var values = ParseArgs(args.Skip(1), ("stdin", Kind.Boolean), ("enabled", Kind.Boolean));
        if (config.Database.Name is not ("ProjectDesign2027_Dev" or "ProjectDesign2027_Test") || config.Production)
            throw new InvalidOperationException("Use the authenticated settings page outside the approved local database");
        var input = new Obj();
        if (values.Truthy("stdin"))
        {
            var raw = new System.Text.StringBuilder();
            var buffer = new char[4096];
            using var stdin = new StreamReader(Console.OpenStandardInput(), new System.Text.UTF8Encoding(false));
            int read;
            while ((read = await stdin.ReadAsync(buffer)) > 0)
            {
                raw.Append(buffer, 0, read);
                if (raw.Length > 16384) throw new InvalidOperationException("Configuration input too large");
            }
            // PORT-NOTE: JSON.parse of a non-object (e.g. a number) gives no properties in Node; treated the same here.
            input = Js.Parse(raw.ToString()) as Obj ?? new Obj();
        }
        var env = MailConfig.Read();
        var db = Connect(config);
        var current = await db.One(
            "SELECT version,sender_name,public_origin,sample_recipients_json FROM dbo.mail_settings WHERE id=1");
        object? Or(object? value, Func<object?> fallback) => value is null or JsUndefined ? fallback() : value;
        var p = MailSettings.SettingsInput.ParseObj(new Obj
        {
            ["mode"] = "smtp",
            ["enabled"] = values.Truthy("enabled"),
            ["user"] = Or(input.Get("user"), () => Raw(env, "user")),
            ["appPassword"] = Or(input.Get("appPassword"), () => Raw(env, "password")),
            ["senderName"] = Or(input.Get("senderName"), () => Or(current?.Get("sender_name"), () => "Project Design UEF")),
            ["publicOrigin"] = Or(input.Get("publicOrigin"), () => Or(current?.Get("public_origin"), () => Raw(env, "publicOrigin"))),
            ["sampleRecipients"] = Or(input.Get("sampleRecipients"), () =>
                current is not null ? Js.Parse(current.Str("sample_recipients_json")!) : new List<object?>()),
            ["version"] = Or(current?.Get("version"), () => 0),
            ["administratorPassword"] = "local",
        });
        var result = await MailSettings.SaveMailSettings(db, p, local: true, secret: config.SessionSecret);
        Console.WriteLine(Js.Stringify(new Obj
        {
            ["mode"] = Raw(result, "mode"),
            ["user"] = Raw(result, "user"),
            ["hasPassword"] = Raw(result, "hasPassword"),
            ["enabled"] = Raw(result, "enabled"),
            ["version"] = Raw(result, "version"),
            ["secretStoredEncrypted"] = true,
        }));
        return 0;
    }

    /// <summary>mail:verify: connects/authenticates with the stored (or env) mail settings; sends nothing.</summary>
    public static async Task<int> VerifyMail(AppConfig config)
    {
        UseUtf8Console();
        var db = Connect(config);
        var result = await MailSettings.VerifyMailSettings(db);
        Console.WriteLine(Js.Stringify(result));
        return result.Truthy("verified") ? 0 : 1;
    }

    /// <summary>A property read that keeps JavaScript undefined (missing key) apart from null.</summary>
    private static object? Raw(Obj source, string key) => source.TryGetValue(key, out var value) ? value : Js.Undefined;
}
