using System.Text;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>
/// BT-AI-06 Thẩm định slide thuyết trình (thị giác máy tính).
/// PDF: render từng trang bằng pdfium (Docnet.Core) → đo mật độ/bố cục/vùng hình; trang chọn lọc gửi mô hình thị giác.
/// PPTX: đặc trưng OpenXML (số chữ, hình, biểu đồ, bảng, vùng phủ, trọng tâm) — không render ảnh.
/// Đối chiếu luận điểm/số liệu với báo cáo của nhóm bằng TF-IDF; mô hình văn bản chỉ nhận xét mạch trình bày.
/// </summary>
public static class SlideReview
{
    public const string Feature = "slide-review";
    public const int MaxRenderPages = 60;
    public const int MaxVisionPages = 20;

    private static readonly Schema RunInput = Z.Object(
        ("attachmentId", Z.Uuid()),
        ("reportId", Z.Uuid().Optional()),
        ("compare", Z.Boolean().Optional()),
        ("visionPages", Z.Number().Int().Min(0).Max(MaxVisionPages).Optional()),
        ("refresh", Z.Boolean().Optional())).Strict();

    private const string System =
        "Bạn là trợ lý góp ý slide thuyết trình học phần Project Design. Chỉ dựa trên dữ liệu được cung cấp, " +
        "không bịa số liệu. Viết tiếng Việt có dấu, ngắn gọn, cụ thể.";

    private static readonly Obj VisionSchema = AiSchema.Object(
        ("layout", AiSchema.Enum("can-doi", "hoi-lech", "roi-mat")),
        ("density", AiSchema.Enum("thoang", "vua", "day-chu")),
        ("hasVisual", AiSchema.Bool("Có hình ảnh, biểu đồ hoặc sơ đồ")),
        ("comment", AiSchema.Str("Nhận xét và gợi ý sửa, tối đa 25 từ")));

    private static readonly Obj OverviewSchema = AiSchema.Object(
        ("flow", AiSchema.Str("Nhận xét mạch trình bày, 2-4 câu")),
        ("alignment", AiSchema.Str("Nhận xét mức khớp với báo cáo, 1-3 câu")),
        ("suggestions", AiSchema.Arr(AiSchema.Str(), 5)));

