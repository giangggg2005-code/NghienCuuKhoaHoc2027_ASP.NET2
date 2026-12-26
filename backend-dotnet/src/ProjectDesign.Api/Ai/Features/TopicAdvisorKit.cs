using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>
/// Tiện ích dùng chung cho BT-AI-02/05/11: kiểm mô hình sẵn sàng, đọc lần chạy hoàn tất gần nhất,
/// làm sạch đầu ra mô hình (ép kiểu, cắt độ dài) và trích chuỗi từ kết quả JSON của chức năng khác.
/// </summary>
public static class AdvisorKit
{
    /// <summary>Mô hình văn bản đã sẵn sàng (Ollama chạy và có mô hình mặc định).</summary>
    public static async Task<bool> ModelReady(AiServices ai, CancellationToken cancel)
    {
        if (!ai.Config.Enabled) return false;
        var status = await ai.Ollama.Status(cancel);
        return status.Truthy("available") && status.Truthy("modelReady");
    }

    /// <summary>Lỗi do mô hình (tắt, quá giờ, JSON hỏng): phần quy tắc vẫn trả về với engine "rules".</summary>
    public static bool IsModelFailure(AppError error) =>
        error.Code is "AI_UNAVAILABLE" or "AI_DISABLED" or "AI_TIMEOUT" or "AI_BAD_OUTPUT";

    /// <summary>Lần chạy hoàn tất gần nhất (lọc theo đối tượng/nhóm/người yêu cầu/loại đối tượng).</summary>
    public static async Task<Obj?> LatestCompleted(Database db, string feature, string? targetId = null,
        string? groupId = null, string? requestedBy = null, string? targetType = null)
    {
        var row = await db.One(
            "SELECT TOP(1) id FROM dbo.ai_runs WHERE feature=@feature AND status='Completed' AND (@targetId IS NULL OR target_id=@targetId) AND (@groupId IS NULL OR group_id=@groupId) AND (@userId IS NULL OR requested_by=@userId) AND (@targetType IS NULL OR target_type=@targetType) ORDER BY created_at DESC",
            new { feature, targetId, groupId, userId = requestedBy, targetType });
        return row is null ? null : await AiStore.Get(db, row.Str("id")!);
    }

    /// <summary>Chuỗi đã cắt gọn từ đầu ra mô hình (không phải chuỗi → rỗng).</summary>
    public static string Text(Obj? source, string key, int max = 600)
    {
        var value = source?.Get(key) is string s ? s.Trim() : "";
        return AiStore.Truncate(value, max);
    }

    /// <summary>Danh sách chuỗi không rỗng, bỏ trùng, giới hạn số mục và độ dài.</summary>
    public static List<object?> Strings(Obj? source, string key, int maxItems = 6, int maxLength = 300)
    {
        var list = new List<object?>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var item in source?.Arr(key) ?? [])
        {
            if (item is not string s || s.Trim().Length == 0) continue;
            var text = AiStore.Truncate(s.Trim(), maxLength);
            if (!seen.Add(TextTools.Fold(text).Trim())) continue;
            list.Add(text);
            if (list.Count >= maxItems) break;
        }
        return list;
    }

    /// <summary>Giá trị enum hợp lệ hoặc giá trị mặc định.</summary>
    public static string Pick(Obj? source, string key, string[] allowed, string fallback)
    {
        var value = source?.Str(key);
        return value is not null && allowed.Contains(value) ? value : fallback;
    }

    private static readonly System.Text.RegularExpressions.Regex IsoDate =
        new(@"^\d{4}-\d{2}-\d{2}([T ][\d:.]+Z?)?$", System.Text.RegularExpressions.RegexOptions.CultureInvariant);

    private static readonly HashSet<string> SkipKeys = new(StringComparer.OrdinalIgnoreCase)
    {
        "id", "path", "url", "href", "groupId", "courseId", "runId", "attachmentId", "reportId", "taskId",
        "milestoneId", "userId", "createdAt", "updatedAt", "completedAt", "dueAt", "startsAt", "endsAt", "engine",
        "model", "severity", "status", "kind", "type", "code", "key",
    };

    /// <summary>
    /// Trích mọi chuỗi văn bản có nghĩa trong một kết quả JSON (cấu trúc do chức năng khác định nghĩa nên đọc
    /// phòng thủ): bỏ khóa kỹ thuật, chuỗi giống GUID/ngày/URL, chuỗi quá ngắn.
    /// </summary>
    public static List<string> ExtractStrings(object? value, int maxItems = 60)
    {
        var output = new List<string>();
        Walk(value, null, output, maxItems, 0);
        return output;
    }

    private static void Walk(object? value, string? key, List<string> output, int maxItems, int depth)
    {
        if (output.Count >= maxItems || depth > 8) return;
        switch (value)
        {
            case string s:
                if (key is not null && SkipKeys.Contains(key)) return;
                var text = s.Trim();
                if (text.Length < 12 || Z.IsUuid(text) || text.StartsWith("http", StringComparison.OrdinalIgnoreCase) ||
                    text.StartsWith('/') || IsoDate.IsMatch(text)) return;
                if (!text.Any(char.IsLetter)) return;
                output.Add(AiStore.Truncate(text, 400));
                return;
            case Obj obj:
                foreach (var (k, v) in obj) Walk(v, k, output, maxItems, depth + 1);
                return;
            case List<object?> list:
                foreach (var item in list) Walk(item, key, output, maxItems, depth + 1);
                return;
        }
    }
}
