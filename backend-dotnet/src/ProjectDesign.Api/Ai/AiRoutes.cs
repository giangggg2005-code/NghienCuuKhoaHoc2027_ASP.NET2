using ProjectDesign.Api.Ai.Features;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Collaboration;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai;

/// <summary>Dịch vụ dùng chung của các chức năng AI (một thể hiện cho cả ứng dụng).</summary>
public sealed class AiServices(AiConfig config, OllamaClient ollama, RealtimeEvents events)
{
    public AiConfig Config { get; } = config;
    public OllamaClient Ollama { get; } = ollama;
    /// <summary>Đẩy sự kiện Socket.IO từ việc chạy nền (ngoài HttpContext).</summary>
    public RealtimeEvents Events { get; } = events;

    public static AiServices Create(AppConfig app, RealtimeEvents events)
    {
        var config = AiConfig.Read(app);
        var http = new HttpClient { Timeout = Timeout.InfiniteTimeSpan };
        return new AiServices(config, new OllamaClient(config, http), events);
    }
}

/// <summary>
/// /api/v1/ai/*: trạng thái mô hình, kết quả đã lưu, xác nhận gợi ý, cảnh báo trợ lý, cấu hình lớp và
/// các chức năng BT-AI-01..11 (mỗi chức năng một tệp trong Ai/Features).
/// </summary>
public static class AiRoutes
{
    private static readonly Schema Review = Z.Object(("state", Z.Enum("Accepted", "Dismissed"))).Strict();
    private static readonly Schema CourseSettings = Z.Object(
        ("level", Z.Enum("PD1", "PD2", "PD3").Nullable()),
        ("aiEnabled", Z.Boolean())).Strict();

    /// <summary>Danh mục chức năng hiển thị ở màn Trợ lý AI (mã yêu cầu, nhãn, vai trò dùng được).</summary>
    public static readonly (string Key, string Code, string Label, string[] Roles)[] Catalog =
    [
        ("report-review", "BT-AI-01", "Rà soát báo cáo", ["student", "lecturer"]),
        ("topic-advisor", "BT-AI-02", "Thẩm định đề tài", ["student", "lecturer"]),
        ("context-assistant", "BT-AI-03", "Trợ lý hỏi đáp", ["student", "lecturer"]),
        ("poll-coordinator", "BT-AI-04", "Điều phối bình chọn & checklist", ["student", "lecturer"]),
        ("survey-insights", "BT-AI-05", "Phân tích khảo sát", ["student", "lecturer"]),
        ("slide-review", "BT-AI-06", "Thẩm định slide", ["student", "lecturer"]),
        ("interview-transcript", "BT-AI-07", "Xử lý video phỏng vấn", ["student", "lecturer"]),
        ("progress-risk", "BT-AI-08", "Rủi ro tiến độ & điểm nghẽn", ["student", "lecturer"]),
        ("contribution-draft", "BT-AI-09", "Bảng đóng góp dự thảo", ["student", "lecturer"]),
        ("grade-forecast", "BT-AI-10", "Dự đoán khoảng điểm", ["student", "lecturer"]),
        ("recommendations", "BT-AI-11", "Gợi ý chuyên gia & tài liệu", ["student", "lecturer"]),
    ];

