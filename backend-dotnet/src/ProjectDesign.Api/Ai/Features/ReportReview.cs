using System.Globalization;
using System.Text;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>
/// BT-AI-01 Rà soát báo cáo, tóm tắt cho giảng viên, so khác lần nộp trước.
/// Lõi chạy bằng quy tắc (ReportReviewRules); mô hình chỉ tóm tắt theo trang (map-reduce), viết gợi ý/đoạn nháp
/// cho các vấn đề quy tắc đã phát hiện và diễn đạt điểm thay đổi. Không ghi vào báo cáo gốc.
/// </summary>
public static class ReportReview
{
    public const string Feature = "report-review";
    private const int MaxChunks = 6;

    private static readonly Schema RunInput = Z.Object(("refresh", Z.Boolean().Optional())).Strict();

    private const string System =
        "Bạn là trợ lý rà soát báo cáo học phần Project Design tại trường đại học. Chỉ dựa trên văn bản được cung cấp; " +
        "không bịa thông tin, tên người hay số liệu. Viết tiếng Việt có dấu, ngắn gọn, rõ ràng.";

    public static void Map(RouteGroupBuilder router, Database db, AppConfig config, AiServices ai)
    {
        // Danh sách mốc + phiên bản báo cáo của nhóm để chọn rà soát.
        router.MapGet("/ai/report-review/groups/{groupId}/reports", async Task<IResult> (HttpContext ctx) =>
        {
            var groupId = Z.ParseUuid(ctx.Param("groupId"));
            var scope = await AiScope.Group(db, ctx.CurrentUser(), groupId);
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj
            {
                ["groupId"] = scope.GroupId,
                ["perspective"] = scope.Perspective,
                ["milestones"] = await ReportReviewSource.Milestones(db, scope.GroupId),
            });
        }).Use(Gates.Roles("student", "lecturer"));

