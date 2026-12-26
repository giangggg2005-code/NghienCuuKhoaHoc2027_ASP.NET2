using System.Text;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai;

/// <summary>
/// Client HTTP tối giản cho Ollama cục bộ (/api/tags, /api/chat). Mọi lời gọi đi qua một hàng đợi
/// (mặc định 1 yêu cầu cùng lúc) vì GPU máy chủ nhỏ; lỗi kết nối thành 503 AI_UNAVAILABLE.
/// Kết quả có cấu trúc dùng "format" = JSON Schema của Ollama rồi được kiểm lại bằng Js.Parse.
/// </summary>
public sealed class OllamaClient(AiConfig config, HttpClient http)
{
    private readonly SemaphoreSlim gate = new(1, 1);
    private Dictionary<string, List<string>>? capabilities;
    private DateTime capabilitiesAt;

    public AiConfig Config => config;

    /// <summary>{ available, model, visionModel, modelReady, visionReady, models: [] }</summary>
    public async Task<Obj> Status(CancellationToken cancel = default)
    {
        var result = new Obj
        {
            ["enabled"] = config.Enabled,
            ["available"] = false,
            ["model"] = config.Model,
            ["visionModel"] = config.VisionModel,
            ["modelReady"] = false,
            ["visionReady"] = false,
            ["models"] = new List<object?>(),
        };
        if (!config.Enabled) return result;
        try
        {
            var models = await Models(cancel, force: true);
            result["available"] = true;
            result["models"] = models.Keys.OrderBy(k => k, StringComparer.Ordinal).Cast<object?>().ToList();
            result["modelReady"] = models.ContainsKey(config.Model);
            result["visionReady"] = models.TryGetValue(config.VisionModel, out var caps) && caps.Contains("vision");
        }
        catch (Exception) { /* Ollama chưa chạy: available=false. */ }
        return result;
    }

