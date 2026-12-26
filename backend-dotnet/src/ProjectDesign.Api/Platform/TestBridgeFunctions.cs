using System.Numerics;
using ProjectDesign.Api.Academics;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Surveys;
using ProjectDesign.Api.Collaboration;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Demo;
using ProjectDesign.Api.Files;
using ProjectDesign.Api.Lib;
using ProjectDesign.Api.Notifications;

namespace ProjectDesign.Api.Platform;

/// <summary>The .NET functions the black-box harness may call in place of the Node imports used by the tests.</summary>
public static class TestBridgeFunctions
{
    /// <summary>A nodemailer-like client object from the test process ({ sendMail, verify?, close? }).</summary>
    private sealed class JsMailClient(Obj client) : IMailClient
    {
        public async Task<Obj?> SendMail(Obj message)
        {
            if (client.Get("sendMail") is not JsCallback send) return null;
            try { return await send.Invoke(message) as Obj; }
            catch (JsCallbackError error)
            {
                // A nodemailer-style error thrown by the test's fake transport keeps its code and responseCode.
                throw new MailException(error.Message, error.Error.Str("code"), error.Error.Int("responseCode"), error);
            }
        }

        public async Task Verify()
        {
            if (client.Get("verify") is JsCallback verify) await verify.Invoke();
        }

        public void Close()
        {
            if (client.Get("close") is JsCallback close) close.Invoke().GetAwaiter().GetResult();
        }
    }

    /// <summary>Test callers pass a plain { id, roles } object instead of a signed-in request user.</summary>
    private static CurrentUser User(object? value)
    {
        var o = value as Obj ?? new Obj();
        return new CurrentUser
        {
            Id = o.Str("id") ?? "",
            Name = o.Str("name") ?? "",
            Email = o.Str("email") ?? "",
            Roles = o.Strings("roles"),
            Initials = "",
        };
    }

    private static object? Arg(List<object?> args, int index) => index < args.Count ? args[index] : Js.Undefined;

