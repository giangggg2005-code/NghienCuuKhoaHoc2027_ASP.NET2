using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Hub;

/// <summary>
/// Port of backend/src/ai/interview-documents.js (commit f378870): nội dung tài liệu Word tổng hợp từ nội dung trao
/// đổi phỏng vấn, revision bất biến nối theo parent và hạn mức 20 tài liệu/ngày/tài khoản.
/// </summary>
public static class InterviewDocuments
{
    public static readonly ObjectSchema DocumentInput = Z.Object(
        ("title", Z.String().Trim().Min(2).Max(200)),
        ("transcript", Z.String().Trim().Min(10).Max(30000))).Strict();

    public static readonly ObjectSchema RevisionInput = Z.Object(
        ("version", Z.Number().Int().Positive()),
        ("acceptedAdditions", Z.Array(Z.Object(
                ("section", Z.Enum("questions", "answers", "summary")),
                ("text", Z.String().Trim().Min(1).Max(4000)),
                ("sourceText", Z.String().Trim().Min(1).Max(8000))).Strict())
            .Min(1).Max(30))).Strict();

    private static readonly Dictionary<string, string> Labels = new(StringComparer.Ordinal)
    {
        ["questions"] = "Câu hỏi",
        ["answers"] = "Trả lời",
        ["summary"] = "Tổng kết",
    };

    private static List<object?> Strings(Obj content, string key) =>
        content.Arr(key) is { } list ? [.. list] : [];

    /// <summary>contentTranscript(content): giữ nhãn gốc và toàn bộ lời thoại, kể cả dòng chưa phân loại.</summary>
    public static string ContentTranscript(Obj content)
    {
        if (content.Get("transcript") is string transcript) return transcript;
        return string.Join("\n",
            Strings(content, "questions").Select(s => "Câu hỏi: " + Js.JsString(s))
                .Concat(Strings(content, "answers").Select(s => "Trả lời: " + Js.JsString(s)))
                .Concat(Strings(content, "summary").Select(s => "Tổng kết: " + Js.JsString(s))));
    }

    /// <summary>interviewDocumentContent(transcript, metadata).</summary>
    public static Obj InterviewDocumentContent(string transcript, Obj? metadata = null) =>
        AssistantEngine.ParseInterviewDialogue(transcript).Merge(new Obj
        {
            ["transcript"] = transcript,
            ["metadata"] = metadata ?? new Obj(),
            ["coverage"] = AssistantEngine.AssessCoverage(transcript, AssistantRequirements.Interview),
            ["acceptedAdditions"] = new List<object?>(),
            ["provider"] = "local",
            ["requiresReview"] = true,
        });

    /// <summary>applyDocumentAdditions(previous, additions, metadata): nội dung của revision kế tiếp.</summary>
    public static Obj ApplyDocumentAdditions(Obj previous, IReadOnlyList<Obj> additions, Obj? metadata)
    {
        var content = previous.With(
            ("metadata", metadata),
            ("questions", Strings(previous, "questions")),
            ("answers", Strings(previous, "answers")),
            ("summary", Strings(previous, "summary")),
            ("acceptedAdditions", additions.Select(a => (object?)a.With(("source", "user-supplied-transcript"))).ToList()),
            ("provider", "local"),
            ("requiresReview", true));
        var transcript = ContentTranscript(previous);
        foreach (var addition in additions)
        {
            var text = Js.JsString(addition.Get("text"));
            var section = addition.Str("section")!;
            Errors.Ensure(Js.JsString(addition.Get("sourceText")).Contains(text, StringComparison.Ordinal),
                422, "SOURCE_TEXT_MISMATCH", "Nội dung bổ sung phải trích nguyên văn từ nội dung trao đổi nguồn.");
            var list = content.Arr(section)!;
            Errors.Ensure(!list.Any(x => x is string s && s == text),
                422, "DUPLICATE_ADDITION", "Nội dung bổ sung đã có trong tài liệu.");
            list.Add(text);
            transcript += "\n" + Labels[section] + ": " + text;
        }
        Errors.Ensure(transcript.Length <= 60000, 422, "DOCUMENT_TOO_LARGE", "Nội dung tài liệu quá dài.");
        content["transcript"] = transcript;
        content["coverage"] = AssistantEngine.AssessCoverage(transcript, AssistantRequirements.Interview);
        return content;
    }

    /// <summary>documentResult(row): dạng trả về API của một revision tài liệu.</summary>
    public static Obj DocumentResult(Obj row)
    {
        var content = row.Get("contentJson") is string json ? Js.Parse(json) as Obj : row.O("content");
        var coverage = content?.O("coverage");
        return new Obj
        {
            ["id"] = row.Get("id"),
            ["requestId"] = row.Get("requestId"),
            ["parentDocumentId"] = row.Get("parentDocumentId"),
            ["version"] = row.Get("version"),
            ["title"] = row.Get("title"),
            ["fileName"] = row.Get("fileName"),
            ["createdAt"] = row.Get("createdAt"),
            ["download"] = "/api/v1/ai/documents/" + row.Str("id") + "/download",
            ["content"] = content,
            ["coverage"] = coverage?.Get("coverageScore"),
            ["missing"] = (coverage?.Arr("deviating") ?? []).OfType<Obj>().Select(d => d.Get("label")).ToList(),
            ["provider"] = "local",
            ["requiresReview"] = true,
        };
    }