        // Thông tin phiên bản + kết quả rà soát gần nhất (nếu có).
        router.MapGet("/ai/report-review/reports/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var (report, scope) = await ReportReviewSource.Access(db, ctx.CurrentUser(), id);
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj
            {
                ["report"] = Meta(report),
                ["perspective"] = scope.Perspective,
                ["run"] = await AiStore.Latest(db, Feature, targetId: id, groupId: scope.GroupId),
            });
        }).Use(Gates.Roles("student", "lecturer"));

        // Chạy rà soát: phần quy tắc tính ngay; nếu có mô hình thì chạy nền và frontend thăm dò /ai/runs/{id}.
        router.MapPost("/ai/report-review/reports/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = RunInput.ParseObj(ctx.Body());
            var (report, scope) = await ReportReviewSource.Access(db, user, id);
            var status = await ai.Ollama.Status(ctx.RequestAborted);
            var useModel = status.Truthy("available") && status.Truthy("modelReady");

            var text = await ReportReviewSource.Load(db, config, user, id, report.Str("content") ?? "");
            Errors.Ensure(text.Units.Count > 0, 422, "AI_EMPTY_REPORT",
                "Báo cáo chưa có nội dung đọc được (nội dung nộp trống và tệp đính kèm không đọc được).");
            var (materialText, materialSources) = await ReportReviewSource.LoadMaterials(db, config, user, report.Str("milestoneId")!);
            var previous = await ReportReviewSource.Previous(db, report);
            ReportText? previousText = null;
            if (previous is not null)
                previousText = await ReportReviewSource.Load(db, config, user, previous.Str("id")!, previous.Str("content") ?? "");

            var digest = AiStore.Digest(Feature + "/v1", id, report.Str("content"), report.Str("description"),
                report.Str("expectedOutput"), text.Sources.Select(s => s.Str("id") + ":" + s.Truthy("readable")).ToList(),
                materialSources.Select(s => s.Str("id")).ToList(), previous?.Str("id"), previous?.Str("reviewNote"),
                useModel ? ai.Config.Model : "rules");
            if (input.Bool("refresh") != true && await ReportReviewRuns.Reusable(db, Feature, id, digest) is { } reused)
                return Http.Json(reused);

            var rules = BuildRules(report, text, materialText, materialSources, previous, previousText);
            var request = new AiRunRequest(Feature, user, GroupId: scope.GroupId, CourseId: scope.CourseId,
                TargetType: "report", TargetId: id, InputDigest: digest, Refresh: input.Bool("refresh") == true);
            var context = new ModelContext(report, text, materialText, previousText);
            return await ReportReviewRuns.Launch(db, request, rules, useModel,
                () => Enrich(ai, rules, context),
                (runId, result) => AlertMembers(db, ai, scope.GroupId, report, result, runId));
        }).Use(Gates.Roles("student", "lecturer"));
    }

    private static Obj Meta(Obj report) => new()
    {
        ["id"] = report.Str("id"),
        ["groupId"] = report.Str("groupId"),
        ["milestoneId"] = report.Str("milestoneId"),
        ["milestoneTitle"] = report.Str("milestoneTitle"),
        ["kind"] = report.Str("kind"),
        ["version"] = report.Int("version"),
        ["submittedAt"] = report.Get("submittedAt"),
        ["late"] = report.Truthy("late"),
    };

    private sealed record ModelContext(Obj Report, ReportText Text, string MaterialText, ReportText? Previous);

    // ------------------------------------------------------------------ Phần quy tắc

    /// <summary>Kết quả đầy đủ chỉ bằng quy tắc (dùng khi Ollama tắt và làm nền cho mô hình).</summary>
    public static Obj BuildRules(Obj report, ReportText text, string materialText, List<Obj> materialSources,
        Obj? previous, ReportText? previousText)
    {
        var requirements = ReportReviewRules.Requirements(report.Str("description"), report.Str("expectedOutput"), materialText);
        var coverage = ReportReviewRules.Coverage(requirements, text.Units);
        var extras = ReportReviewRules.Extras(requirements, text.Units, report.Str("milestoneTitle"));
        var summary = ReportReviewRules.Summary(text.Units);
        var issues = ReportReviewRules.Issues(coverage, extras, summary, text, report.Str("kind") == "Final", report.Str("driveUrl") ?? "");
        Obj? changes = null;
        if (previous is not null && previousText is not null)
        {
            var before = ReportReviewRules.Coverage(requirements, previousText.Units);
            changes = ReportReviewRules.Changes(previous, previousText.FullText, text.FullText, before, coverage);
        }
        return new Obj
        {
            ["report"] = Meta(report),
            ["brief"] = new Obj
            {
                ["title"] = report.Str("milestoneTitle"),
                ["description"] = report.Str("description") ?? "",
                ["expectedOutput"] = report.Str("expectedOutput") ?? "",
                ["materials"] = materialSources.Select(s => (object?)new Obj { ["name"] = s.Str("name"), ["readable"] = s.Truthy("readable") }).ToList(),
                ["hasBrief"] = requirements.Count > 0,
                ["source"] = requirements.FirstOrDefault()?.Origin ?? "none",
            },
            ["sources"] = text.Sources.Cast<object?>().ToList(),
            ["requirements"] = coverage.Select(c => (object?)new Obj
            {
                ["index"] = c.Requirement.Index,
                ["text"] = c.Requirement.Text,
                ["origin"] = c.Requirement.Origin,
                ["status"] = c.Status,
                ["score"] = Math.Round(c.Score, 2),
                ["similarity"] = Math.Round(c.Similarity, 2),
                ["matched"] = c.Matched.Cast<object?>().ToList(),
                ["missing"] = c.Missing.Cast<object?>().ToList(),
                ["location"] = c.Best is null ? null : ReportReviewSource.Location(c.Best),
            }).ToList(),
            ["issues"] = issues.Cast<object?>().ToList(),
            ["counts"] = Counts(issues),
            ["summary"] = SummaryJson(summary, text, "rules"),
            ["changes"] = changes,
            ["stats"] = new Obj
            {
                ["words"] = text.Words,
                ["units"] = text.Units.Count,
                ["headings"] = text.Headings.Count,
                ["requirements"] = coverage.Count,
                ["covered"] = coverage.Count(c => c.Status == "covered"),
                ["partial"] = coverage.Count(c => c.Status == "partial"),
                ["missing"] = coverage.Count(c => c.Status == "missing"),
            },
            ["modelSteps"] = new List<object?>(),
            ["modelNote"] = null,
            ["notice"] = "Kết quả và đoạn nháp chỉ là gợi ý của AI, cần nhóm tự kiểm tra; hệ thống không ghi vào báo cáo đã nộp.",
        };
    }

    private static Obj Counts(IEnumerable<Obj> issues)
    {
        var list = issues.ToList();
        return new Obj
        {
            ["high"] = list.Count(i => i.Str("severity") == "high"),
            ["medium"] = list.Count(i => i.Str("severity") == "medium"),
            ["low"] = list.Count(i => i.Str("severity") == "low"),
        };
    }

    private static Obj SummaryJson(Dictionary<string, List<ReportPoint>> summary, ReportText text, string source)
    {
        var json = new Obj();
        foreach (var (key, _, _) in ReportReviewRules.Aspects)
            json[key] = (summary.GetValueOrDefault(key) ?? []).Select(p => (object?)new Obj
            {
                ["text"] = p.Text,
                ["locations"] = p.Refs.Distinct().Select(r => text.Units.FirstOrDefault(u => u.Ref == r))
                    .Where(u => u is not null).Select(u => (object?)ReportReviewSource.Location(u)).ToList(),
            }).ToList();
        json["source"] = source;
        return json;
    }

    // ------------------------------------------------------------------ Phần mô hình

    private static readonly Obj PointSchema = AiSchema.Object(
        ("text", AiSchema.Str("Ý chính, tối đa 30 từ, chép đúng số liệu từ văn bản")),
        ("refs", AiSchema.Arr(AiSchema.Int(1), 4)));

    private static readonly Obj AspectSchema = AiSchema.Object(
        ("goals", AiSchema.Arr(PointSchema, 3)),
        ("methods", AiSchema.Arr(PointSchema, 3)),
        ("figures", AiSchema.Arr(PointSchema, 3)),
        ("conclusions", AiSchema.Arr(PointSchema, 3)));

    private static readonly Obj DraftSchema = AiSchema.Object(
        ("items", AiSchema.Arr(AiSchema.Object(
            ("id", AiSchema.Int(1)),
            ("suggestion", AiSchema.Str("Gợi ý hướng sửa, 1-2 câu")),
            ("draft", AiSchema.Str("Đoạn nội dung bổ sung nháp, 60-150 từ"))), 6)));

    private static readonly Obj ChangeSchema = AiSchema.Object(
        ("summary", AiSchema.Str("Tóm tắt thay đổi, tối đa 3 câu")),
        ("points", AiSchema.Arr(AiSchema.Str(), 5)));

    /// <summary>
    /// Làm giàu kết quả quy tắc bằng mô hình. Mỗi bước lỗi riêng (503/504/502) chỉ ghi chú, các bước khác vẫn chạy;
    /// engine = "ollama" khi có ít nhất một bước thành công.
    /// </summary>
    private static async Task<AiOutcome> Enrich(AiServices ai, Obj rules, ModelContext context)
    {
        var result = Js.Parse(Js.Stringify(rules)) as Obj ?? rules;
        var steps = new List<object?>();
        var notes = new List<string>();
        var text = context.Text;
        var full = text.FullText + "\n" + context.MaterialText + "\n" + context.Report.Str("description") + "\n" + context.Report.Str("expectedOutput");

        // 1) Tóm tắt theo trang (map-reduce).
        try
        {
            var summary = await Summarize(ai, context);
            if (summary is not null)
            {
                // Mô hình bỏ trống khía cạnh nào thì giữ câu trích theo quy tắc cho khía cạnh đó.
                var fallback = ReportReviewRules.Summary(text.Units);
                foreach (var (key, _, _) in ReportReviewRules.Aspects)
                    if (summary.GetValueOrDefault(key) is not { Count: > 0 }) summary[key] = fallback.GetValueOrDefault(key) ?? [];
                result["summary"] = SummaryJson(summary, text, "ollama");
                steps.Add("summary");
            }
        }
        catch (AppError error) when (error.Status is 502 or 503 or 504) { notes.Add("tóm tắt: " + error.Message); }

        // 2) Gợi ý sửa + đoạn nháp cho các vấn đề quy tắc đã phát hiện.
        var issues = (result.Arr("issues") ?? []).OfType<Obj>().ToList();
        var targets = issues.Where(i => i.Str("kind") is "missing" or "partial" or "structure").Take(6).ToList();
        if (targets.Count > 0)
        {
            try
            {
                var prompt = new StringBuilder();
                prompt.Append("Đề bài của mốc “").Append(context.Report.Str("milestoneTitle")).Append("”:\n")
                    .Append(TextTools.Clip((context.Report.Str("description") + "\n" + context.Report.Str("expectedOutput")).Trim(), 1500))
                    .Append("\n\nCác vấn đề cần sửa trong báo cáo của nhóm:\n");
                for (var i = 0; i < targets.Count; i++)
                {
                    var issue = targets[i];
                    var unit = issue.O("location")?.Int("ref") is { } r ? text.Units.FirstOrDefault(u => u.Ref == r) : null;
                    prompt.Append('#').Append(i + 1).Append(" (").Append(issue.Str("kind") == "missing" ? "thiếu" : issue.Str("kind") == "partial" ? "chưa đủ" : "thiếu phần khung")
                        .Append(") ").Append(issue.Str("title")).Append('\n');
                    if (issue.Str("detail") is { Length: > 0 } detail) prompt.Append("  Chi tiết: ").Append(detail).Append('\n');
                    if (unit is not null) prompt.Append("  Đoạn liên quan: ").Append(TextTools.Clip(unit.Text, 600).Replace('\n', ' ')).Append('\n');
                }
                prompt.Append("\nVới mỗi vấn đề (id = số thứ tự #), viết: suggestion — gợi ý hướng sửa; draft — đoạn nội dung bổ sung nháp để nhóm tự hoàn thiện. ")
                    .Append("Không bịa số liệu, tên người, kết quả khảo sát; chỗ cần dữ liệu thật ghi [cần bổ sung: ...].");
                var output = await ai.Ollama.ChatJson(System, prompt.ToString(), DraftSchema);
                foreach (var item in (output.Arr("items") ?? []).OfType<Obj>())
                {
                    var n = item.Int("id") ?? 0;
                    if (n < 1 || n > targets.Count) continue;
                    var issue = targets[n - 1];
                    if (item.Str("suggestion") is { Length: > 5 } suggestion) issue["suggestion"] = AiStore.Truncate(suggestion.Trim(), 600);
                    if (item.Str("draft") is { Length: > 20 } draft)
                    {
                        issue["draft"] = AiStore.Truncate(draft.Trim(), 2000);
                        issue["draftSource"] = "ollama";
                        issue["unverifiedNumbers"] = ReportReviewRules.UnverifiedNumbers(draft, full).Cast<object?>().ToList();
                    }
                }
                steps.Add("drafts");
            }
            catch (AppError error) when (error.Status is 502 or 503 or 504) { notes.Add("đoạn nháp: " + error.Message); }
        }

        // 3) Diễn đạt điểm thay đổi so với lần nộp trước.
        if (result.O("changes") is { } changes && context.Previous is not null &&
            (changes.Int("addedCount") > 0 || changes.Int("removedCount") > 0))
        {
            try
            {
                var prompt = new StringBuilder("So sánh phiên bản báo cáo mới với lần nộp trước.\nĐoạn thêm mới:\n");
                foreach (var p in (changes.Arr("added") ?? []).Take(6)) prompt.Append("+ ").Append(Js.JsString(p)).Append('\n');
                prompt.Append("Đoạn bị bỏ:\n");
                foreach (var p in (changes.Arr("removed") ?? []).Take(4)) prompt.Append("- ").Append(Js.JsString(p)).Append('\n');
                foreach (var c in (changes.Arr("requirementChanges") ?? []).OfType<Obj>())
                    prompt.Append("Yêu cầu “").Append(c.Str("requirement")).Append("”: ").Append(c.Str("before")).Append(" → ").Append(c.Str("after")).Append('\n');
                if (changes.O("feedback")?.Str("note") is { Length: > 0 } note) prompt.Append("Nhận xét lần trước của giảng viên: ").Append(note).Append('\n');
                prompt.Append("\nViết summary (tối đa 3 câu) và points (tối đa 5 ý) nêu thay đổi chính cho giảng viên. Chỉ dựa trên các đoạn trên.");
                var output = await ai.Ollama.ChatJson(System, TextTools.Clip(prompt.ToString(), 7000), ChangeSchema);
                if (output.Str("summary") is { Length: > 5 } s)
                {
                    changes["summary"] = AiStore.Truncate(s.Trim(), 800);
                    changes["points"] = (output.Arr("points") ?? []).Select(Js.JsString).Where(p => p.Trim().Length > 0)
                        .Take(5).Select(p => (object?)AiStore.Truncate(p.Trim(), 300)).ToList();
                    changes["source"] = "ollama";
                    steps.Add("changes");
                }
            }
            catch (AppError error) when (error.Status is 502 or 503 or 504) { notes.Add("so sánh phiên bản: " + error.Message); }
        }

        result["modelSteps"] = steps;
        result["modelNote"] = notes.Count > 0 ? "Một số bước mô hình chưa chạy được (" + string.Join("; ", notes) + "). Phần còn lại dùng quy tắc." : null;
        return new AiOutcome(result, steps.Count > 0 ? "ollama" : "rules", steps.Count > 0 ? ai.Config.Model : "");
    }

    /// <summary>Map: tóm tắt từng đoạn có nhãn [#ref]; Reduce: gộp, chỉ giữ ref đã có ở bước map.</summary>
    private static async Task<Dictionary<string, List<ReportPoint>>?> Summarize(AiServices ai, ModelContext context)
    {
        var chunks = Chunks(context.Text.Units);
        var valid = context.Text.Units.Select(u => u.Ref).ToHashSet();
        var source = context.Text.FullText;
        var mapped = new List<Dictionary<string, List<ReportPoint>>>();
        foreach (var (chunkText, refs) in chunks)
        {
            var prompt = "Mốc: " + context.Report.Str("milestoneTitle") + "\n" +
                "Đọc đoạn báo cáo dưới đây (mỗi phần có nhãn [#số]). Với mỗi khía cạnh goals (mục tiêu), methods (cách làm), " +
                "figures (số liệu), conclusions (kết luận), trích tối đa 2 ý chính, mỗi ý ≤ 30 từ, ghi refs là các số nhãn nơi ý xuất hiện. " +
                "Không có thì để mảng rỗng. Số liệu phải chép đúng từ văn bản.\n\n" + chunkText;
            var output = await ai.Ollama.ChatJson(System, prompt, AspectSchema);
            mapped.Add(ParseAspects(output, refs, source));
        }
        if (mapped.Count == 0) return null;
        if (mapped.Count == 1) return mapped[0];

        var list = new StringBuilder();
        foreach (var (key, label, _) in ReportReviewRules.Aspects)
        {
            list.Append(key).Append(" (").Append(label).Append("):\n");
            foreach (var p in mapped.SelectMany(m => m.GetValueOrDefault(key) ?? []))
                list.Append("- ").Append(p.Text).Append(" [").Append(string.Join(",", p.Refs.Select(r => "#" + r))).Append("]\n");
        }
        var reduce = "Các ý chính đã trích từ từng phần của báo cáo “" + context.Report.Str("milestoneTitle") + "”:\n" + list +
            "\nGộp thành tối đa 3 ý cho mỗi khía cạnh (bỏ trùng, giữ ý quan trọng). refs chỉ dùng các số # đã có ở ý gốc.";
        var merged = await ai.Ollama.ChatJson(System, TextTools.Clip(reduce, 7000), AspectSchema);
        var allowed = mapped.SelectMany(m => m.Values.SelectMany(v => v.SelectMany(p => p.Refs))).ToHashSet();
        var result = ParseAspects(merged, allowed.Count > 0 ? allowed : valid, source);
        // Mô hình bỏ trống một khía cạnh khi gộp: giữ ý của bước map.
        foreach (var (key, _, _) in ReportReviewRules.Aspects)
            if (result[key].Count == 0)
                result[key] = mapped.SelectMany(m => m.GetValueOrDefault(key) ?? []).Take(3).ToList();
        return result;
    }

    /// <summary>Chia đơn vị thành ≤ 6 đoạn có nhãn [#ref · nguồn · trang] (map-reduce cho báo cáo dài).</summary>
    public static List<(string Text, HashSet<int> Refs)> Chunks(IReadOnlyList<ReportUnit> units)
    {
        // Ngân sách ≈ 6 × 10.000 ký tự (vừa ngữ cảnh 8192 token mỗi lần gọi). Báo cáo dài hơn: cắt đều từng trang
        // (giữ đầu và cuối trang) để mọi trang đều có mặt và trích dẫn được.
        const int ChunkChars = 10000;
        const int Budget = MaxChunks * ChunkChars - 2000;
        var total = units.Sum(u => u.Text.Length + 60);
        var perUnit = Math.Min(9000, total > Budget ? Math.Max(400, Budget / Math.Max(1, units.Count) - 60) : int.MaxValue);
        var chunks = new List<(string, HashSet<int>)>();
        var builder = new StringBuilder();
        var refs = new HashSet<int>();
        foreach (var unit in units)
        {
            var header = "[#" + unit.Ref.ToString(CultureInfo.InvariantCulture) + " · " + unit.Source + " · " +
                (unit.Approximate ? "đoạn " : "trang ") + unit.Page + "]\n";
            var body = header + TextTools.Clip(unit.Text, perUnit) + "\n\n";
            if (builder.Length > 0 && builder.Length + body.Length > ChunkChars && chunks.Count < MaxChunks - 1)
            {
                chunks.Add((builder.ToString(), refs));
                builder.Clear();
                refs = [];
            }
            builder.Append(body);
            refs.Add(unit.Ref);
        }
        if (builder.Length > 0) chunks.Add((TextTools.Clip(builder.ToString(), ChunkChars + 2000), refs));
        return chunks;
    }

    /// <summary>Đọc đầu ra khía cạnh; bỏ ref ngoài phạm vi và bỏ ý số liệu có con số không có trong báo cáo.</summary>
    public static Dictionary<string, List<ReportPoint>> ParseAspects(Obj output, HashSet<int> allowed, string source)
    {
        var result = new Dictionary<string, List<ReportPoint>>(StringComparer.Ordinal);
        foreach (var (key, _, _) in ReportReviewRules.Aspects)
        {
            var points = new List<ReportPoint>();
            foreach (var item in (output.Arr(key) ?? []).OfType<Obj>())
            {
                var t = (item.Str("text") ?? "").Trim();
                if (t.Length < 5) continue;
                if (ReportReviewRules.UnverifiedNumbers(t, source).Count > 0) continue;
                var refs = (item.Arr("refs") ?? []).Select(Js.ToInt).Where(r => r is not null && allowed.Contains(r.Value))
                    .Select(r => r!.Value).Distinct().Take(4).ToList();
                points.Add(new ReportPoint(AiStore.Truncate(t, 300), refs));
                if (points.Count >= 3) break;
            }
            result[key] = points;
        }
        return result;
    }

    // ------------------------------------------------------------------ Cảnh báo

    /// <summary>Cảnh báo cho thành viên nhóm khi có lỗi mức cao (một lần cho mỗi phiên bản báo cáo).</summary>
    private static async Task AlertMembers(Database db, AiServices ai, string groupId, Obj report, Obj result, string runId)
    {
        var high = (result.Arr("issues") ?? []).OfType<Obj>().Where(i => i.Str("severity") == "high").ToList();
        if (high.Count == 0) return;
        var reportId = report.Str("id")!;
        var members = await db.Rows("SELECT user_id AS userId FROM dbo.group_members WHERE group_id=@groupId AND active=1", new { groupId });
        var title = "Báo cáo “" + AiStore.Truncate(report.Str("milestoneTitle"), 80) + "” còn thiếu yêu cầu";
        var body = high.Count + " yêu cầu của đề bài chưa thấy trong phiên bản " + report.Int("version") +
            ". Mở Rà soát báo cáo để xem vị trí, gợi ý sửa và đoạn nháp (cần tự kiểm tra).";
        var path = "/lam-viec/tro-ly-ai?chuc-nang=" + Feature + "&nhom=" + groupId + "&report=" + reportId;
        foreach (var m in members)
            await AiStore.Alert(db, ai.Events, m.Str("userId")!, groupId, Feature, "warning", title, body, path,
                Feature + ":" + reportId, runId);
    }
}

