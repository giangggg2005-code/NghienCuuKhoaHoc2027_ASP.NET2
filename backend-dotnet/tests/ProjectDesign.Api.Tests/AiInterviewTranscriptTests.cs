using System.Diagnostics;
using ProjectDesign.Api.Ai.Features;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Tests;

/// <summary>BT-AI-07: logic thuần (làm sạch, tách lượt nói, việc cần làm, xuất SRT/TXT, tiến độ) và thử Whisper thật.</summary>
public class AiInterviewTranscriptTests
{
    private static TranscriptSegment S(int i, long start, long end, string text) => new(i, start, end, text);

    [Fact]
    public void Clean_drops_hallucinations_blank_and_merges_repeats()
    {
        var cleaned = InterviewAnalysis.Clean(
        [
            S(0, 0, 1000, "  Xin chào   anh ạ. "),
            S(1, 1000, 2000, "[âm nhạc]"),
            S(2, 2000, 3000, "Hãy subscribe cho kênh Ghiền Mì Gõ"),
            S(3, 3000, 4000, "Em muốn hỏi về dự án."),
            S(4, 4000, 5000, "Em muốn hỏi về dự án."),
            S(5, 5000, 6000, "   "),
        ]);
        Assert.Equal(2, cleaned.Count);
        Assert.Equal("Xin chào anh ạ.", cleaned[0].Text);
        Assert.Equal(0, cleaned[0].Index);
        Assert.Equal(1, cleaned[1].Index);
        Assert.Equal(3000, cleaned[1].StartMs);
        Assert.Equal(5000, cleaned[1].EndMs);
    }

    [Theory]
    [InlineData("Anh thấy giao diện thế nào?", true)]
    [InlineData("Theo anh nhóm có nên đổi cơ sở dữ liệu không", true)]
    [InlineData("Tại sao trang đăng nhập lại chậm", true)]
    [InlineData("Nhóm nên bổ sung kiểm thử người dùng.", false)]
    [InlineData("What do you think about our prototype?", true)]
    public void IsQuestion_detects_vietnamese_and_english_questions(string text, bool expected) =>
        Assert.Equal(expected, InterviewAnalysis.IsQuestion(text));

    [Fact]
    public void AssignSpeakers_switches_on_question_and_long_gap_only()
    {
        var segments = new List<TranscriptSegment>
        {
            S(0, 0, 3000, "Cảm ơn anh đã tham gia buổi phỏng vấn."),
            S(1, 3200, 6000, "Anh thấy bản mẫu của nhóm thế nào?"),
            S(2, 6500, 9000, "Bản mẫu khá ổn."),
            S(3, 9100, 12000, "Tuy nhiên nhóm phải sửa trang đăng nhập."),
            S(4, 15000, 17000, "Nhóm có nên đổi thiết kế cơ sở dữ liệu không?"),
            S(5, 17100, 19000, "Và có cần thêm biểu đồ không?"),
            S(6, 19500, 22000, "Dạ, cần thêm biểu đồ tiến độ theo tuần."),
        };
        var result = InterviewAnalysis.AssignSpeakers(segments);
        Assert.Equal(["A", "A", "B", "B", "A", "A", "B"], result.Select(r => r.Speaker).ToArray());
        Assert.Equal([0, 0, 1, 1, 2, 2, 3], result.Select(r => r.Turn).ToArray());
        Assert.Equal("A", InterviewAnalysis.GuessInterviewer(result));
        var labels = InterviewAnalysis.SpeakerLabels(result, "A");
        Assert.Equal("Người phỏng vấn", labels[0].Str("label"));
        Assert.Equal("Chuyên gia", labels[1].Str("label"));
        var generic = InterviewAnalysis.SpeakerLabels(result, null);
        Assert.Equal("Người nói 2", generic[1].Str("label"));
    }