    private async Task<Dictionary<string, List<string>>> Models(CancellationToken cancel, bool force = false)
    {
        if (!force && capabilities is not null && DateTime.UtcNow - capabilitiesAt < TimeSpan.FromMinutes(5))
            return capabilities;
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancel);
        timeout.CancelAfter(TimeSpan.FromSeconds(5));
        var text = await http.GetStringAsync(new Uri(config.OllamaUrl, "/api/tags"), timeout.Token);
        var models = new Dictionary<string, List<string>>(StringComparer.Ordinal);
        foreach (var item in (Js.Parse(text) as Obj)?.Arr("models") ?? [])
            if (item is Obj model && model.Str("name") is { } name)
                models[name] = (model.Arr("capabilities") ?? []).Select(Js.JsString).ToList();
        capabilities = models;
        capabilitiesAt = DateTime.UtcNow;
        return models;
    }

    /// <summary>
    /// Gọi mô hình và trả về đối tượng JSON theo <paramref name="schema"/> (JSON Schema). Thử lại một lần nếu
    /// mô hình trả JSON hỏng. images: ảnh PNG/JPEG cho mô hình thị giác (dùng VisionModel).
    /// </summary>
    public async Task<Obj> ChatJson(string system, string user, Obj schema, IReadOnlyList<byte[]>? images = null,
        double temperature = 0.2, CancellationToken cancel = default)
    {
        for (var attempt = 0; ; attempt++)
        {
            var content = await Chat(system, attempt == 0 ? user : user + "\n\nChỉ trả về một đối tượng JSON hợp lệ đúng lược đồ.",
                schema, images, temperature, cancel);
            if (TryParseObject(content, out var value)) return value;
            if (attempt >= 1)
                throw new AppError(502, "AI_BAD_OUTPUT", "Mô hình AI trả kết quả không đúng định dạng. Hãy thử lại.");
        }
    }

    /// <summary>Trả lời dạng văn bản tự do (trợ lý hỏi đáp).</summary>
    public Task<string> ChatText(string system, IReadOnlyList<(string Role, string Content)> messages,
        double temperature = 0.3, CancellationToken cancel = default) =>
        Send(Body(config.Model, system, messages, null, null, temperature), cancel);

    private Task<string> Chat(string system, string user, Obj? schema, IReadOnlyList<byte[]>? images,
        double temperature, CancellationToken cancel) =>
        Send(Body(images is { Count: > 0 } ? config.VisionModel : config.Model, system, [("user", user)], images, schema, temperature),
            cancel);

    private Obj Body(string model, string system, IReadOnlyList<(string Role, string Content)> messages,
        IReadOnlyList<byte[]>? images, Obj? schema, double temperature)
    {
        var list = new List<object?> { new Obj { ["role"] = "system", ["content"] = system } };
        for (var i = 0; i < messages.Count; i++)
        {
            var message = new Obj { ["role"] = messages[i].Role, ["content"] = messages[i].Content };
            if (i == messages.Count - 1 && images is { Count: > 0 })
                message["images"] = images.Select(b => (object?)Convert.ToBase64String(b)).ToList();
            list.Add(message);
        }
        var body = new Obj
        {
            ["model"] = model,
            ["messages"] = list,
            ["stream"] = false,
            ["keep_alive"] = "10m",
            ["options"] = new Obj { ["temperature"] = temperature, ["num_ctx"] = config.ContextTokens, ["num_predict"] = config.MaxOutputTokens },
        };
        if (schema is not null) body["format"] = schema;
        return body;
    }

    private async Task<string> Send(Obj body, CancellationToken cancel)
    {
        if (!config.Enabled)
            throw new AppError(503, "AI_DISABLED", "Trợ lý AI đang tắt trên máy chủ (AI_ENABLED=false).");
        var model = body.Str("model")!;
        Dictionary<string, List<string>> models;
        try { models = await Models(cancel); }
        catch (Exception error) when (error is HttpRequestException or TaskCanceledException)
        {
            throw Unavailable(model);
        }
        if (!models.TryGetValue(model, out var caps)) throw Unavailable(model);
        // Mô hình có chế độ suy luận: tắt để trả lời nhanh và JSON gọn.
        if (caps.Contains("thinking")) body["think"] = false;

        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancel);
        timeout.CancelAfter(TimeSpan.FromSeconds(config.TimeoutSeconds));
        await gate.WaitAsync(timeout.Token);
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, new Uri(config.OllamaUrl, "/api/chat"))
            {
                Content = new StringContent(Js.Stringify(body), Encoding.UTF8, "application/json"),
            };
            using var response = await http.SendAsync(request, timeout.Token);
            var text = await response.Content.ReadAsStringAsync(timeout.Token);
            if (!response.IsSuccessStatusCode) throw Unavailable(model);
            return (Js.Parse(text) as Obj)?.O("message")?.Str("content") ?? "";
        }
        catch (Exception error) when (error is HttpRequestException or TaskCanceledException or OperationCanceledException)
        {
            if (cancel.IsCancellationRequested) throw;
            throw new AppError(504, "AI_TIMEOUT", "Mô hình AI xử lý quá lâu. Hãy thử lại với nội dung ngắn hơn.");
        }
        finally { gate.Release(); }
    }

    private static AppError Unavailable(string model) =>
        new(503, "AI_UNAVAILABLE",
            "Mô hình AI cục bộ chưa sẵn sàng. Hãy bật Ollama trên máy chủ và tải mô hình " + model + ".");

    public static bool TryParseObject(string content, out Obj value)
    {
        value = new Obj();
        var text = content.Trim();
        // Một số mô hình bọc JSON trong ```json ... ```.
        var start = text.IndexOf('{');
        var end = text.LastIndexOf('}');
        if (start < 0 || end <= start) return false;
        try
        {
            if (Js.Parse(text[start..(end + 1)]) is Obj parsed)
            {
                value = parsed;
                return true;
            }
        }
        catch (Exception) { }
        return false;
    }
}
