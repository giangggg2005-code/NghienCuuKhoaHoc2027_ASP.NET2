using System.Diagnostics;
using System.Text;
using ProjectDesign.Api.Lib;
using Whisper.net;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>
/// Chạy ffmpeg (chuyển âm thanh/video sang WAV 16 kHz mono) và Whisper.net (chép lời) trên máy chủ.
/// Không gọi dịch vụ ngoài: ffmpeg chỉ được đọc tệp cục bộ (protocol_whitelist=file) với các bộ tách
/// định dạng âm thanh/video thông dụng (format_whitelist), nên không thể bị lợi dụng để mở URL hay playlist.
/// </summary>
public static class InterviewPipeline
{
    /// <summary>Giới hạn thời lượng một buổi phỏng vấn (phút) để giữ thời gian chép lời trong vài chục phút.</summary>
    public const int MaxMinutes = 90;

    public static readonly string[] MediaExtensions =
    [
        ".mp3", ".m4a", ".wav", ".mp4", ".webm", ".ogg", ".oga", ".opus", ".aac", ".flac", ".mov", ".mkv", ".mpeg",
        ".mpg", ".3gp", ".wma", ".wmv", ".amr",
    ];

    private const string Demuxers =
        "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,mp3,wav,w64,ogg,flac,aac,asf,mpeg,mpegts,amr,caf,aiff";

    public static bool IsMedia(string? name, string? mime)
    {
        if (mime is { } m && (m.StartsWith("audio/", StringComparison.Ordinal) || m.StartsWith("video/", StringComparison.Ordinal)))
            return true;
        return name is not null && MediaExtensions.Contains(Path.GetExtension(name).ToLowerInvariant());
    }

