using System.Collections.Concurrent;
using System.Text;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Files;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>
/// BT-AI-07 Chép lời video phỏng vấn, tách người nói, việc cần làm.
/// Luồng: tệp âm thanh/video đã tải lên (Clean, đúng ACL) → ffmpeg (WAV 16 kHz mono, thư mục tạm) → Whisper.net
/// (mô hình ggml cục bộ) → tách lượt nói theo khoảng lặng/hỏi-đáp → Ollama tổng hợp nhận xét và việc cần
/// sửa/bổ sung (khi mô hình tắt dùng quy tắc). Chạy nền một việc mỗi lúc; tiến độ lưu tạm trong ai_runs.result_json.
/// Kết quả chỉ là gợi ý: nhóm sửa nhãn người nói và xác nhận từng việc, lưu thành lần chạy mới (bản hiệu chỉnh).
/// </summary>
public static class InterviewTranscripts
{
    public const string Feature = "interview-transcript";

    private static readonly SemaphoreSlim Gate = new(1, 1);
    private static readonly ConcurrentDictionary<string, byte> Active = new(StringComparer.OrdinalIgnoreCase);
    private const int MaxQueued = 4;

    private static readonly Schema StartInput = Z.Object(
        ("groupId", Z.Uuid()),
        ("attachmentId", Z.Uuid()),
        ("appointmentId", Z.Uuid().Nullable().Optional()),
        ("language", Z.Enum("vi", "en", "auto").Optional()),
        ("refresh", Z.Boolean().Optional())).Strict();

    private static readonly Schema RevisionInput = Z.Object(
        ("speakers", Z.Array(Z.Object(
            ("id", Z.String().Regex("^[A-H]$")),
            ("label", Z.String().Trim().Min(1).Max(60))).Strict()).Min(1).Max(8)),
        ("assignments", Z.Array(Z.String().Regex("^[A-H]$")).Max(5000)),
        ("actionItems", Z.Array(Z.Object(
            ("id", Z.String().Regex("^[a-z0-9]{1,12}$")),
            ("text", Z.String().Trim().Min(3).Max(500)),
            ("priority", Z.Enum("high", "medium", "low")),
            ("confirmed", Z.Boolean()),
            ("dismissed", Z.Boolean())).Strict()).Max(60))).Strict();

    private static readonly Schema GroupQuery = Z.Object(("groupId", Z.Uuid()), ("attachmentId", Z.Uuid().Optional()));
    private static readonly Schema ExportQuery = Z.Object(("format", Z.Enum("txt", "srt").Default("txt")));

    public static readonly string[] Limitations =
    [
        "Whisper không tự nhận diện người nói: lượt nói được tách theo khoảng lặng và câu hỏi/trả lời, nhãn chỉ là gợi ý — hãy sửa lại cho đúng.",
        "Bản chép lời có thể sai chính tả, tên riêng hoặc thuật ngữ; đối chiếu với bản ghi trước khi trích dẫn.",
        "Việc cần sửa/bổ sung do AI bóc tách chỉ là gợi ý; nhóm kiểm tra minh chứng và xác nhận từng mục.",
    ];