    [Fact]
    public void RuleActions_take_expert_suggestions_with_priority_and_evidence()
    {
        var segments = InterviewAnalysis.AssignSpeakers(
        [
            S(0, 0, 3000, "Anh thấy bản mẫu của nhóm thế nào?"),
            S(1, 3500, 9000, "Bản mẫu khá ổn. Nhóm phải sửa trang đăng nhập vì quá chậm. Nhóm nên bổ sung kiểm thử với mười sinh viên."),
            S(2, 12000, 14000, "Còn báo cáo thì sao?"),
            S(3, 14500, 18000, "Có thể thêm biểu đồ tiến độ theo tuần vào báo cáo."),
        ]);
        var interviewer = InterviewAnalysis.GuessInterviewer(segments);
        var actions = InterviewAnalysis.RuleActions(segments, interviewer);
        Assert.Equal(3, actions.Count);
        Assert.Equal("high", actions[0].Priority);
        Assert.Contains("đăng nhập", actions[0].Text);
        Assert.Equal("revise", actions[0].Kind);
        Assert.Contains(actions, a => a.Kind == "add" && a.Text.Contains("kiểm thử"));
        var items = InterviewAnalysis.ActionItems(actions, segments.Select(s => s.Segment).ToList());
        var first = Assert.IsType<Obj>(items[0]);
        Assert.Equal("a1", first.Str("id"));
        Assert.Equal(3500L, first.Get("startMs"));
        Assert.Equal(9000L, first.Get("endMs"));
        Assert.False(first.Truthy("confirmed"));
        Assert.Contains("đăng nhập", first.Str("evidence"));
    }

    [Fact]
    public void Srt_and_plain_text_exports()
    {
        var lines = new List<(long, long, string, string)>
        {
            (0, 2500, "Người phỏng vấn", "Xin chào anh."),
            (2500, 2500, "Chuyên gia", "Chào em."),
            (3_725_042, 3_727_000, "Chuyên gia", "Nhóm cần\nbổ sung."),
        };
        var srt = InterviewAnalysis.Srt(lines);
        Assert.StartsWith("1\r\n00:00:00,000 --> 00:00:02,500\r\nNgười phỏng vấn: Xin chào anh.\r\n\r\n2\r\n00:00:02,500 --> 00:00:03,500\r\n", srt);
        Assert.Contains("3\r\n01:02:05,042 --> 01:02:07,000\r\nChuyên gia: Nhóm cần bổ sung.\r\n", srt);
        var text = InterviewAnalysis.PlainText("Tiêu đề", lines);
        Assert.Equal("Tiêu đề\r\n\r\n[00:00] Người phỏng vấn: Xin chào anh.\r\n\r\n[00:02] Chuyên gia: Chào em. Nhóm cần bổ sung.\r\n\r\n", text);
    }

    [Fact]
    public void Lines_use_speaker_labels_from_result()
    {
        var result = new Obj
        {
            ["speakers"] = new List<object?> { new Obj { ["id"] = "A", ["label"] = "Nhóm" }, new Obj { ["id"] = "B", ["label"] = "Cô Lan" } },
            ["segments"] = new List<object?>
            {
                new Obj { ["startMs"] = 0.0, ["endMs"] = 1000.0, ["speaker"] = "B", ["text"] = "Chào các em." },
            },
        };
        var lines = InterviewAnalysis.Lines(result);
        Assert.Single(lines);
        Assert.Equal("Cô Lan", lines[0].Speaker);
        Assert.Equal(1000, lines[0].EndMs);
    }

    [Fact]
    public void Progress_parsing_and_overall_percent()
    {
        Assert.Equal(83_450, InterviewAnalysis.ParseDuration("  Duration: 00:01:23.45, start: 0.000000, bitrate: 64 kb/s"));
        Assert.Null(InterviewAnalysis.ParseDuration("  Duration: N/A, bitrate: N/A"));
        Assert.Equal(12_340, InterviewAnalysis.ParseProgressLine("out_time_us=12340000"));
        Assert.Equal(12_340, InterviewAnalysis.ParseProgressLine("out_time_ms=12340000"));
        Assert.Equal(3_723_500, InterviewAnalysis.ParseProgressLine("out_time=01:02:03.500000"));
        Assert.Null(InterviewAnalysis.ParseProgressLine("out_time_us=N/A"));
        Assert.Null(InterviewAnalysis.ParseProgressLine("progress=continue"));
        Assert.Equal(0, InterviewAnalysis.OverallProgress("convert", 0));
        Assert.Equal(5, InterviewAnalysis.OverallProgress("convert", 0.5));
        Assert.Equal(45, InterviewAnalysis.OverallProgress("transcribe", 0.5));
        Assert.Equal(80, InterviewAnalysis.OverallProgress("transcribe", 7));
        Assert.Equal(85, InterviewAnalysis.OverallProgress("analyze", double.NaN));
        Assert.Equal(100, InterviewAnalysis.OverallProgress("done", 0));
        Assert.Equal(1000, InterviewAnalysis.WavDurationMs(44 + 32000));
    }

