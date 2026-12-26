using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Platform;

/// <summary>Port of backend/src/platform/overview-reports.js (GET /overview/reports).</summary>
public static class OverviewReports
{
    private static readonly Schema QuerySchema =
        Z.Object(("days", Z.Enum("7", "30", "90").Default("30"))).Strict();

    private sealed record Definition(string Key, string Label, string Unit, string Table, string Date, string Where, string Path);

    // Only daily aggregate counts leave this endpoint. No survey answers or unpublished grades.
    public static void OverviewReportRoutes(RouteGroupBuilder router, Database db)
    {
        router.MapGet("/overview/reports", async Task<IResult> (HttpContext ctx) =>
        {
            var days = QuerySchema.ParseObj(ctx.Query()).Str("days")!;
            var span = (int)Js.Number(days);
            var asOf = Js.Now();
            // Calendar days in Asia/Ho_Chi_Minh, converted back to UTC for indexed date predicates.
            var today = Js.DateIso(asOf.AddMilliseconds(7 * 3600000))[..10];
            var end = Js.ParseDate(today + "T00:00:00+07:00")!.Value.AddMilliseconds(86400000);
            var start = end.AddMilliseconds(-span * 86400000L);
            var previousStart = start.AddMilliseconds(-span * 86400000L);
            const string academicScope =
                "EXISTS(SELECT 1 FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id WHERE g.id=x.group_id AND c.deleted_at IS NULL AND ((@teacher=1 AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=c.id AND e.user_id=@userId AND e.role='lecturer' AND e.active=1)) OR (@student=1 AND EXISTS(SELECT 1 FROM dbo.group_members m JOIN dbo.enrollments e ON e.course_id=m.course_id AND e.user_id=m.user_id AND e.role='student' AND e.active=1 WHERE m.group_id=g.id AND m.user_id=@userId AND (m.active=1 OR (g.status='Archived' AND m.course_end_member=1))))))";
            var user = ctx.CurrentUser();
            var role = user.ActiveRole ?? user.Roles.FirstOrDefault();
            List<Definition> definitions;
            if (role == "admin")
                definitions =
                [
                    new Definition(
                        Key: "accounts",
                        Label: "Tài khoản tạo mới",
                        Unit: "tài khoản",
                        Table: "users",
                        Date: "created_at",
                        Where: "1=1",
                        Path: "/lam-viec/quan-tri"),
                    new Definition(
                        Key: "subjects",
                        Label: "Học phần tạo mới",
                        Unit: "học phần",
                        Table: "academic_subjects",
                        Date: "created_at",
                        Where: "x.deleted_at IS NULL",
                        Path: "/lam-viec/quan-tri-hoc-vu?tab=subjects"),
                    new Definition(
                        Key: "courses",
                        Label: "Lớp học phần tạo mới",
                        Unit: "lớp học phần",
                        Table: "courses",
                        Date: "created_at",
                        Where: "x.deleted_at IS NULL",
                        Path: "/lam-viec/quan-tri-hoc-vu?tab=courses"),
                ];
            else if (role == "expert")
                definitions =
                [
                    new Definition(
                        Key: "requests",
                        Label: "Yêu cầu gửi đến",
                        Unit: "yêu cầu",
                        Table: "evaluation_requests",
                        Date: "created_at",
                        Where: "x.expert_id=@userId AND x.status<>'Draft'",
                        Path: "/lam-viec/yeu-cau"),
                    new Definition(
                        Key: "responses",
                        Label: "Phản hồi đã gửi",
                        Unit: "phản hồi",
                        Table: "evaluation_responses",
                        Date: "submitted_at",
                        Where:
                            "EXISTS(SELECT 1 FROM dbo.evaluation_requests r WHERE r.id=x.request_id AND r.expert_id=@userId AND r.status<>'Draft')",
                        Path: "/lam-viec/yeu-cau"),
                ];
            else
            {
                definitions =
                [
                    new Definition(
                        Key: "tasks",
                        Label:
                            role == "student"
                                ? "Nhiệm vụ được giao tạo mới"
                                : "Nhiệm vụ nhóm tạo mới",
                        Unit: "nhiệm vụ",
                        Table: "tasks",
                        Date: "created_at",
                        Where:
                            "x.status<>'Draft' AND " +
                            academicScope +
                            (role == "student"
                                ? " AND EXISTS(SELECT 1 FROM dbo.task_assignees a WHERE a.task_id=x.id AND a.user_id=@userId)"
                                : ""),
                        Path:
                            "/lam-viec/" + (role == "student" ? "nhiem-vu" : "hoc-vu")),
                ];
                if (role == "lecturer")
                    definitions.Add(new Definition(
                        Key: "reports",
                        Label: "Bản báo cáo đã nộp",
                        Unit: "bản nộp",
                        Table: "report_versions",
                        Date: "submitted_at",
                        Where: academicScope,
                        Path: "/lam-viec/ho-so-du-an"));
                else
                {
                    definitions.Add(new Definition(
                        Key: "surveys",
                        Label: "Khảo sát bạn tạo",
                        Unit: "khảo sát",
                        Table: "surveys",
                        Date: "created_at",
                        Where: "x.owner_id=@userId AND x.deleted_at IS NULL",
                        Path: "/lam-viec/khao-sat"));
                    definitions.Add(new Definition(
                        Key: "requests",
                        Label: "Yêu cầu góp ý đã tạo và gửi",
                        Unit: "yêu cầu",
                        Table: "evaluation_requests",
                        Date: "created_at",
                        Where: "x.student_id=@userId AND x.status<>'Draft'",
                        Path: "/lam-viec/yeu-cau"));
                }
            }
            var parameters = new Obj
            {
                ["userId"] = user.Id,
                ["teacher"] = role == "lecturer",
                ["student"] = role == "student",
                ["start"] = start,
                ["previousStart"] = previousStart,
                ["end"] = end,
            };
            var series = await db.Transaction(async tx =>
            {
                var output = new List<Obj>();
                foreach (var def in definitions)
                {
                    var rows = await db.Rows(
                        "SELECT CONVERT(char(10),DATEADD(hour,7,x." +
                        def.Date +
                        "),23) AS day,COUNT(*) AS count FROM dbo." +
                        def.Table +
                        " x WHERE " +
                        def.Where +
                        " AND x." +
                        def.Date +
                        ">=@previousStart AND x." +
                        def.Date +
                        "<@end GROUP BY CONVERT(char(10),DATEADD(hour,7,x." +
                        def.Date +
                        "),23)",
                        parameters, tx);
                    var counts = new Dictionary<string, int>(StringComparer.Ordinal);
                    foreach (var r in rows) counts[r.Str("day") ?? ""] = r.Int("count") ?? 0;
                    var points = new List<Obj>(span);
                    long total = 0;
                    for (var i = 0; i < span; i++)
                    {
                        var day = Js.DateIso(start.AddMilliseconds(i * 86400000L + 7 * 3600000))[..10];
                        var value = counts.GetValueOrDefault(day, 0);
                        points.Add(new Obj { ["day"] = day, ["value"] = value });
                        total += value;
                    }
                    var firstDay = points[0].Str("day");
                    long previous = 0;
                    foreach (var r in rows)
                        if (string.CompareOrdinal(r.Str("day"), firstDay) < 0) previous += r.Int("count") ?? 0;
                    output.Add(new Obj
                    {
                        ["key"] = def.Key,
                        ["label"] = def.Label,
                        ["unit"] = def.Unit,
                        ["path"] = def.Path,
                        ["points"] = points,
                        ["total"] = total,
                        ["previous"] = previous,
                    });
                }
                return output;
            });
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj
            {
                ["asOf"] = Js.DateIso(asOf),
                ["days"] = span,
                ["timezone"] = "Asia/Ho_Chi_Minh",
                ["from"] = Js.DateIso(start),
                ["to"] = Js.DateIso(end),
                ["series"] = series,
            });
        });
    }
}