    public static void Map(RouteGroupBuilder router, Database db, AppConfig config, AiServices ai)
    {
        // Tệp slide (PDF/PPTX) người dùng được đọc trong hồ sơ nhóm + tệp của chính họ.
        router.MapGet("/ai/slide-review/groups/{groupId}/files", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var scope = await AiScope.Group(db, user, Z.ParseUuid(ctx.Param("groupId")));
            var rows = await db.Rows(
                "SELECT TOP(80) f.id,f.original_name AS name,f.mime,f.byte_size AS size,f.created_at AS createdAt,x.src AS source FROM (" +
                "SELECT a.attachment_id AS id,'report' AS src FROM dbo.report_attachments a JOIN dbo.report_versions r ON r.id=a.report_id WHERE r.group_id=@groupId " +
                "UNION SELECT ta.attachment_id,'task' FROM dbo.task_attachments ta JOIN dbo.tasks t ON t.id=ta.task_id WHERE t.group_id=@groupId AND (t.status<>'Draft' OR @leader=1) " +
                "UNION SELECT sf.attachment_id,'task' FROM dbo.task_submission_files sf JOIN dbo.task_submissions s ON s.id=sf.submission_id JOIN dbo.tasks t ON t.id=s.task_id WHERE t.group_id=@groupId AND (t.status<>'Draft' OR @leader=1) " +
                "UNION SELECT id,'mine' FROM dbo.attachments WHERE owner_id=@userId" +
                ") x JOIN dbo.attachments f ON f.id=x.id WHERE f.status='Clean' AND (f.mime='application/pdf' OR f.original_name LIKE '%.pdf' OR f.original_name LIKE '%.pptx') ORDER BY f.created_at DESC",
                new { groupId = scope.GroupId, userId = user.Id, leader = scope.IsLeader });
            var items = rows.GroupBy(r => r.Str("id")).Select(g =>
            {
                var first = g.First().Without("source");
                first["sources"] = g.Select(r => r.Get("source")).Distinct().ToList();
                return (object?)first;
            }).ToList();
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj { ["items"] = items });
        }).Use(Gates.Roles("student", "lecturer"));

        // Kết quả thẩm định gần nhất của một tệp trong nhóm.
        router.MapGet("/ai/slide-review/groups/{groupId}/latest", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var scope = await AiScope.Group(db, user, Z.ParseUuid(ctx.Param("groupId")));
            var attachmentId = Z.ParseUuid(ctx.Query().Get("attachment"));
            await Files.FileService.AttachmentAccess(db, user, attachmentId);
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj { ["run"] = await AiStore.Latest(db, Feature, targetId: attachmentId, groupId: scope.GroupId) });
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapPost("/ai/slide-review/groups/{groupId}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var scope = await AiScope.Group(db, user, Z.ParseUuid(ctx.Param("groupId")));
            var input = RunInput.ParseObj(ctx.Body());
            var attachmentId = input.Str("attachmentId")!;
            var doc = await DocumentText.Load(db, config, user, attachmentId);
            Errors.Ensure(doc.Format is "PDF" or "PPTX", 422, "AI_SLIDE_TYPE", "Thẩm định slide chỉ nhận tệp PDF hoặc PPTX.");
            Errors.Ensure(doc.Slides.Count > 0, 422, "AI_EMPTY_SLIDES", "Tệp không có trang nào đọc được.");

            // Báo cáo để đối chiếu: phiên bản được chọn (phải thuộc nhóm) hoặc phiên bản mới nhất của nhóm.
            Obj? report = null;
            ReportText? reportText = null;
            if (input.Bool("compare") != false)
            {
                string? reportId = input.Str("reportId");
                if (reportId is null)
                    reportId = (await db.One("SELECT TOP(1) id FROM dbo.report_versions WHERE group_id=@groupId ORDER BY submitted_at DESC,version DESC",
                        new { groupId = scope.GroupId }))?.Str("id");
                if (reportId is not null)
                {
                    (report, var reportScope) = await ReportReviewSource.Access(db, user, reportId);
                    Errors.Ensure(reportScope.GroupId == scope.GroupId, 422, "REPORT_SCOPE", "Báo cáo đối chiếu phải thuộc nhóm đang chọn.");
                    reportText = await ReportReviewSource.Load(db, config, user, reportId, report.Str("content") ?? "", attachmentId);
                }
            }

            var status = await ai.Ollama.Status(ctx.RequestAborted);
            var modelReady = status.Truthy("available") && status.Truthy("modelReady");
            var visionReady = status.Truthy("available") && status.Truthy("visionReady");
            var visionLimit = doc.Format == "PDF" && visionReady ? input.Int("visionPages") ?? 8 : 0;
            var useModel = modelReady || visionLimit > 0;

            var digest = AiStore.Digest(Feature + "/v1", attachmentId, report?.Str("id"),
                reportText?.Sources.Select(s => s.Str("id") + ":" + s.Truthy("readable")).ToList(),
                modelReady ? ai.Config.Model : "rules", visionLimit > 0 ? ai.Config.VisionModel + ":" + visionLimit : "no-vision");
            if (input.Bool("refresh") != true && await ReportReviewRuns.Reusable(db, Feature, attachmentId, digest) is { } reused)
                return Http.Json(reused);

            List<RenderedPage> rendered = [];
            string? renderNote = null;
            if (doc.Format == "PDF")
            {
                try { rendered = SlideReviewRender.RenderPdf(doc.Bytes, MaxRenderPages); }
                catch (Exception error) when (error is not AppError)
                {
                    renderNote = "Không render được ảnh trang PDF trên máy chủ (" + error.GetType().Name + "); chỉ dùng đặc trưng văn bản.";
                }
                if (doc.Slides.Count > MaxRenderPages)
                    renderNote = "Chỉ render " + MaxRenderPages + " trang đầu để đo bố cục; các trang sau chỉ dùng đặc trưng văn bản.";
            }
            var pages = doc.Slides.Select(s => SlidePage.From(s, doc.Format, rendered.FirstOrDefault(r => r.Number == s.Number)?.Visual)).ToList();
            var rules = BuildRules(doc, pages, rendered.Count > 0, renderNote, report, reportText);

            var request = new AiRunRequest(Feature, user, GroupId: scope.GroupId, CourseId: scope.CourseId,
                TargetType: "attachment", TargetId: attachmentId, InputDigest: digest, Refresh: input.Bool("refresh") == true);
            return await ReportReviewRuns.Launch(db, request, rules, useModel,
                () => Enrich(ai, rules, pages, rendered, modelReady, visionLimit));
        }).Use(Gates.Roles("student", "lecturer"));
    }

    // ------------------------------------------------------------------ Phần quy tắc

    public static Obj BuildRules(DocumentContent doc, List<SlidePage> pages, bool rendered, string? renderNote,
        Obj? report, ReportText? reportText)
    {
        var slides = pages.Select(p => (object?)new Obj
        {
            ["number"] = p.Number,
            ["title"] = p.Title,
            ["excerpt"] = AiStore.Truncate(p.Text.Replace('\n', ' '), 220),
            ["words"] = p.Words,
            ["lines"] = p.Lines,
            ["pictures"] = p.Pictures,
            ["charts"] = p.Charts,
            ["tables"] = p.Tables,
            ["coverage"] = p.Coverage is { } c ? Math.Round(c, 2) : null,
            ["centerX"] = Math.Round(p.CenterX, 2),
            ["centerY"] = Math.Round(p.CenterY, 2),
            ["hasNotes"] = p.Notes.Trim().Length > 0,
            ["hasVisual"] = p.HasVisual,
            ["visual"] = p.Visual is { } v
                ? new Obj { ["ink"] = v.Ink, ["color"] = v.Color, ["box"] = new List<object?> { v.BoxLeft, v.BoxTop, v.BoxRight, v.BoxBottom } }
                : null,
            ["flags"] = SlideReviewRules.PageFlags(p, pages.Count).Cast<object?>().ToList(),
            ["vision"] = null,
        }).ToList();
        var flow = SlideReviewRules.Flow(pages);
        var alignment = reportText is not null && reportText.Units.Count > 0 ? SlideReviewRules.Alignment(pages, reportText) : null;
        var limits = new List<object?>();
        if (doc.Format == "PPTX")
            limits.Add("Tệp PPTX không render được ảnh trên máy chủ: chỉ đánh giá bằng số chữ, số hình/biểu đồ/bảng, vùng phủ và trọng tâm khung nội dung. Xuất PDF để AI xem được bố cục thực tế.");
        if (doc.Format == "PDF")
            limits.Add("Với PDF, hình vẽ vector được nhận biết qua vùng màu/nét trên ảnh trang nên có thể sai với slide nền tối hoặc nhiều họa tiết.");
        if (renderNote is not null) limits.Add(renderNote);
        if (reportText is null) limits.Add("Nhóm chưa có báo cáo để đối chiếu (hoặc đã tắt đối chiếu).");
        var result = new Obj
        {
            ["file"] = new Obj { ["id"] = doc.AttachmentId, ["name"] = doc.Name, ["format"] = doc.Format, ["pages"] = pages.Count, ["rendered"] = rendered },
            ["report"] = report is null ? null : new Obj
            {
                ["id"] = report.Str("id"), ["version"] = report.Int("version"), ["milestoneTitle"] = report.Str("milestoneTitle"),
                ["submittedAt"] = report.Get("submittedAt"),
            },
            ["slides"] = slides,
            ["flow"] = flow,
            ["alignment"] = alignment,
            ["visionPages"] = new List<object?>(),
            ["overview"] = null,
            ["limits"] = limits,
            ["modelSteps"] = new List<object?>(),
            ["modelNote"] = null,
        };
        result["counts"] = Counts(result);
        return result;
    }

    /// <summary>Đếm cảnh báo theo mức: từng trang + mạch trình bày + đối chiếu báo cáo.</summary>
    public static Obj Counts(Obj result)
    {
        var all = (result.Arr("slides") ?? []).OfType<Obj>().SelectMany(s => (s.Arr("flags") ?? []).OfType<Obj>())
            .Concat((result.O("flow")?.Arr("issues") ?? []).OfType<Obj>())
            .Concat((result.O("alignment")?.Arr("issues") ?? []).OfType<Obj>())
            .ToList();
        return new Obj
        {
            ["high"] = all.Count(i => i.Str("severity") == "high"),
            ["medium"] = all.Count(i => i.Str("severity") == "medium"),
            ["low"] = all.Count(i => i.Str("severity") == "low"),
            ["pagesWithIssues"] = (result.Arr("slides") ?? []).OfType<Obj>().Count(s => (s.Arr("flags") ?? []).Count > 0),
        };
    }

    // ------------------------------------------------------------------ Phần mô hình

    private static async Task<AiOutcome> Enrich(AiServices ai, Obj rules, List<SlidePage> pages, List<RenderedPage> rendered,
        bool modelReady, int visionLimit)
    {
        var result = Js.Parse(Js.Stringify(rules)) as Obj ?? rules;
        var slides = (result.Arr("slides") ?? []).OfType<Obj>().ToList();
        var steps = new List<object?>();
        var notes = new List<string>();
        var models = new List<string>();

        // 1) Mô hình thị giác trên các trang chọn lọc (PDF đã render).
        if (visionLimit > 0 && rendered.Count > 0)
        {
            var weights = rendered.Select(r =>
            {
                var flags = slides.FirstOrDefault(s => s.Int("number") == r.Number)?.Arr("flags")?.OfType<Obj>() ?? [];
                return (r.Number, flags.Sum(f => f.Str("severity") switch { "high" => 3, "medium" => 2, _ => 0 }));
            }).ToList();
            var chosen = SlideReviewRules.VisionPages(weights, visionLimit);
            var done = new List<object?>();
            foreach (var number in chosen)
            {
                var page = rendered.First(r => r.Number == number);
                var slide = slides.First(s => s.Int("number") == number);
                var info = pages.First(p => p.Number == number);
                var prompt = "Đây là trang " + number + "/" + pages.Count + " của bộ slide thuyết trình đồ án sinh viên. " +
                    "Văn bản trích được có khoảng " + info.Words + " từ" + (info.Title.Length > 0 ? ", dòng đầu: “" + AiStore.Truncate(info.Title, 100) + "”" : "") + ". " +
                    "Nhìn ảnh trang và đánh giá: layout (can-doi = cân đối, hoi-lech = hơi lệch, roi-mat = rối mắt), density (thoang, vua, day-chu), " +
                    "hasVisual (có hình/biểu đồ/sơ đồ không), comment (tối đa 25 từ, gợi ý sửa cụ thể).";
                try
                {
                    var output = await ai.Ollama.ChatJson(System, prompt, VisionSchema, [page.Png()]);
                    var vision = new Obj
                    {
                        ["layout"] = output.Str("layout") is "can-doi" or "hoi-lech" or "roi-mat" ? output.Str("layout") : null,
                        ["density"] = output.Str("density") is "thoang" or "vua" or "day-chu" ? output.Str("density") : null,
                        ["hasVisual"] = output.Get("hasVisual") is bool b ? b : null,
                        ["comment"] = AiStore.Truncate((output.Str("comment") ?? "").Trim(), 300),
                    };
                    slide["vision"] = vision;
                    var flags = slide.Arr("flags") ?? [];
                    var codes = flags.OfType<Obj>().Select(f => f.Str("code")).ToHashSet();
                    if (vision.Str("layout") == "roi-mat")
                        flags.Add(new Obj { ["code"] = "vision-cluttered", ["severity"] = "medium", ["text"] = "Mô hình thị giác đánh giá bố cục rối mắt.", ["source"] = "vision" });
                    if (vision.Str("density") == "day-chu" && !codes.Contains("dense") && !codes.Contains("busy"))
                        flags.Add(new Obj { ["code"] = "vision-dense", ["severity"] = "low", ["text"] = "Mô hình thị giác thấy trang dày chữ.", ["source"] = "vision" });
                    done.Add(number);
                }
                catch (AppError error) when (error.Status is 502 or 503 or 504)
                {
                    notes.Add("thị giác trang " + number + ": " + error.Message);
                    if (error.Status == 503) break; // mô hình tắt: không thử các trang còn lại
                }
            }
            result["visionPages"] = done;
            if (done.Count > 0)
            {
                steps.Add("vision");
                models.Add(ai.Config.VisionModel);
            }
        }

        // 2) Mô hình văn bản nhận xét mạch trình bày và mức khớp với báo cáo (dựa trên kết quả quy tắc).
        if (modelReady)
        {
            try
            {
                var prompt = new StringBuilder("Tóm tắt bộ slide (" + pages.Count + " trang):\n");
                foreach (var s in slides.Take(40))
                {
                    prompt.Append("Trang ").Append(s.Int("number")).Append(": ").Append(AiStore.Truncate(s.Str("title"), 80))
                        .Append(" | ").Append(s.Int("words")).Append(" từ").Append(s.Truthy("hasVisual") ? " | có hình" : " | không hình");
                    var flags = (s.Arr("flags") ?? []).OfType<Obj>().Select(f => f.Str("code")).ToList();
                    if (flags.Count > 0) prompt.Append(" | cảnh báo: ").Append(string.Join(",", flags));
                    prompt.Append('\n');
                }
                var flow = result.O("flow");
                prompt.Append("Các phần mạch trình bày: ");
                prompt.Append(string.Join("; ", (flow?.Arr("sections") ?? []).OfType<Obj>()
                    .Select(x => x.Str("label") + (x.Truthy("found") ? " (trang " + x.Int("slide") + ")" : " (chưa thấy)"))));
                prompt.Append('\n');
                if (result.O("alignment") is { } alignment)
                {
                    prompt.Append("Đối chiếu với báo cáo: ");
                    prompt.Append(string.Join("; ", (alignment.Arr("issues") ?? []).OfType<Obj>().Select(i => i.Str("text")).Take(6)));
                    prompt.Append(" | tỉ lệ luận điểm có trên slide: ").Append(alignment.Get("coverageRatio") ?? "không rõ").Append('\n');
                }
                prompt.Append("\nViết flow (nhận xét mạch trình bày), alignment (mức khớp với báo cáo; nếu không có báo cáo thì để trống) và tối đa 5 suggestions cụ thể, chỉ dựa trên dữ liệu trên.");
                var output = await ai.Ollama.ChatJson(System, TextTools.Clip(prompt.ToString(), 7000), OverviewSchema);
                result["overview"] = new Obj
                {
                    ["flow"] = AiStore.Truncate((output.Str("flow") ?? "").Trim(), 800),
                    ["alignment"] = result.Get("alignment") is null ? "" : AiStore.Truncate((output.Str("alignment") ?? "").Trim(), 600),
                    ["suggestions"] = (output.Arr("suggestions") ?? []).Select(Js.JsString).Where(x => x.Trim().Length > 0)
                        .Take(5).Select(x => (object?)AiStore.Truncate(x.Trim(), 300)).ToList(),
                };
                steps.Add("overview");
                models.Insert(0, ai.Config.Model);
            }
            catch (AppError error) when (error.Status is 502 or 503 or 504) { notes.Add("nhận xét tổng quan: " + error.Message); }
        }

        result["counts"] = Counts(result);
        result["modelSteps"] = steps;
        result["modelNote"] = notes.Count > 0 ? "Một số bước mô hình chưa chạy được (" + string.Join("; ", notes.Take(3)) + "). Phần còn lại dùng quy tắc." : null;
        return new AiOutcome(result, steps.Count > 0 ? "ollama" : "rules", string.Join(" + ", models.Distinct()));
    }
}