    public static void Register(Database db)
    {
        TestBridge.Register("expireDue", async args =>
        {
            var callback = Arg(args, 0) as JsCallback;
            var events = new List<Task>();
            var count = await CollaborationService.ExpireDue(db, callback is null ? null : poll => events.Add(callback.Invoke(poll)));
            await Task.WhenAll(events);
            return count;
        });
        TestBridge.Register("dueChatReminders", async _ => { await ChatService.DueChatReminders(db); return Js.Undefined; });
        TestBridge.Register("notifyProgressAlerts", async args =>
            await ProgressAlerts.NotifyProgressAlerts(db, (Arg(args, 0) as Obj)?.Str("groupId")));
        TestBridge.Register("attachmentAccess", async args =>
            await FileService.AttachmentAccess(db, User(Arg(args, 0)), Js.JsString(Arg(args, 1))));
        TestBridge.Register("deliverClaimedEmail", async args =>
        {
            await Mailer.DeliverClaimedEmail(db, (Obj)Arg(args, 0)!, (Obj)Arg(args, 1)!, new JsMailClient(Arg(args, 2) as Obj ?? new Obj()));
            return Js.Undefined;
        });
        // claimNextEmail(isolated): câu SQL của .NET chạy qua db.one giả của kiểm thử (bảng tạm trong transaction của test).
        TestBridge.Register("claimNextEmail", async args =>
        {
            var one = (Arg(args, 0) as Obj)?.Get("one") as JsCallback
                ?? throw new ArgumentException("claimNextEmail cần { one(sql, params) }.");
            return await Mailer.ClaimNextEmail((sql, parameters) => one.Invoke(sql, parameters));
        });
        TestBridge.Register("endOfLocalDay", args =>
            Task.FromResult<object?>(TaskQueries.EndOfLocalDay((DateTime)Arg(args, 0)!, Js.JsString(Arg(args, 1)))));
        TestBridge.Register("academicDue", async _ => { await AcademicService.AcademicDue(db); return Js.Undefined; });
        TestBridge.Register("decimal", args => Task.FromResult<object?>(AcademicService.Decimal(Arg(args, 0))));
        TestBridge.Register("decimalText", args => Task.FromResult<object?>(AcademicService.DecimalText((BigInteger)Arg(args, 0)!)));
        TestBridge.Register("rubricScore", args => Task.FromResult<object?>(
            AcademicService.RubricScore((List<object?>)Arg(args, 0)!, (List<object?>)Arg(args, 1)!)));
        TestBridge.Register("openRecovery", args =>
            Task.FromResult<object?>(Security.OpenRecovery(Js.JsString(Arg(args, 0)), Arg(args, 1) as string)));
        TestBridge.Register("passwordInput", args => Task.FromResult(Security.PasswordInput().Parse(Arg(args, 0))));
        TestBridge.Register("getUser", async args => (object?)await Repository.GetUser(db, Js.JsString(Arg(args, 0))));
        TestBridge.Register("notify", async args =>
        {
            await db.Transaction(tx => Repository.Notify(db, tx, Js.JsString(Arg(args, 0)), Js.JsString(Arg(args, 1)),
                Js.JsString(Arg(args, 2)), Arg(args, 3) as string, Arg(args, 4) as string));
            return Js.Undefined;
        });
        TestBridge.Register("hashPassword", async args => await Passwords.HashPassword(Js.JsString(Arg(args, 0))));
        TestBridge.Register("verifyPassword", async args =>
            await Passwords.VerifyPassword(Js.JsString(Arg(args, 0)), Arg(args, 1) as string));
        TestBridge.Register("normalizeAnswers", args => Task.FromResult<object?>(SurveyService.NormalizeAnswers(
            ((List<object?>)Arg(args, 0)!).Cast<Obj>(), Arg(args, 1) as Obj ?? new Obj())));
        TestBridge.Register("resolveMailConfig", async args => await MailSettings.ResolveMailConfig(db, Arg(args, 0) as Obj));
        TestBridge.Register("openMailPassword", args =>
            Task.FromResult<object?>(MailSettings.OpenMailPassword(Js.JsString(Arg(args, 0)), Arg(args, 1) as string)));
        TestBridge.Register("groupDefaults", _ => Task.FromResult<object?>(GroupConfiguration.Defaults()));
        TestBridge.Register("requestRecovery", async args =>
        {
            var options = Arg(args, 2) as Obj ?? new Obj();
            await Security.RequestRecovery(db, Js.JsString(Arg(args, 0)), Arg(args, 1) as string,
                capture: options.Get("capture") is true, allowedSampleRecipients: options.Strings("allowedSampleRecipients"));
            return Js.Undefined;
        });
        TestBridge.Register("notificationUrl", async args => (object?)await Navigation.NotificationUrl(
            db, Js.JsString(Arg(args, 0)), Arg(args, 1) as string, Arg(args, 2) as string ?? "",
            roles: (Arg(args, 3) as List<object?>)?.Select(Js.JsString).ToList(), roleHint: Arg(args, 4) as string));
        // Demo data helpers used by the black-box suite (seed only the Test database through the same guards).
        TestBridge.Register("seedDemo", async args => (object?)await DemoSeed.SeedDemo(db, Arg(args, 0) as Obj ?? new Obj()));
        TestBridge.Register("importStandardAccounts", async args =>
            (object?)await StandardImport.ImportStandardAccounts(db, Arg(args, 0) as Obj ?? new Obj()));
        TestBridge.Register("standardAccounts", _ =>
            Task.FromResult<object?>(StandardImport.StandardAccounts.Cast<object?>().ToList()));
        TestBridge.Register("buildDemoData", args =>
            Task.FromResult<object?>(DemoData.BuildDemoData(Arg(args, 0) as DateTime?, Arg(args, 1) as string)));
        TestBridge.Register("demoId", args =>
            Task.FromResult<object?>(DemoData.DemoId(Js.JsString(Arg(args, 0)), Arg(args, 1) as string)));
    }
}
