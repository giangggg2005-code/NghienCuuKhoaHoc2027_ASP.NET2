namespace ProjectDesign.Api.Ai;

/// <summary>
/// Cấu hình trợ lý AI. Mô hình chạy cục bộ qua Ollama; địa chỉ phải là loopback để nội dung học phần
/// không rời khỏi máy chủ. Whisper (nhận dạng giọng nói) và ffmpeg cũng chạy cục bộ.
/// </summary>
public sealed record AiConfig(
    bool Enabled,
    Uri OllamaUrl,
    string Model,
    string VisionModel,
    int TimeoutSeconds,
    int ContextTokens,
    string WhisperModelPath,
    string WhisperLanguage,
    string FfmpegPath)
{
    /// <summary>AI_MAX_OUTPUT_TOKENS (num_predict): caps one answer so a small model cannot ramble until the timeout.</summary>
    public int MaxOutputTokens { get; init; } = 1500;

    public static AiConfig Read(AppConfig app, Func<string, string?>? env = null)
    {
        env ??= Environment.GetEnvironmentVariable;
        string? Get(string name) => env(name) is { Length: > 0 } value ? value.Trim() : null;

        var url = new Uri(Get("OLLAMA_BASE_URL") ?? "http://127.0.0.1:11434", UriKind.Absolute);
        if (!url.IsLoopback || (url.Scheme != "http" && url.Scheme != "https"))
            throw new InvalidOperationException(
                "OLLAMA_BASE_URL chỉ được trỏ tới máy cục bộ (127.0.0.1/localhost) để dữ liệu không rời máy chủ.");
        var timeout = int.TryParse(Get("AI_TIMEOUT_SECONDS"), out var t) && t is >= 10 and <= 1800 ? t : 300;
        var context = int.TryParse(Get("AI_CONTEXT_TOKENS"), out var c) && c is >= 2048 and <= 131072 ? c : 8192;
        return new AiConfig(
            Enabled: Get("AI_ENABLED") != "false",
            OllamaUrl: url,
            Model: Get("OLLAMA_MODEL") ?? "qwen2.5:7b",
            VisionModel: Get("OLLAMA_VISION_MODEL") ?? "qwen3.5:0.8b",
            TimeoutSeconds: timeout,
            ContextTokens: context,
            WhisperModelPath: Path.GetFullPath(Get("WHISPER_MODEL_PATH")
                ?? Path.Combine(app.RepositoryRoot, "backend-dotnet", "models", "ggml-base.bin")),
            WhisperLanguage: Get("WHISPER_LANGUAGE") ?? "vi",
            FfmpegPath: Get("FFMPEG_PATH") ?? "ffmpeg")
        {
            MaxOutputTokens = int.TryParse(Get("AI_MAX_OUTPUT_TOKENS"), out var m) && m is >= 128 and <= 16384 ? m : 1500,
        };
    }
}