    [Fact]
    public void Revision_relabels_speakers_and_confirms_actions_without_touching_text()
    {
        var original = new Obj
        {
            ["speakers"] = new List<object?> { new Obj { ["id"] = "A", ["label"] = "Người phỏng vấn", ["role"] = "interviewer" } },
            ["segments"] = new List<object?>
            {
                new Obj { ["index"] = 0.0, ["text"] = "Câu một", ["speaker"] = "A", ["turn"] = 0.0 },
                new Obj { ["index"] = 1.0, ["text"] = "Câu hai", ["speaker"] = "A", ["turn"] = 0.0 },
            },
            ["actionItems"] = new List<object?> { new Obj { ["id"] = "a1", ["text"] = "Sửa", ["priority"] = "low", ["confirmed"] = false, ["dismissed"] = false } },
        };
        var input = new Obj
        {
            ["speakers"] = new List<object?>
            {
                new Obj { ["id"] = "A", ["label"] = "Nhóm" },
                new Obj { ["id"] = "C", ["label"] = "Thầy Minh" },
            },
            ["assignments"] = new List<object?> { "A", "C" },
            ["actionItems"] = new List<object?>
            {
                new Obj { ["id"] = "a1", ["text"] = "Sửa trang đăng nhập", ["priority"] = "high", ["confirmed"] = true, ["dismissed"] = false },
            },
        };
        var result = InterviewTranscripts.ApplyRevision(original, input, "base-run");
        var segments = result.Arr("segments")!.Cast<Obj>().ToList();
        Assert.Equal("C", segments[1].Str("speaker"));
        Assert.Equal(1, segments[1].Int("turn"));
        Assert.Equal("Câu hai", segments[1].Str("text"));
        var speakers = result.Arr("speakers")!.Cast<Obj>().ToList();
        Assert.Equal("interviewer", speakers[0].Str("role"));
        Assert.Equal("custom", speakers[1].Str("role"));
        var action = Assert.IsType<Obj>(result.Arr("actionItems")![0]);
        Assert.True(action.Truthy("confirmed"));
        Assert.Equal("high", action.Str("priority"));
        Assert.Equal("base-run", result.Str("revisionOf"));
        // Bản gốc không bị sửa.
        Assert.Equal("A", ((Obj)original.Arr("segments")![1]!).Str("speaker"));

        input["assignments"] = new List<object?> { "A" };
        Assert.Throws<AppError>(() => InterviewTranscripts.ApplyRevision(original, input, "x"));
        input["assignments"] = new List<object?> { "A", "B" };
        Assert.Throws<AppError>(() => InterviewTranscripts.ApplyRevision(original, input, "x"));
    }

    [Fact]
    public void Media_detection_by_mime_or_extension()
    {
        Assert.True(InterviewPipeline.IsMedia("phong-van.MP3", "application/octet-stream"));
        Assert.True(InterviewPipeline.IsMedia("x.bin", "video/mp4"));
        Assert.False(InterviewPipeline.IsMedia("bao-cao.pdf", "application/pdf"));
        Assert.False(InterviewPipeline.IsMedia(null, null));
    }