    /// <summary>
    /// insertInterviewDocument(db, tx, { userId, requestId, title, content, parentDocumentId = null, version = 1 }).
    /// Khóa dòng người dùng trước khi đếm hạn mức ngày: tạo mới và revision dùng chung hạn mức.
    /// </summary>
    public static async Task<Obj> InsertInterviewDocument(
        Database db, Tx tx, string userId, string requestId, string title, Obj content,
        string? parentDocumentId = null, int version = 1)
    {
        await db.One("SELECT id FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE id=@userId", new { userId }, tx);
        var recent = await db.One(
            "SELECT COUNT(*) AS count FROM dbo.ai_documents WHERE user_id=@userId AND created_at>=CAST(CAST(SYSUTCDATETIME() AS date) AS datetime2)",
            new { userId }, tx);
        Errors.Ensure(Js.Number(recent?.Get("count") ?? 0d) < 20, 429, "RATE_LIMIT",
            "Đã tạo nhiều tài liệu trong ngày. Vui lòng thử lại sau.");
        var id = Repository.NewId();
        // PORT-NOTE: /[^\p{L}\p{N}\-_ ]/gu xét theo code point; .NET xét theo đơn vị UTF-16 nên chữ ngoài BMP bị bỏ.
        var stem = Js.Trim(Js.Re(@"[^\p{L}\p{N}\-_ ]", "g").Replace(title, ""));
        if (stem.Length > 180) stem = stem[..180];
        var fileName = (stem.Length > 0 ? stem : "Phong-van") + ".docx";
        var row = await db.One(
            "INSERT dbo.ai_documents(id,user_id,request_id,title,file_name,content_json,parent_document_id,version) OUTPUT inserted.id,inserted.request_id AS requestId,inserted.parent_document_id AS parentDocumentId,inserted.version,inserted.title,inserted.file_name AS fileName,inserted.content_json AS contentJson,inserted.created_at AS createdAt VALUES(@id,@userId,@requestId,@title,@fileName,@content,@parentDocumentId,@version)",
            new { id, userId, requestId, title, fileName, content = Js.Stringify(content), parentDocumentId, version }, tx);
        return DocumentResult(row!);
    }

    private static string Or(object? value, string fallback) =>
        value is null or JsUndefined ? fallback : Js.JsString(value);

    /// <summary>documentWordInput(doc, content): cùng bốn mục cho mọi lần tải, kể cả tài liệu cũ.</summary>
    public static Obj DocumentWordInput(Obj doc, Obj content)
    {
        var metadata = content.O("metadata") ?? new Obj();
        var coverage = content.O("coverage") ??
                       AssistantEngine.AssessCoverage(ContentTranscript(content), AssistantRequirements.Interview);
        var summary = content.Arr("summary");
        var paragraphs = new List<object?> { coverage.Get("summary") };
        foreach (var r in coverage.Arr("requirements")?.OfType<Obj>() ?? [])
            paragraphs.Add($"{Js.JsString(r.Get("label"))}: {Js.JsString(r.Get("coverage"))}/100 — {((r.Dbl("coverage") ?? double.NaN) >= 40 ? "đã có nội dung" : "cần bổ sung")}");
        paragraphs.Add("Đối chiếu từ khóa cục bộ; không chấm điểm, không xác minh lời nói hoặc nội dung video.");
        static Obj Section(string title, List<object?> lines) => new() { ["title"] = title, ["paragraphs"] = lines };
        return new Obj
        {
            ["title"] = doc.Get("title"),
            ["sections"] = new List<object?>
            {
                Section("1. Thông tin buổi phỏng vấn",
                [
                    "Yêu cầu: " + Or(doc.Get("requestId") ?? metadata.Get("requestId"), "Chưa ghi nhận"),
                    "Hình thức: " + Or(metadata.Get("mode"), "Chưa ghi nhận"),
                    "Nhóm: " + Or(metadata.Get("groupName"), "Chưa ghi nhận"),
                    "Người gửi: " + Or(metadata.Get("studentName"), "Chưa ghi nhận"),
                    "Chuyên gia: " + Or(metadata.Get("expertName"), "Chưa ghi nhận"),
                    "Phiên bản: " + Or(doc.Get("version"), "1"),
                    "Tài liệu trước: " + Or(doc.Get("parentDocumentId"), "Không có"),
                ]),
                Section("2. Tổng kết",
                    summary is { Count: > 0 } ? [.. summary] : ["Chưa có tổng kết trong nội dung nguồn."]),
                Section("3. Nội dung trao đổi",
                    Js.Re(@"\r?\n").Split(ContentTranscript(content)).Where(l => l.Length > 0).Select(l => (object?)l).ToList()),
                Section("4. Nhận xét và đối chiếu", paragraphs),
            },
        };
    }
}