    public static void Map(RouteGroupBuilder router, Database db, AppConfig config, AiServices ai)
    {
        // Danh sách tệp âm thanh/video và lịch hẹn chuyên gia của nhóm mà người dùng được xem.
        router.MapGet("/ai/interview-transcript/sources", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var q = GroupQuery.ParseObj(ctx.Query());
            var scope = await AiScope.Group(db, user, q.Str("groupId")!);
            var files = await MediaFiles(db, user, scope.GroupId);
            var appointments = await db.Rows(
                "SELECT TOP(30) a.id,a.starts_at AS startsAt,a.ends_at AS endsAt,a.status,e.id AS requestId,e.title AS requestTitle,x.display_name AS expertName FROM dbo.expert_appointments a JOIN dbo.evaluation_requests e ON e.id=a.request_id JOIN dbo.users x ON x.id=e.expert_id WHERE e.group_id=@groupId AND a.status<>'Cancelled' AND (e.student_id=@userId OR (@teacher=1 AND e.status<>'Draft')) ORDER BY a.starts_at DESC",
                new { groupId = scope.GroupId, userId = user.Id, teacher = scope.IsTeacher });
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj
            {
                ["files"] = files.Cast<object?>().ToList(),
                ["appointments"] = appointments.Cast<object?>().ToList(),
                ["extensions"] = InterviewPipeline.MediaExtensions.Cast<object?>().ToList(),
                ["maxMinutes"] = InterviewPipeline.MaxMinutes,
                ["whisperReady"] = File.Exists(ai.Config.WhisperModelPath),
                ["ffmpegReady"] = InterviewPipeline.ResolveFfmpeg(ai.Config.FfmpegPath) is not null,
                ["language"] = ai.Config.WhisperLanguage,
                ["busy"] = Active.Count,
            });
        }).Use(Gates.Roles("student", "lecturer"));

        // Lịch sử các lần chép lời của nhóm (mới nhất trước).
        router.MapGet("/ai/interview-transcript/runs", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var q = GroupQuery.ParseObj(ctx.Query());
            var scope = await AiScope.Group(db, user, q.Str("groupId")!);
            await RepairStale(db, scope.GroupId);
            var items = await db.Rows(
                "SELECT TOP(30) r.id,r.status,r.target_id AS targetId,r.created_at AS createdAt,r.completed_at AS completedAt,r.error_code AS errorCode,r.review_state AS reviewState,u.display_name AS requestedByName,JSON_VALUE(r.result_json,'$.source.name') AS name,JSON_VALUE(r.result_json,'$.revisionOf') AS revisionOf,TRY_CAST(JSON_VALUE(r.result_json,'$.progress') AS int) AS progress FROM dbo.ai_runs r JOIN dbo.users u ON u.id=r.requested_by WHERE r.feature=@feature AND r.group_id=@groupId AND (@targetId IS NULL OR r.target_id=@targetId) ORDER BY r.created_at DESC",
                new { feature = Feature, groupId = scope.GroupId, targetId = q.Str("attachmentId") });
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj { ["items"] = items.Cast<object?>().ToList() });
        }).Use(Gates.Roles("student", "lecturer"));

        // Lần chép lời gần nhất của nhóm (hoặc của một tệp), null nếu chưa có.
        router.MapGet("/ai/interview-transcript/latest", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var q = GroupQuery.ParseObj(ctx.Query());
            var scope = await AiScope.Group(db, user, q.Str("groupId")!);
            await RepairStale(db, scope.GroupId);
            ctx.CacheControl("private, no-store");
            return Http.Json(await AiStore.Latest(db, Feature, q.Str("attachmentId"), scope.GroupId));
        }).Use(Gates.Roles("student", "lecturer"));

        // Bắt đầu chép lời (chạy nền). 202 + run Running; frontend thăm dò /ai/runs/{id}.
        router.MapPost("/ai/interview-transcript", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var input = StartInput.ParseObj(ctx.Body());
            var scope = await AiScope.Group(db, user, input.Str("groupId")!);
            var file = await FileService.AttachmentAccess(db, user, input.Str("attachmentId")!);
            Errors.Ensure(file.Str("status") == "Clean", 409, "FILE_NOT_CLEAN",
                "Tệp chưa qua kiểm tra an toàn nên AI chưa đọc được.");
            Errors.Ensure(InterviewPipeline.IsMedia(file.Str("name"), file.Str("mime")), 422, "AI_FILE_TYPE",
                "Chỉ chép lời được tệp âm thanh/video (MP3, M4A, WAV, MP4, WEBM…).");
            var source = FileService.Join(FileService.StorageDirectory(config), file.Str("storageName")!);
            Errors.Ensure(File.Exists(source), 404, "NOT_FOUND", "Không tìm thấy nội dung tệp.");

            Obj? appointment = null;
            if (input.Str("appointmentId") is { } appointmentId)
            {
                appointment = await db.One(
                    "SELECT a.id,a.starts_at AS startsAt,a.ends_at AS endsAt,a.status,e.title AS requestTitle,x.display_name AS expertName FROM dbo.expert_appointments a JOIN dbo.evaluation_requests e ON e.id=a.request_id JOIN dbo.users x ON x.id=e.expert_id WHERE a.id=@appointmentId AND e.group_id=@groupId AND (e.student_id=@userId OR (@teacher=1 AND e.status<>'Draft'))",
                    new { appointmentId, groupId = scope.GroupId, userId = user.Id, teacher = scope.IsTeacher });
                Errors.Ensure(appointment is not null, 404, "NOT_FOUND", "Không tìm thấy lịch hẹn chuyên gia của nhóm.");
            }

            var model = ai.Config.WhisperModelPath;
            Errors.Ensure(File.Exists(model), 503, "AI_WHISPER_MODEL_MISSING", InterviewPipeline.ModelMissingMessage(model));
            var ffmpeg = InterviewPipeline.ResolveFfmpeg(ai.Config.FfmpegPath);
            Errors.Ensure(ffmpeg is not null, 503, "AI_FFMPEG_MISSING",
                "Máy chủ chưa có ffmpeg để đọc âm thanh/video. Cài ffmpeg (ví dụ choco install ffmpeg) hoặc đặt FFMPEG_PATH.");

            var language = input.Str("language") ?? ai.Config.WhisperLanguage;
            var digest = AiStore.Digest("interview-v1", file.Str("id"), file.Get("size"), appointment?.Str("id"), language,
                Path.GetFileName(model));
            await RepairStale(db, scope.GroupId);

            // Đang chạy cho cùng tệp: trả lại việc đó thay vì xếp thêm.
            var running = await db.One(
                "SELECT TOP(1) id FROM dbo.ai_runs WHERE feature=@feature AND group_id=@groupId AND target_id=@targetId AND status='Running' ORDER BY created_at DESC",
                new { feature = Feature, groupId = scope.GroupId, targetId = file.Str("id") });
            if (running?.Str("id") is { } runningId && Active.ContainsKey(runningId))
                return Http.Json(await AiStore.Get(db, runningId), 202);

            if (!input.Truthy("refresh"))
            {
                // Kết quả cũ (kể cả bản hiệu chỉnh – cùng digest) để không chép lời lại.
                var cached = await db.One(
                    "SELECT TOP(1) id FROM dbo.ai_runs WHERE feature=@feature AND group_id=@groupId AND target_id=@targetId AND status='Completed' AND input_digest=@digest ORDER BY created_at DESC",
                    new { feature = Feature, groupId = scope.GroupId, targetId = file.Str("id"), digest });
                if (cached?.Str("id") is { } cachedId)
                    return Http.Json((await AiStore.Get(db, cachedId))!.With(("cached", true)));
            }

            Errors.Ensure(Active.Count < MaxQueued, 429, "AI_BUSY",
                "Máy chủ đang chép lời nhiều bản ghi. Hãy thử lại sau ít phút.");
            var runId = await AiStore.Start(db, new AiRunRequest(Feature, user, GroupId: scope.GroupId, CourseId: scope.CourseId,
                TargetType: "attachment", TargetId: file.Str("id"), InputDigest: digest));
            var sourceInfo = new Obj
            {
                ["attachmentId"] = file.Str("id"),
                ["name"] = file.Str("name"),
                ["mime"] = file.Str("mime"),
                ["size"] = file.Get("size"),
                ["appointment"] = appointment,
            };
            var job = new Job(db, ai, runId, user.Id, scope.GroupId, source, ffmpeg!, model, language, sourceInfo);
            await job.Report("queued", 0, Active.IsEmpty ? "Đang chuẩn bị…" : "Đang chờ lượt chép lời trước hoàn tất…", force: true);
            Active[runId] = 1;
            _ = Task.Run(job.Run);
            return Http.Json(await AiStore.Get(db, runId), 202);
        }).Use(Gates.Roles("student", "lecturer"));

        // Lưu bản hiệu chỉnh (nhãn người nói, gán lượt, xác nhận việc cần làm) thành lần chạy mới.
        router.MapPost("/ai/interview-transcript/{id}/revision", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = RevisionInput.ParseObj(ctx.Body());
            var run = await AiStore.Visible(db, user, id);
            Errors.Ensure(run.Str("feature") == Feature && run.Str("status") == "Completed" && run.O("result") is not null,
                409, "AI_RUN_NOT_READY", "Bản chép lời chưa hoàn tất nên chưa sửa được.");
            var scope = await AiScope.Group(db, user, run.Str("groupId")!);
            var baseRun = await db.One("SELECT input_digest AS digest,model FROM dbo.ai_runs WHERE id=@id", new { id });
            var result = ApplyRevision(run.O("result")!, input, id);
            var saved = await AiStore.Execute(db,
                new AiRunRequest(Feature, user, GroupId: scope.GroupId, CourseId: scope.CourseId, TargetType: "attachment",
                    TargetId: run.Str("targetId"), InputDigest: baseRun?.Str("digest") ?? "", Refresh: true),
                () => Task.FromResult(new AiOutcome(result, "whisper", baseRun?.Str("model") ?? "")));
            return Http.Json(saved, 201);
        }).Use(Gates.Roles("student", "lecturer"));

        // Xuất bản chép lời (TXT gộp theo lượt nói hoặc phụ đề SRT).
        router.MapGet("/ai/interview-transcript/{id}/export", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var format = ExportQuery.ParseObj(ctx.Query()).Str("format")!;
            var run = await AiStore.Visible(db, user, id);
            Errors.Ensure(run.Str("feature") == Feature && run.O("result") is { } r && r.Arr("segments") is not null,
                404, "NOT_FOUND", "Không tìm thấy bản chép lời.");
            var result = run.O("result")!;
            var lines = InterviewAnalysis.Lines(result);
            var name = result.O("source")?.Str("name") ?? "phong-van";
            var text = format == "srt"
                ? InterviewAnalysis.Srt(lines)
                : InterviewAnalysis.PlainText("Bản chép lời phỏng vấn – " + name + " (gợi ý của AI, cần tự kiểm tra)", lines);
            var stem = new string(Path.GetFileNameWithoutExtension(name).Select(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_' ? c : '-').ToArray()).Trim('-');
            if (stem.Length == 0) stem = "phong-van";
            ctx.CacheControl("private, no-store");
            ctx.Response.Headers.ContentDisposition = "attachment; filename=\"" + stem + "." + format + "\"";
            return Http.Text("\uFEFF" + text, format == "srt" ? "application/x-subrip; charset=utf-8" : "text/plain; charset=utf-8");
        }).Use(Gates.Roles("student", "lecturer"));
    }

    // ---------------------------------------------------------------- Tệp nguồn

    /// <summary>Tệp âm thanh/video người dùng đọc được: tệp của mình, tệp gửi trong chat nhóm, tệp của yêu cầu chuyên gia của nhóm.</summary>
    private static async Task<List<Obj>> MediaFiles(Database db, CurrentUser user, string groupId)
    {
        var rows = await db.Rows(
            "SELECT TOP(200) f.id,f.original_name AS name,f.mime,f.byte_size AS size,f.created_at AS createdAt,f.owner_id AS ownerId,CASE WHEN f.owner_id=@userId THEN 'mine' WHEN EXISTS(SELECT 1 FROM dbo.chat_messages m WHERE m.attachment_id=f.id AND m.group_id=@groupId) THEN 'chat' ELSE 'expert' END AS origin FROM dbo.attachments f WHERE f.status='Clean' AND (f.mime LIKE 'audio/%' OR f.mime LIKE 'video/%' OR f.original_name LIKE '%.mp3' OR f.original_name LIKE '%.m4a' OR f.original_name LIKE '%.wav' OR f.original_name LIKE '%.mp4' OR f.original_name LIKE '%.webm' OR f.original_name LIKE '%.ogg' OR f.original_name LIKE '%.mov' OR f.original_name LIKE '%.mkv' OR f.original_name LIKE '%.aac' OR f.original_name LIKE '%.flac' OR f.original_name LIKE '%.opus') AND (f.owner_id=@userId OR EXISTS(SELECT 1 FROM dbo.chat_messages m WHERE m.attachment_id=f.id AND m.group_id=@groupId AND m.recalled_at IS NULL) OR EXISTS(SELECT 1 FROM dbo.evaluation_attachments ea JOIN dbo.evaluation_requests e ON e.id=ea.request_id WHERE ea.attachment_id=f.id AND e.group_id=@groupId)) ORDER BY f.created_at DESC",
            new { userId = user.Id, groupId });
        var list = new List<Obj>();
        foreach (var row in rows)
        {
            if (!InterviewPipeline.IsMedia(row.Str("name"), row.Str("mime"))) continue;
            if (!string.Equals(row.Str("ownerId"), user.Id, StringComparison.OrdinalIgnoreCase))
            {
                try { await FileService.AttachmentAccess(db, user, row.Str("id")!); }
                catch (AppError) { continue; }
            }
            list.Add(row.Without("ownerId"));
            if (list.Count >= 50) break;
        }
        return list;
    }

    /// <summary>Lần chạy "Running" không còn tiến trình (máy chủ khởi động lại) → Failed AI_INTERRUPTED.</summary>
    private static async Task RepairStale(Database db, string groupId)
    {
        var running = await db.Rows(
            "SELECT id FROM dbo.ai_runs WHERE feature=@feature AND group_id=@groupId AND status='Running' AND created_at<DATEADD(MINUTE,-2,SYSUTCDATETIME())",
            new { feature = Feature, groupId });
        foreach (var row in running)
            if (row.Str("id") is { } id && !Active.ContainsKey(id))
                await AiStore.Fail(db, id, "AI_INTERRUPTED");
    }

    // ---------------------------------------------------------------- Bản hiệu chỉnh

    /// <summary>Áp nhãn người nói/gán lượt/xác nhận việc lên bản sao kết quả gốc (không đổi nội dung chép lời).</summary>
    public static Obj ApplyRevision(Obj original, Obj input, string baseRunId)
    {
        var result = (Obj)Js.Parse(Js.Stringify(original))!;
        var segments = result.Arr("segments") ?? [];
        var assignments = input.Strings("assignments");
        Errors.Ensure(assignments.Count == segments.Count, 422, "VALIDATION",
            "Danh sách gán người nói phải khớp số đoạn của bản chép lời.");
        var oldSpeakers = (result.Arr("speakers") ?? []).OfType<Obj>().ToDictionary(s => s.Str("id") ?? "", StringComparer.Ordinal);
        var speakers = new List<object?>();
        var ids = new HashSet<string>(StringComparer.Ordinal);
        foreach (var s in (input.Arr("speakers") ?? []).OfType<Obj>())
        {
            var sid = s.Str("id")!;
            Errors.Ensure(ids.Add(sid), 422, "VALIDATION", "Mã người nói bị trùng.");
            speakers.Add(new Obj
            {
                ["id"] = sid,
                ["label"] = s.Str("label"),
                ["role"] = oldSpeakers.TryGetValue(sid, out var old) ? old.Str("role") ?? "unknown" : "custom",
            });
        }
        Errors.Ensure(assignments.All(ids.Contains), 422, "VALIDATION", "Có đoạn được gán cho người nói không có trong danh sách.");
        var turn = 0;
        string? previous = null;
        for (var i = 0; i < segments.Count; i++)
        {
            if (segments[i] is not Obj seg) continue;
            if (previous is not null && previous != assignments[i]) turn++;
            seg["speaker"] = assignments[i];
            seg["turn"] = turn;
            previous = assignments[i];
        }
        result["speakers"] = speakers;

        var edits = (input.Arr("actionItems") ?? []).OfType<Obj>().ToDictionary(a => a.Str("id")!, StringComparer.Ordinal);
        var items = (result.Arr("actionItems") ?? []).OfType<Obj>().ToList();
        Errors.Ensure(edits.Keys.All(k => items.Any(a => a.Str("id") == k)), 422, "VALIDATION",
            "Có việc cần làm không thuộc bản chép lời này.");
        foreach (var item in items)
        {
            if (!edits.TryGetValue(item.Str("id") ?? "", out var edit)) continue;
            item["text"] = edit.Str("text");
            item["priority"] = edit.Str("priority");
            item["confirmed"] = edit.Truthy("confirmed") && !edit.Truthy("dismissed");
            item["dismissed"] = edit.Truthy("dismissed");
        }
        result["actionItems"] = items.Cast<object?>().ToList();
        result["revisionOf"] = baseRunId;
        result["editedAt"] = DateTime.UtcNow;
        result["progress"] = 100;
        result["stage"] = "done";
        return result;
    }

    // ---------------------------------------------------------------- Việc chạy nền

    private sealed class Job(Database db, AiServices ai, string runId, string userId, string groupId, string source,
        string ffmpeg, string model, string language, Obj sourceInfo)
    {
        private readonly SemaphoreSlim writeLock = new(1, 1);
        private int lastPercent = -1;
        private string lastStage = "";
        private DateTime lastWrite = DateTime.MinValue;
        private long? durationMs;

        private static readonly Dictionary<string, string> Messages = new(StringComparer.Ordinal)
        {
            ["convert"] = "Đang tách âm thanh bằng ffmpeg…",
            ["transcribe"] = "Whisper đang chép lời…",
            ["speakers"] = "Đang tách lượt nói…",
            ["analyze"] = "Đang tổng hợp nhận xét và việc cần làm…",
        };

        public async Task Report(string stage, double fraction, string? message = null, bool force = false)
        {
            var percent = InterviewAnalysis.OverallProgress(stage, fraction);
            if (!force && stage == lastStage && (percent - lastPercent < 2 || DateTime.UtcNow - lastWrite < TimeSpan.FromSeconds(1.5)))
                return;
            await writeLock.WaitAsync();
            try
            {
                if (!force && stage == lastStage && percent <= lastPercent) return;
                lastPercent = percent;
                lastStage = stage;
                lastWrite = DateTime.UtcNow;
                var state = new Obj
                {
                    ["progress"] = percent,
                    ["stage"] = stage,
                    ["message"] = message ?? Messages.GetValueOrDefault(stage, ""),
                    ["durationMs"] = durationMs,
                    ["updatedAt"] = DateTime.UtcNow,
                    ["source"] = sourceInfo,
                };
                await db.Exec("UPDATE dbo.ai_runs SET result_json=@result WHERE id=@id AND status='Running'",
                    new { id = runId, result = Js.Stringify(state) });
            }
            catch (Exception) { /* Tiến độ chỉ để hiển thị. */ }
            finally { writeLock.Release(); }
        }

        private void Progress(string stage, double fraction) => _ = Report(stage, fraction);

        public async Task Run()
        {
            var temp = Path.Combine(Path.GetTempPath(), "pd-interview-" + runId);
            try
            {
                await Gate.WaitAsync();
                try
                {
                    Directory.CreateDirectory(temp);
                    var wav = Path.Combine(temp, "audio.wav");
                    await Report("convert", 0, force: true);
                    durationMs = await InterviewPipeline.ConvertToWav(ffmpeg, source, wav, f => Progress("convert", f), CancellationToken.None);
                    await Report("transcribe", 0, force: true);
                    var raw = await InterviewPipeline.Transcribe(model, language, wav, f => Progress("transcribe", f), CancellationToken.None);
                    TryDelete(temp);
                    await Report("speakers", 0, force: true);
                    var segments = InterviewAnalysis.Clean(raw);
                    var speakerSegments = InterviewAnalysis.AssignSpeakers(segments);
                    await Report("analyze", 0, force: true);
                    var analysis = await Analyze(ai, segments, speakerSegments, f => Progress("analyze", f));
                    var result = Build(segments, speakerSegments, analysis);
                    var label = "whisper " + Path.GetFileNameWithoutExtension(model) +
                        (analysis.Engine == "ollama" ? " · " + ai.Config.Model : "");
                    await AiStore.Complete(db, runId, new AiOutcome(result, "whisper", AiStore.Truncate(label, 120)));
                    var actions = analysis.Actions.Count;
                    await AiStore.Alert(db, ai.Events, userId, groupId, Feature, "info", "Đã chép lời phỏng vấn",
                        (sourceInfo.Str("name") ?? "Bản ghi") + ": " + segments.Count + " đoạn, " + actions +
                        " việc cần sửa/bổ sung gợi ý. Hãy kiểm tra và xác nhận.",
                        "/lam-viec/tro-ly-ai?chuc-nang=" + Feature + "&nhom=" + groupId + "&run=" + runId,
                        "interview-done:" + runId, runId);
                }
                finally
                {
                    Gate.Release();
                }
            }
            catch (Exception error)
            {
                var code = error is AppError app ? app.Code ?? "AI_FAILED" : "AI_FAILED";
                var message = error is AppError ? error.Message : "Chép lời không thành công do lỗi máy chủ.";
                try
                {
                    var state = new Obj
                    {
                        ["progress"] = Math.Max(0, lastPercent),
                        ["stage"] = "failed",
                        ["message"] = message,
                        ["error"] = message,
                        ["updatedAt"] = DateTime.UtcNow,
                        ["source"] = sourceInfo,
                    };
                    await db.Exec("UPDATE dbo.ai_runs SET result_json=@result WHERE id=@id AND status='Running'",
                        new { id = runId, result = Js.Stringify(state) });
                    await AiStore.Fail(db, runId, code);
                }
                catch (Exception) { }
            }
            finally
            {
                TryDelete(temp);
                Active.TryRemove(runId, out _);
            }
        }

        private Obj Build(List<TranscriptSegment> segments, List<SpeakerSegment> speakerSegments, Analysis analysis)
        {
            var interviewer = analysis.Interviewer;
            var segmentList = speakerSegments.Select(s => (object?)new Obj
            {
                ["index"] = s.Segment.Index,
                ["startMs"] = s.Segment.StartMs,
                ["endMs"] = s.Segment.EndMs,
                ["text"] = s.Segment.Text,
                ["speaker"] = s.Speaker,
                ["turn"] = s.Turn,
                ["probability"] = s.Segment.Probability,
            }).ToList();
            return new Obj
            {
                ["progress"] = 100,
                ["stage"] = "done",
                ["source"] = sourceInfo,
                ["language"] = language,
                ["durationMs"] = durationMs,
                ["whisperModel"] = Path.GetFileName(model),
                ["analysisEngine"] = analysis.Engine,
                ["analysisNote"] = analysis.Note,
                ["speakers"] = InterviewAnalysis.SpeakerLabels(speakerSegments, interviewer).Cast<object?>().ToList(),
                ["segments"] = segmentList,
                ["summary"] = analysis.Summary,
                ["keyPoints"] = analysis.KeyPoints,
                ["keywords"] = analysis.Keywords.Cast<object?>().ToList(),
                ["actionItems"] = InterviewAnalysis.ActionItems(analysis.Actions, segments),
                ["limitations"] = Limitations.Cast<object?>().ToList(),
                ["revisionOf"] = null,
            };
        }

        private static void TryDelete(string directory)
        {
            try
            {
                if (Directory.Exists(directory)) Directory.Delete(directory, recursive: true);
            }
            catch (Exception) { }
        }
    }

    // ---------------------------------------------------------------- Tổng hợp bằng mô hình (hoặc quy tắc)

    private sealed record Analysis(string Engine, string Note, string Summary, List<object?> KeyPoints,
        List<InterviewAction> Actions, string? Interviewer, List<string> Keywords);

    private const string SystemPrompt =
        "Bạn là trợ lý của nhóm sinh viên học phần Project Design. Bạn đọc bản chép lời tự động một buổi phỏng vấn/góp ý của chuyên gia (có thể sai chính tả do nhận dạng giọng nói). " +
        "Chỉ dựa vào nội dung được cung cấp, không bịa thêm ý, số liệu hay tên người. Viết tiếng Việt có dấu, ngắn gọn. Dẫn chứng bằng mã đoạn (#số) có trong bản chép.";

    private static readonly Obj ChunkSchema = AiSchema.Object(
        ("summary", AiSchema.Str("2-3 câu tóm tắt nhận xét chính của chuyên gia trong phần này")),
        ("points", AiSchema.Arr(AiSchema.Object(("text", AiSchema.Str()), ("segments", AiSchema.Arr(AiSchema.Int(0)))), 5)),
        ("actions", AiSchema.Arr(AiSchema.Object(
            ("text", AiSchema.Str("việc nhóm cần làm, bắt đầu bằng động từ")),
            ("kind", AiSchema.Enum("revise", "add", "other")),
            ("priority", AiSchema.Enum("high", "medium", "low")),
            ("segments", AiSchema.Arr(AiSchema.Int(0)))), 8)),
        ("interviewer", AiSchema.Enum("A", "B", "unknown")));

    private static readonly Obj ReduceSchema = AiSchema.Object(
        ("summary", AiSchema.Str("4-6 câu tổng hợp nhận xét của chuyên gia")),
        ("points", AiSchema.Arr(AiSchema.Object(("text", AiSchema.Str()), ("segments", AiSchema.Arr(AiSchema.Int(0)))), 6)));

    private static async Task<Analysis> Analyze(AiServices ai, List<TranscriptSegment> segments,
        List<SpeakerSegment> speakerSegments, Action<double> progress)
    {
        var ruleInterviewer = InterviewAnalysis.GuessInterviewer(speakerSegments);
        var index = new TextTools.Index(segments.Select(s => new SearchDoc(s.Index.ToString(System.Globalization.CultureInfo.InvariantCulture), "", s.Text, s.Index)));
        var keywords = segments.Count > 0 ? index.Keywords(Enumerable.Range(0, index.Count), 8) : [];
        Analysis Rules(string note) => new("rules", note, "", [],
            InterviewAnalysis.RuleActions(speakerSegments, ruleInterviewer), ruleInterviewer, keywords);

        if (segments.Count == 0)
            return new Analysis("rules", "Không nhận ra lời nói trong bản ghi.", "", [], [], null, []);

        // Chia bản chép thành các phần vừa ngữ cảnh mô hình (tối đa 8 phần).
        var lines = speakerSegments.Select(s => "#" + s.Segment.Index + " [" + InterviewAnalysis.Clock(s.Segment.StartMs) + "] " +
            s.Speaker + ": " + s.Segment.Text).ToList();
        var total = lines.Sum(l => l.Length + 1);
        var size = Math.Clamp(total / 8 + 200, 4500, 9000);
        var chunks = new List<string>();
        var current = new StringBuilder();
        foreach (var line in lines)
        {
            if (current.Length > 0 && current.Length + line.Length + 1 > size)
            {
                chunks.Add(current.ToString());
                current.Clear();
            }
            current.AppendLine(line);
        }
        if (current.Length > 0) chunks.Add(current.ToString());
        var truncated = chunks.Count > 8;
        if (truncated) chunks = chunks.Take(8).ToList();
        var linesUsed = chunks.Sum(c => c.Count(ch => ch == '\n'));
        var coveredMs = speakerSegments[Math.Clamp(linesUsed - 1, 0, speakerSegments.Count - 1)].Segment.EndMs;

        var summaries = new List<string>();
        var points = new List<(string Text, List<int> Ids)>();
        var actions = new List<InterviewAction>();
        var votes = new Dictionary<string, int>(StringComparer.Ordinal);
        try
        {
            for (var i = 0; i < chunks.Count; i++)
            {
                progress(i / (double)(chunks.Count + (chunks.Count > 1 ? 1 : 0)));
                var prompt =
                    "Bản chép lời" + (chunks.Count > 1 ? " (phần " + (i + 1) + "/" + chunks.Count + ")" : "") +
                    ". Mỗi dòng: #mã đoạn [phút:giây] người nói A/B: nội dung. Nhãn A/B do máy đoán theo khoảng lặng, có thể sai.\n\n" +
                    chunks[i] +
                    "\nYêu cầu:\n" +
                    "- summary: 2-3 câu tóm tắt nhận xét chính của chuyên gia.\n" +
                    "- points: các vấn đề/nhận xét chính, mỗi mục một câu, kèm mã đoạn làm dẫn chứng.\n" +
                    "- actions: các việc chuyên gia đề nghị nhóm sửa đổi (revise) hoặc bổ sung (add) cho dự án, viết thành câu mệnh lệnh ngắn, kèm mã đoạn. " +
                    "priority = high nếu chuyên gia nói phải/bắt buộc/lỗi nghiêm trọng, medium nếu nên làm, low nếu chỉ gợi ý thêm. Liệt kê đầy đủ, mỗi đề nghị một mục; không có thì để mảng rỗng.\n" +
                    "- interviewer: người nói (A hoặc B) chủ yếu đặt câu hỏi; unknown nếu không rõ.";
                var answer = await ai.Ollama.ChatJson(SystemPrompt, prompt, ChunkSchema);
                if (answer.Str("summary") is { Length: > 0 } summary) summaries.Add(summary.Trim());
                foreach (var p in (answer.Arr("points") ?? []).OfType<Obj>())
                    if (p.Str("text") is { Length: > 3 } text)
                        points.Add((text.Trim(), Cite(p, text, segments.Count, index)));
                foreach (var a in (answer.Arr("actions") ?? []).OfType<Obj>())
                    if (a.Str("text") is { Length: > 3 } text)
                        actions.Add(new InterviewAction(text.Trim(), a.Str("kind") ?? "other", a.Str("priority") ?? "medium",
                            Cite(a, text, segments.Count, index), "ollama"));
                if (answer.Str("interviewer") is "A" or "B")
                    votes[answer.Str("interviewer")!] = votes.GetValueOrDefault(answer.Str("interviewer")!) + 1;
            }
            var summaryText = string.Join(" ", summaries);
            var keyPoints = points;
            if (chunks.Count > 1)
            {
                progress(chunks.Count / (double)(chunks.Count + 1));
                var reduce = await ai.Ollama.ChatJson(SystemPrompt,
                    "Tóm tắt từng phần của buổi phỏng vấn:\n" + string.Join("\n", summaries.Select((s, i) => "Phần " + (i + 1) + ": " + s)) +
                    "\n\nCác nhận xét đã ghi nhận (kèm mã đoạn):\n" +
                    string.Join("\n", points.Select(p => "- " + p.Text + " [" + string.Join(",", p.Ids.Select(x => "#" + x)) + "]")) +
                    "\n\nHãy viết summary tổng hợp cả buổi và chọn tối đa 6 points quan trọng nhất (giữ mã đoạn dẫn chứng).",
                    ReduceSchema);
                summaryText = reduce.Str("summary") is { Length: > 0 } s ? s.Trim() : summaryText;
                var reduced = (reduce.Arr("points") ?? []).OfType<Obj>()
                    .Where(p => p.Str("text") is { Length: > 3 })
                    .Select(p => (p.Str("text")!.Trim(), Cite(p, p.Str("text")!, segments.Count, index)))
                    .ToList();
                if (reduced.Count > 0) keyPoints = reduced;
            }
            progress(1);
            // Tỉ lệ câu hỏi (quy tắc) ổn định hơn mô hình nhỏ; chỉ dùng phiếu của mô hình khi quy tắc không phân biệt được.
            var interviewer = ruleInterviewer
                ?? (votes.Count > 0 ? votes.OrderByDescending(v => v.Value).First().Key : null);
            if (interviewer is not null && speakerSegments.All(s => s.Speaker != interviewer)) interviewer = null;
            var merged = Dedupe(actions);
            var note = truncated
                ? "Bản ghi dài: mô hình chỉ tổng hợp khoảng " + InterviewAnalysis.Clock(coveredMs) + " đầu; phần sau chỉ có bản chép lời."
                : "";
            // Mô hình nhỏ hay bỏ sót đề nghị: bổ sung câu góp ý bắt được bằng quy tắc ở những đoạn mô hình chưa dẫn.
            var cited = merged.SelectMany(a => a.SegmentIds).ToHashSet();
            var extra = InterviewAnalysis.RuleActions(speakerSegments, interviewer)
                .Where(a => !a.SegmentIds.Any(cited.Contains))
                .ToList();
            if (extra.Count > 0)
            {
                merged = merged.Concat(extra)
                    .OrderBy(a => Array.IndexOf(InterviewAnalysis.Priorities, a.Priority) is var p && p < 0 ? 1 : p)
                    .ThenBy(a => a.SegmentIds.FirstOrDefault())
                    .Take(20)
                    .ToList();
                note = (note + " Một số việc được bổ sung theo quy tắc từ khóa (ghi nguồn “Quy tắc từ khóa”).").Trim();
            }
            return new Analysis("ollama", note, summaryText,
                keyPoints.Take(8).Select(p => (object?)new Obj
                {
                    ["text"] = AiStore.Truncate(p.Text, 400),
                    ["segmentIds"] = p.Ids.Cast<object?>().ToList(),
                    ["startMs"] = p.Ids.Count > 0 ? segments[p.Ids[0]].StartMs : null,
                }).ToList(),
                merged, interviewer, keywords);
        }
        catch (AppError error) when (error.Status is 502 or 503 or 504)
        {
            return Rules("Mô hình ngôn ngữ cục bộ chưa sẵn sàng (" + error.Code +
                "): việc cần làm được bóc theo quy tắc từ khóa, chưa có đoạn tóm tắt.");
        }
    }

    /// <summary>Mã đoạn mô hình dẫn (lọc mã không tồn tại); không có thì tìm đoạn gần nghĩa nhất.</summary>
    private static List<int> Cite(Obj item, string text, int count, TextTools.Index index)
    {
        var ids = (item.Arr("segments") ?? []).Select(Js.ToInt).Where(i => i is not null && i >= 0 && i < count)
            .Select(i => i!.Value).Distinct().Take(3).ToList();
        if (ids.Count == 0 && InterviewAnalysis.NearestSegment(index, text) is { } nearest) ids.Add(nearest);
        return ids;
    }

    private static List<InterviewAction> Dedupe(List<InterviewAction> actions)
    {
        if (actions.Count < 2) return actions;
        var index = new TextTools.Index(actions.Select((a, i) => new SearchDoc(i.ToString(System.Globalization.CultureInfo.InvariantCulture), "", a.Text)));
        var kept = new List<int>();
        for (var i = 0; i < actions.Count; i++)
            if (kept.All(k => index.Similarity(k, i) < 0.55)) kept.Add(i);
        return kept.Select(i => actions[i])
            .OrderBy(a => Array.IndexOf(InterviewAnalysis.Priorities, a.Priority) is var p && p < 0 ? 1 : p)
            .ThenBy(a => a.SegmentIds.FirstOrDefault())
            .Take(20)
            .ToList();
    }
}