    /// <summary>Đường dẫn ffmpeg thực tế: đường dẫn tuyệt đối đã cấu hình, hoặc tìm trong PATH; null nếu không có.</summary>
    public static string? ResolveFfmpeg(string configured)
    {
        if (string.IsNullOrWhiteSpace(configured)) configured = "ffmpeg";
        if (Path.IsPathRooted(configured) || configured.Contains('/') || configured.Contains('\\'))
        {
            var full = Path.GetFullPath(configured);
            if (File.Exists(full)) return full;
            if (OperatingSystem.IsWindows() && File.Exists(full + ".exe")) return full + ".exe";
            return null;
        }
        var names = OperatingSystem.IsWindows() && !configured.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)
            ? new[] { configured + ".exe", configured }
            : new[] { configured };
        foreach (var dir in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries))
            foreach (var name in names)
            {
                try
                {
                    var candidate = Path.Combine(dir.Trim('"'), name);
                    if (File.Exists(candidate)) return candidate;
                }
                catch (ArgumentException) { }
            }
        // Vị trí cài bằng Chocolatey trên Windows (máy chủ dự án).
        const string choco = "C:/ProgramData/chocolatey/bin/ffmpeg.exe";
        return OperatingSystem.IsWindows() && configured == "ffmpeg" && File.Exists(choco) ? choco : null;
    }

    /// <summary>
    /// Chuyển <paramref name="input"/> sang WAV PCM 16 kHz mono. Báo tiến độ 0..1 theo thời lượng nguồn.
    /// Trả thời lượng (ms). Lỗi → AppError AI_MEDIA_UNREADABLE / AI_MEDIA_TOO_LONG / AI_FFMPEG_FAILED.
    /// </summary>
    public static async Task<long> ConvertToWav(string ffmpeg, string input, string output, Action<double>? progress,
        CancellationToken cancel)
    {
        var info = new ProcessStartInfo
        {
            FileName = ffmpeg,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8,
        };
        foreach (var arg in new[]
                 {
                     "-hide_banner", "-nostdin", "-y",
                     "-protocol_whitelist", "file",
                     "-format_whitelist", Demuxers,
                     "-i", input,
                     "-vn", "-sn", "-dn",
                     "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le",
                     "-t", ((MaxMinutes * 60) + 1).ToString(System.Globalization.CultureInfo.InvariantCulture),
                     "-f", "wav",
                     "-progress", "pipe:1", "-nostats",
                     output,
                 })
            info.ArgumentList.Add(arg);
        using var process = new Process { StartInfo = info };
        try
        {
            if (!process.Start()) throw new InvalidOperationException();
        }
        catch (Exception error) when (error is System.ComponentModel.Win32Exception or InvalidOperationException)
        {
            throw new AppError(503, "AI_FFMPEG_MISSING",
                "Không chạy được ffmpeg trên máy chủ. Hãy cài ffmpeg và đặt FFMPEG_PATH trỏ tới ffmpeg.exe.");
        }
        process.StandardInput.Close();
        long? duration = null;
        var tooLong = false;
        var errors = new StringBuilder();
        var stderr = Task.Run(async () =>
        {
            string? line;
            while ((line = await process.StandardError.ReadLineAsync()) is not null)
            {
                if (errors.Length < 16_000) errors.AppendLine(line);
                if (duration is null && InterviewAnalysis.ParseDuration(line) is { } d)
                {
                    duration = d;
                    if (d > MaxMinutes * 60_000L)
                    {
                        tooLong = true;
                        try { process.Kill(); } catch { }
                    }
                }
            }
        });
        var stdout = Task.Run(async () =>
        {
            string? line;
            while ((line = await process.StandardOutput.ReadLineAsync()) is not null)
                if (InterviewAnalysis.ParseProgressLine(line) is { } done && duration is > 0)
                    progress?.Invoke(done / (double)duration.Value);
        });
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancel);
        timeout.CancelAfter(TimeSpan.FromMinutes(15));
        try
        {
            await process.WaitForExitAsync(timeout.Token);
        }
        catch (OperationCanceledException)
        {
            try { process.Kill(true); } catch { }
            await process.WaitForExitAsync(CancellationToken.None);
            cancel.ThrowIfCancellationRequested();
            throw new AppError(504, "AI_FFMPEG_FAILED", "ffmpeg xử lý tệp quá lâu nên đã dừng.");
        }
        await Task.WhenAll(stderr, stdout);
        if (tooLong)
            throw new AppError(422, "AI_MEDIA_TOO_LONG",
                "Bản ghi dài hơn " + MaxMinutes + " phút. Hãy cắt thành các phần ngắn hơn rồi chép lời từng phần.");
        if (process.ExitCode != 0 || !File.Exists(output))
            throw new AppError(422, "AI_MEDIA_UNREADABLE",
                "Không đọc được âm thanh trong tệp. Hãy dùng MP3, M4A, WAV, MP4 hoặc WEBM có tiếng.");
        var length = InterviewAnalysis.WavDurationMs(new FileInfo(output).Length);
        if (length > MaxMinutes * 60_000L)
            throw new AppError(422, "AI_MEDIA_TOO_LONG",
                "Bản ghi dài hơn " + MaxMinutes + " phút. Hãy cắt thành các phần ngắn hơn rồi chép lời từng phần.");
        if (length < 500)
            throw new AppError(422, "AI_MEDIA_UNREADABLE", "Tệp không có đoạn âm thanh đủ dài để chép lời.");
        progress?.Invoke(1);
        return length;
    }

    /// <summary>
    /// Chép lời WAV bằng Whisper.net (mô hình ggml cục bộ). Báo tiến độ 0..1. Trả các đoạn có mốc thời gian.
    /// </summary>
    public static async Task<List<TranscriptSegment>> Transcribe(string modelPath, string language, string wavPath,
        Action<double>? progress, CancellationToken cancel)
    {
        if (!File.Exists(modelPath))
            throw new AppError(503, "AI_WHISPER_MODEL_MISSING", ModelMissingMessage(modelPath));
        var threads = Math.Clamp(Environment.ProcessorCount - 1, 1, 8);
        using var factory = WhisperFactory.FromPath(modelPath);
        var builder = factory.CreateBuilder()
            .WithThreads(threads)
            .WithProbabilities()
            .WithProgressHandler(p => progress?.Invoke(p / 100.0));
        builder = string.IsNullOrWhiteSpace(language) || language == "auto"
            ? builder.WithLanguageDetection()
            : builder.WithLanguage(language);
        if (language == "vi") builder = builder.WithPrompt("Buổi phỏng vấn chuyên gia góp ý cho dự án Project Design của nhóm sinh viên.");
        await using var processor = builder.Build();
        await using var stream = File.OpenRead(wavPath);
        var segments = new List<TranscriptSegment>();
        await foreach (var segment in processor.ProcessAsync(stream, cancel))
            segments.Add(new TranscriptSegment(segments.Count, (long)segment.Start.TotalMilliseconds,
                (long)segment.End.TotalMilliseconds, segment.Text ?? "", Math.Round(segment.Probability, 3)));
        progress?.Invoke(1);
        return segments;
    }

    public static string ModelMissingMessage(string modelPath) =>
        "Chưa có mô hình Whisper tại " + modelPath +
        ". Quản trị máy chủ tải ggml-base.bin (hoặc ggml-small.bin cho tiếng Việt tốt hơn) từ " +
        "https://huggingface.co/ggerganov/whisper.cpp vào thư mục backend-dotnet/models, hoặc đặt WHISPER_MODEL_PATH.";
}