    public static void Map(RouteGroupBuilder router, Database db, AppConfig config, AiServices ai)
    {
        router.MapGet("/ai/status", async Task<IResult> (HttpContext ctx) =>
        {
            var status = await ai.Ollama.Status(ctx.RequestAborted);
            status["whisperReady"] = File.Exists(ai.Config.WhisperModelPath);
            var role = ctx.CurrentUser().ActiveRole;
            status["features"] = Catalog
                .Where(f => role is null || f.Roles.Contains(role))
                .Select(f => (object?)new Obj { ["key"] = f.Key, ["code"] = f.Code, ["label"] = f.Label })
                .ToList();
            ctx.CacheControl("private, no-store");
            return Http.Json(status);
        });

        router.MapGet("/ai/runs/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            ctx.CacheControl("private, no-store");
            return Http.Json(await AiStore.Visible(db, ctx.CurrentUser(), id));
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapPost("/ai/runs/{id}/review", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = Review.ParseObj(ctx.Body());
            return Http.Json(await AiStore.Review(db, ctx.CurrentUser(), id, input.Str("state")!));
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapGet("/ai/alerts", async Task<IResult> (HttpContext ctx) =>
        {
            var items = await AiStore.Alerts(db, ctx.CurrentUser().Id, 30);
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj
            {
                ["items"] = items.Cast<object?>().ToList(),
                ["unread"] = items.Count(i => i.Get("readAt") is null),
            });
        });

        router.MapPost("/ai/alerts/{id}/read", async Task<IResult> (HttpContext ctx) =>
        {
            await AiStore.MarkAlert(db, ctx.CurrentUser().Id, Z.ParseUuid(ctx.Param("id")), dismiss: false);
            return Http.NoContent();
        });

        router.MapPost("/ai/alerts/{id}/dismiss", async Task<IResult> (HttpContext ctx) =>
        {
            await AiStore.MarkAlert(db, ctx.CurrentUser().Id, Z.ParseUuid(ctx.Param("id")), dismiss: true);
            return Http.NoContent();
        });

        router.MapGet("/ai/courses/{courseId}/settings", async Task<IResult> (HttpContext ctx) =>
        {
            var courseId = Z.ParseUuid(ctx.Param("courseId"));
            var role = await AiScope.Course(db, ctx.CurrentUser(), courseId);
            var row = await db.One("SELECT level,ai_enabled AS aiEnabled,updated_at AS updatedAt FROM dbo.ai_course_settings WHERE course_id=@courseId",
                new { courseId });
            return Http.Json(new Obj
            {
                ["courseId"] = courseId,
                ["level"] = await AiScope.Level(db, courseId),
                ["levelSource"] = row?.Str("level") is { Length: > 0 } ? "lecturer" : "inferred",
                ["aiEnabled"] = row is null || row.Truthy("aiEnabled"),
                ["canEdit"] = role == "lecturer",
            });
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapPut("/ai/courses/{courseId}/settings", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var courseId = Z.ParseUuid(ctx.Param("courseId"));
            var enrolled = await db.One(
                "SELECT 1 AS ok FROM dbo.enrollments WHERE course_id=@courseId AND user_id=@userId AND role='lecturer' AND active=1",
                new { courseId, userId = user.Id });
            Errors.Ensure(enrolled is not null, 404, "NOT_FOUND", "Không tìm thấy lớp học phần.");
            var input = CourseSettings.ParseObj(ctx.Body());
            await db.Exec(
                "MERGE dbo.ai_course_settings WITH(HOLDLOCK) AS t USING (SELECT @courseId AS course_id) AS s ON t.course_id=s.course_id WHEN MATCHED THEN UPDATE SET level=@level,ai_enabled=@enabled,updated_by=@userId,updated_at=SYSUTCDATETIME() WHEN NOT MATCHED THEN INSERT(course_id,level,ai_enabled,updated_by) VALUES(@courseId,@level,@enabled,@userId);",
                new { courseId, level = input.Str("level"), enabled = input.Truthy("aiEnabled"), userId = user.Id });
            await Repository.Audit(db, null, user.Id, "ai.course-settings", "course", courseId, new Obj { ["level"] = input.Get("level"), ["aiEnabled"] = input.Truthy("aiEnabled") });
            return Http.Json(new Obj { ["courseId"] = courseId, ["level"] = input.Get("level"), ["aiEnabled"] = input.Truthy("aiEnabled") });
        }).Use(Gates.Roles("lecturer"));

        // BT-AI-01..11
        ReportReview.Map(router, db, config, ai);
        TopicAdvisor.Map(router, db, config, ai);
        ContextAssistant.Map(router, db, config, ai);
        PollCoordinator.Map(router, db, config, ai);
        SurveyInsights.Map(router, db, config, ai);
        SlideReview.Map(router, db, config, ai);
        InterviewTranscripts.Map(router, db, config, ai);
        ProgressRisk.Map(router, db, config, ai);
        ContributionDraft.Map(router, db, config, ai);
        GradeForecast.Map(router, db, config, ai);
        Recommendations.Map(router, db, config, ai);
    }
}