/// <summary>
/// Chạy một chức năng rà soát: dùng lại kết quả cùng digest, hoặc lưu kết quả quy tắc ngay (không có mô hình),
/// hoặc chạy mô hình nền (AiStore.Start → Complete) để frontend thăm dò /ai/runs/{id}. Dùng cho BT-AI-01 và BT-AI-06.
/// </summary>
public static class ReportReviewRuns
{
    /// <summary>Lần chạy hoàn tất cùng digest, hoặc đang chạy (tạo trong 20 phút gần đây) để không chạy trùng.</summary>
    public static async Task<Obj?> Reusable(Database db, string feature, string targetId, string digest)
    {
        var row = await db.One(
            "SELECT TOP(1) id FROM dbo.ai_runs WHERE feature=@feature AND target_id=@targetId AND input_digest=@digest AND (status='Completed' OR (status='Running' AND created_at>DATEADD(MINUTE,-20,SYSUTCDATETIME()))) ORDER BY created_at DESC",
            new { feature, targetId, digest });
        if (row is null) return null;
        return (await AiStore.Get(db, row.Str("id")!))?.With(("cached", true));
    }

    public static async Task<IResult> Launch(Database db, AiRunRequest request, Obj rules, bool useModel,
        Func<Task<AiOutcome>> model, Func<string, Obj, Task>? after = null)
    {
        var id = await AiStore.Start(db, request);
        if (!useModel)
        {
            rules["modelNote"] ??= "Mô hình AI cục bộ chưa sẵn sàng; kết quả dựa trên quy tắc so khớp và thống kê.";
            await Finish(db, id, new AiOutcome(rules, "rules", ""), after);
            return Http.Json(await AiStore.Get(db, id));
        }
        _ = Task.Run(async () =>
        {
            AiOutcome outcome;
            try { outcome = await model(); }
            catch (Exception error)
            {
                rules["modelNote"] = "Không chạy được mô hình (" +
                    (error is AppError app ? app.Message : "lỗi " + error.GetType().Name) + "). Kết quả dựa trên quy tắc.";
                outcome = new AiOutcome(rules, "rules", "");
            }
            try { await Finish(db, id, outcome, after); }
            catch (Exception error)
            {
                Console.Error.WriteLine(Js.Stringify(new Obj { ["event"] = "ai_run_failed", ["feature"] = request.Feature, ["type"] = error.GetType().Name }));
                try { await AiStore.Fail(db, id, "AI_FAILED"); } catch (Exception) { }
            }
        });
        return Http.Json(await AiStore.Get(db, id), 202);
    }

    private static async Task Finish(Database db, string id, AiOutcome outcome, Func<string, Obj, Task>? after)
    {
        await AiStore.Complete(db, id, outcome);
        if (after is null) return;
        try { await after(id, outcome.Result); }
        catch (Exception error)
        {
            Console.Error.WriteLine(Js.Stringify(new Obj { ["event"] = "ai_alert_failed", ["type"] = error.GetType().Name }));
        }
    }
}