    /// <summary>
    /// Thử thật ffmpeg + Whisper khi máy có mô hình và ffmpeg (bỏ qua lặng lẽ nếu thiếu). Âm thanh tạo bằng
    /// ffmpeg (sine) không có lời nói → chỉ kiểm chuyển đổi và Whisper chạy được. Đặt PD_INTERVIEW_TEST_AUDIO
    /// trỏ tới bản ghi có lời nói (ví dụ TTS tiếng Anh) để kiểm cả nội dung, PD_INTERVIEW_TEST_LANG (mặc định en).
    /// </summary>
    [Fact]
    public async Task Whisper_runs_locally_when_model_and_ffmpeg_exist()
    {
        static string? FindRepo(string start)
        {
            string? dir = start;
            while (dir is not null && !Directory.Exists(Path.Combine(dir, "backend-dotnet", "src"))) dir = Path.GetDirectoryName(dir);
            return dir;
        }
        var repo = FindRepo(AppContext.BaseDirectory) ?? FindRepo(Environment.CurrentDirectory);
        var model = Environment.GetEnvironmentVariable("WHISPER_MODEL_PATH")
            ?? (repo is null ? "" : Path.Combine(repo, "backend-dotnet", "models", "ggml-base.bin"));
        var ffmpeg = InterviewPipeline.ResolveFfmpeg(Environment.GetEnvironmentVariable("FFMPEG_PATH") ?? "ffmpeg");
        if (!File.Exists(model) || ffmpeg is null) return;

        var temp = Path.Combine(Path.GetTempPath(), "pd-interview-test-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temp);
        try
        {
            var input = Environment.GetEnvironmentVariable("PD_INTERVIEW_TEST_AUDIO");
            if (string.IsNullOrEmpty(input) || !File.Exists(input))
            {
                input = Path.Combine(temp, "tone.mp3");
                var info = new ProcessStartInfo(ffmpeg) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardError = true };
                foreach (var a in new[] { "-hide_banner", "-nostdin", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=3", input })
                    info.ArgumentList.Add(a);
                using var p = Process.Start(info)!;
                await p.StandardError.ReadToEndAsync();
                await p.WaitForExitAsync();
            }
            var wav = Path.Combine(temp, "audio.wav");
            var steps = new List<double>();
            var duration = await InterviewPipeline.ConvertToWav(ffmpeg, input, wav, steps.Add, CancellationToken.None);
            Assert.True(duration > 1000);
            Assert.Equal(1, steps[^1]);
            var whisperSteps = new List<double>();
            var segments = await InterviewPipeline.Transcribe(model,
                Environment.GetEnvironmentVariable("PD_INTERVIEW_TEST_LANG") ?? "en", wav, whisperSteps.Add, CancellationToken.None);
            Assert.Equal(1, whisperSteps[^1]);
            var cleaned = InterviewAnalysis.Clean(segments);
            Assert.All(cleaned, s => Assert.True(s.EndMs >= s.StartMs));
            var expect = Environment.GetEnvironmentVariable("PD_INTERVIEW_TEST_EXPECT");
            if (!string.IsNullOrEmpty(expect))
                Assert.Contains(expect, string.Join(" ", cleaned.Select(s => s.Text)), StringComparison.OrdinalIgnoreCase);
        }
        finally
        {
            try { Directory.Delete(temp, true); } catch { }
        }
    }

    [Fact]
    public async Task ConvertToWav_rejects_non_media_and_playlists()
    {
        var ffmpeg = InterviewPipeline.ResolveFfmpeg(Environment.GetEnvironmentVariable("FFMPEG_PATH") ?? "ffmpeg");
        if (ffmpeg is null) return;
        var temp = Path.Combine(Path.GetTempPath(), "pd-interview-test-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temp);
        try
        {
            var playlist = Path.Combine(temp, "evil.pdf");
            await File.WriteAllTextAsync(playlist, "#EXTM3U\n#EXTINF:1,\nhttp://127.0.0.1:9/x.mp3\n");
            var error = await Assert.ThrowsAsync<AppError>(() =>
                InterviewPipeline.ConvertToWav(ffmpeg, playlist, Path.Combine(temp, "out.wav"), null, CancellationToken.None));
            Assert.Equal("AI_MEDIA_UNREADABLE", error.Code);
        }
        finally
        {
            try { Directory.Delete(temp, true); } catch { }
        }
    }
}
