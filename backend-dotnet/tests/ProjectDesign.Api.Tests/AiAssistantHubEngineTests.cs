using ProjectDesign.Api.Ai.Hub;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Tests;

/// <summary>
/// Chuyển từ backend/test/ai-engine.test.js (commit f378870): engine quy tắc cục bộ của trợ lý AI tổng hợp
/// (Ai/Hub). Hàm thuần, không cần CSDL hay Ollama.
/// </summary>
public class AiAssistantHubEngineTests
{
    private static List<Obj> Objs(Obj o, string key) => o.Arr(key)!.OfType<Obj>().ToList();

    private static Obj Ref(string id, string title, string label, string text) =>
        new() { ["id"] = id, ["title"] = title, ["label"] = label, ["text"] = text };

    [Fact]
    public void Normalize_keeps_d_and_strips_diacritics()
    {
        Assert.Equal("de tai dh", AssistantEngine.NormalizeText("Đề tài ĐH"));
    }

    [Fact]
    public void Coverage_splits_into_satisfied_deviating_redundant_and_strengths()
    {
        var content = string.Join("\n",
            "Vấn đề và mục tiêu nghiên cứu của đề tài là xây dựng hệ thống quản lý.",
            "Phương pháp và quy trình thực hiện gồm khảo sát và phỏng vấn người dùng.",
            "Kết quả thu thập dữ liệu và phân tích biểu đồ được trình bày.",
            "Công nghệ sử dụng gồm React, Node và SQL Server.",
            "Hình ảnh giao diện và minh chứng được đính kèm.",
            "Nội dung phỏng vấn và câu trả lời của người dùng đã ghi nhận.",
            "Hạn chế và phạm vi của công việc cũng được nêu rõ.",
            "Kết luận và đề xuất hướng triển khai tiếp theo.",
            "Buổi tiệc cà phê thứ bảy với bạn bè được tổ chức tại quán gần trường.");
        var result = AssistantEngine.AssessCoverage(content, AssistantRequirements.Report);
        Assert.Equal("local", result.Str("provider"));
        Assert.True(result.Bool("requiresReview"));
        Assert.NotEmpty(result.Arr("satisfied")!);
        Assert.NotEmpty(result.Arr("strengths")!);
        Assert.Contains(result.Arr("redundant")!, s => s is string text && text.Contains("cà phê"));
        var score = result.Dbl("coverageScore")!.Value;
        Assert.True(score > 0 && score <= 100);
    }

    [Fact]
    public void Empty_content_does_not_produce_wrong_conclusions()
    {
        var result = AssistantEngine.AssessCoverage("", AssistantRequirements.Report);
        Assert.Equal(0, result.Dbl("coverageScore"));
        Assert.Equal(AssistantRequirements.Report.Count, result.Arr("deviating")!.Count);
        Assert.Contains("chưa đáp ứng", result.Str("summary"));
    }

    [Fact]
    public void Dialogue_is_split_into_questions_answers_and_summary()
    {
        var parsed = AssistantEngine.ParseInterviewDialogue(string.Join("\n",
            "Câu hỏi: Bạn đánh giá giao diện hiện tại thế nào?",
            "Trả lời: Tôi thấy bố cục rõ ràng nhưng tìm chức năng hơi lâu.",
            "Anh chị có dùng tính năng báo cáo thường xuyên không?",
            "Có, tôi dùng hằng tuần.",
            "Tổng kết: giao diện dùng được, cần rút gọn thao tác."));
        Assert.Equal(2, parsed.Arr("questions")!.Count);
        Assert.Equal(2, parsed.Arr("answers")!.Count);
        Assert.Single(parsed.Arr("summary")!);
        Assert.StartsWith("Bạn đánh giá", (string)parsed.Arr("questions")![0]!);
        // Dòng tổng kết không được tính là câu trả lời.
        Assert.DoesNotContain(parsed.Arr("answers")!, a => a is string text && text.Contains("Tổng kết"));
    }

    [Fact]
    public void Similarity_finds_the_closest_previous_topic()
    {
        var result = (Obj)AssistantEngine.Similarity("hệ thống quản lý học phần project design react node",
        [
            Ref("1", "Quản lý học phần", "Đề tài đã đăng ký", "xây dựng hệ thống quản lý học phần bằng react node cho project design"),
            Ref("2", "Website bán hoa", "Đề tài đã đăng ký", "website bán hoa online thanh toán vnpay"),
        ]);
        Assert.Equal("1", result.O("reference")!.Str("id"));
        Assert.True(result.Dbl("score") > 50);
    }

    [Fact]
    public void Similarity_of_empty_source_is_zero_like_node()
    {
        Assert.Equal(0d, AssistantEngine.Similarity("", [Ref("1", "x", "y", "abc")]));
    }

    [Fact]
    public void Recording_quality_reports_audio_and_frame_noise()
    {
        var clean = AssistantEngine.AssessRecordingQuality(new Obj
        {
            ["noiseLevel"] = 0.05, ["brightness"] = 0.5, ["sharpness"] = 0.6, ["motionRatio"] = 0.1,
            ["speechRatio"] = 0.5, ["frameNoise"] = 0.05, ["speakerChanges"] = 2d, ["durationSeconds"] = 300d,
        });
        Assert.Null(clean.Get("level"));
        Assert.Equal("likely", clean.O("realness")!.Str("state"));

        var noisy = AssistantEngine.AssessRecordingQuality(new Obj
        {
            ["noiseLevel"] = 0.5, ["brightness"] = 0.5, ["sharpness"] = 0.1, ["motionRatio"] = 0.005,
            ["speechRatio"] = 0.05, ["frameNoise"] = 0.6, ["speakerChanges"] = 0d, ["durationSeconds"] = 300d,
        });
        Assert.Equal("high", noisy.Str("level"));
        var keys = Objs(noisy, "issues").Select(i => i.Str("key")).ToList();
        Assert.Contains("noise", keys);
        Assert.Contains("blur", keys);
        Assert.Contains("frame-noise", keys);
        Assert.Equal("unlikely", noisy.O("realness")!.Str("state"));
    }

    [Fact]
    public void Recording_quality_without_metrics_has_no_false_warning()
    {
        var result = AssistantEngine.AssessRecordingQuality(new Obj());
        Assert.Null(result.Get("level"));
        Assert.Empty(result.Arr("issues")!);
    }

    [Fact]
    public void Recording_quality_with_one_metric_does_not_warn_about_other_metrics()
    {
        var result = AssistantEngine.AssessRecordingQuality(new Obj { ["noiseLevel"] = 0.05, ["durationSeconds"] = 300d });
        Assert.Null(result.Get("level"));
        Assert.DoesNotContain(Objs(result, "issues"), i => i.Str("key") is "light" or "blur");
    }

    [Fact]
    public void Transcript_analysis_only_uses_timestamps_from_the_source()
    {
        var result = AssistantEngine.AnalyzeInterviewTranscript(
            "[00:12] Câu hỏi: Bạn có đồng ý với giải pháp không?\nCâu hỏi: Bạn đánh giá thế nào?");
        var questions = Objs(result, "questions");
        Assert.Equal(2, questions.Count);
        Assert.Equal("00:12", questions[0].Str("evidenceTimestamp"));
        Assert.Null(questions[1].Get("evidenceTimestamp"));
        Assert.Equal("unknown", result.O("metrics")!.O("unsupported")!.Str("audioQuality"));
        Assert.True(result.Bool("requiresReview"));
        Assert.Contains(Objs(questions[0], "flags"), f => f.Str("key") == "leading");
    }

    [Fact]
    public void Revision_keeps_source_and_accepts_only_verbatim_additions()
    {
        var initial = InterviewDocuments.InterviewDocumentContent(
            "Câu hỏi: Bạn đánh giá thế nào?\nTrả lời: Bố cục dễ dùng.", new Obj { ["requestId"] = "request" });
        var revised = InterviewDocuments.ApplyDocumentAdditions(initial,
            [new Obj { ["section"] = "answers", ["text"] = "Tìm chức năng còn lâu.", ["sourceText"] = "Người dùng nói: Tìm chức năng còn lâu." }],
            initial.O("metadata"));
        Assert.False(revised.Has("version"));
        Assert.Contains("Trả lời: Tìm chức năng còn lâu.", revised.Str("transcript"));
        var error = Assert.Throws<AppError>(() => InterviewDocuments.ApplyDocumentAdditions(initial,
            [new Obj { ["section"] = "answers", ["text"] = "Tự bịa câu trả lời.", ["sourceText"] = "" }], new Obj()));
        Assert.Equal("SOURCE_TEXT_MISMATCH", error.Code);
        // Nguồn trước đó không bị sửa.
        Assert.Single(initial.Arr("answers")!);
        var word = InterviewDocuments.DocumentWordInput(
            new Obj { ["title"] = "Biên bản", ["requestId"] = "request", ["version"] = 2d }, revised);
        Assert.Equal(
            ["1. Thông tin buổi phỏng vấn", "2. Tổng kết", "3. Nội dung trao đổi", "4. Nhận xét và đối chiếu"],
            Objs(word, "sections").Select(s => s.Str("title")!).ToArray());
        Assert.Contains("Phiên bản: 2", Objs(word, "sections")[0].Arr("paragraphs")!);
    }

    [Fact]
    public void Docx_package_is_a_readable_word_document()
    {
        var bytes = WordBuilder.BuildDocx(new Obj
        {
            ["title"] = "Biên bản <thử> & \u0001",
            ["sections"] = new List<object?> { new Obj { ["title"] = "Mục 1", ["paragraphs"] = new List<object?> { "Dòng 1", "", "  " } } },
        });
        Assert.Equal((byte)'P', bytes[0]);
        Assert.Equal((byte)'K', bytes[1]);
        using var zip = new System.IO.Compression.ZipArchive(new MemoryStream(bytes));
        Assert.NotNull(zip.GetEntry("[Content_Types].xml"));
        Assert.NotNull(zip.GetEntry("word/styles.xml"));
        using var reader = new StreamReader(zip.GetEntry("word/document.xml")!.Open());
        var xml = reader.ReadToEnd();
        Assert.Contains("Biên bản &lt;thử&gt; &amp; ", xml);
        Assert.DoesNotContain(xml, c => c == (char)1);
        Assert.Contains("Dòng 1", xml);
        // Có tiêu đề, một mục, một dòng và dòng ghi chú cuối: dòng trống/chỉ khoảng trắng bị bỏ.
        Assert.Equal(4, xml.Split("<w:p>").Length - 1);
        // .NET nhận diện được đây là DOCX (không macro).
        Assert.Equal(".docx", ProjectDesign.Api.Files.FileService.DetectType(bytes)!.Value.Extension);
    }

    [Fact]
    public void Interview_fit_compares_answers_with_topic_and_suggests_directions()
    {
        var onTopic = AssistantEngine.AssessInterviewFit(
            "Màn hình quản lý nhóm hiển thị danh sách nhiệm vụ và tiến độ từng thành viên, giúp trưởng nhóm theo dõi tiến độ theo tuần.",
            "Hệ thống quản lý nhóm và theo dõi tiến độ nhiệm vụ theo tuần", []);
        Assert.Equal("local", onTopic.Str("provider"));
        Assert.True(onTopic.Bool("requiresReview"));
        Assert.True(onTopic.Dbl("fitScore") > 0);
        Assert.NotEmpty(onTopic.Arr("directions")!);
        Assert.All(Objs(onTopic, "directions"), d =>
        {
            Assert.False(string.IsNullOrEmpty(d.Str("key")));
            Assert.False(string.IsNullOrEmpty(d.Str("title")));
            Assert.False(string.IsNullOrEmpty(d.Str("detail")));
        });

        var offTopic = AssistantEngine.AssessInterviewFit(
            "Buổi tiệc cà phê thứ bảy với bạn bè được tổ chức tại quán gần trường.",
            "Hệ thống quản lý nhóm và theo dõi tiến độ nhiệm vụ theo tuần", []);
        Assert.True(offTopic.Dbl("fitScore") < onTopic.Dbl("fitScore"));
        Assert.Contains(Objs(offTopic, "directions"), d => d.Str("key") == "align-topic");
    }

    [Fact]
    public void Interview_fit_points_to_compatible_previous_content()
    {
        var result = AssistantEngine.AssessInterviewFit(
            "Màn hình quản lý nhóm hiển thị danh sách nhiệm vụ và tiến độ từng thành viên.",
            "Hệ thống quản lý nhóm và tiến độ nhiệm vụ",
            [Ref("r1", "Báo cáo · Quản lý tiến độ nhóm", "Báo cáo đã nộp", "màn hình quản lý nhóm danh sách nhiệm vụ tiến độ thành viên")]);
        Assert.True(result.O("similar")!.Dbl("score") > 0);
        Assert.Contains(Objs(result, "directions"), d => d.Str("key") == "differentiate");
    }

    [Fact]
    public void Workload_balance_compares_recorded_and_completed_shares()
    {
        Obj Member(string id, string name, double percentage, double completed) => new()
        {
            ["id"] = id, ["name"] = name, ["percentage"] = percentage, ["completedPercentage"] = completed,
        };
        var result = AssistantEngine.AssessWorkloadBalance(new Obj
        {
            ["members"] = new List<object?> { Member("a", "An", 50, 50), Member("b", "Bình", 30, 10), Member("c", "C", 20, 40) },
        });
        Assert.Equal("local", result.Str("provider"));
        Assert.Equal(1, result.Int("aligned"));
        var deviations = Objs(result, "deviations");
        Assert.Equal(2, deviations.Count);
        Assert.Equal("overstated", deviations.Single(d => d.Str("id") == "b").Str("state"));
        Assert.Equal("understated", deviations.Single(d => d.Str("id") == "c").Str("state"));
        Assert.Contains("xác nhận", result.Str("notice"));
        Assert.Equal("Khối lượng đã ghi cao hơn phần đã hoàn thành 20 điểm phần trăm.", deviations.Single(d => d.Str("id") == "b").Str("note"));
    }

    [Fact]
    public void Deadline_risk_uses_linear_reference()
    {
        var behind = AssistantEngine.AssessDeadlineRisk(new Obj
        {
            ["progress"] = 10d, ["startsAt"] = "2026-01-01T00:00:00Z", ["dueAt"] = "2026-01-11T00:00:00Z",
            ["now"] = new DateTime(2026, 1, 6, 0, 0, 0, DateTimeKind.Utc),
        });
        Assert.Equal("behind", behind.Str("state"));
        Assert.Equal("high", behind.Str("level"));
        Assert.Equal(40, behind.Dbl("gap"));
        Assert.Equal("Tiến độ đã cập nhật 10%, mốc tham chiếu hiện tại 50%; thấp hơn 40 điểm phần trăm.", behind.Str("reason"));

        var onTrack = AssistantEngine.AssessDeadlineRisk(new Obj
        {
            ["progress"] = 50d, ["startsAt"] = "2026-01-01T00:00:00Z", ["dueAt"] = "2026-01-11T00:00:00Z",
            ["now"] = new DateTime(2026, 1, 6, 0, 0, 0, DateTimeKind.Utc),
        });
        Assert.Equal("on-track", onTrack.Str("state"));
        Assert.Null(onTrack.Get("level"));

        var missing = AssistantEngine.AssessDeadlineRisk(new Obj { ["progress"] = 50d, ["startsAt"] = null, ["dueAt"] = null });
        Assert.Equal("insufficient", missing.Str("state"));
        Assert.Null(missing.Get("level"));
    }

    [Fact]
    public void Interview_requirements_share_the_report_criterion_shape()
    {
        Assert.NotEmpty(AssistantRequirements.Interview);
        Assert.All(AssistantRequirements.Interview, r =>
        {
            Assert.False(string.IsNullOrEmpty(r.Key));
            Assert.False(string.IsNullOrEmpty(r.Label));
            Assert.NotEmpty(r.Keywords);
        });
    }

    [Fact]
    public void Timestamps_convert_to_seconds_or_null()
    {
        Assert.Equal(90, AssistantEngine.TimestampSeconds("01:30"));
        Assert.Equal(3723, AssistantEngine.TimestampSeconds("1:02:03"));
        Assert.Null(AssistantEngine.TimestampSeconds(""));
        Assert.Null(AssistantEngine.TimestampSeconds("abc"));
    }

    [Fact]
    public void Pinned_alerts_come_only_from_real_findings_with_correct_severity()
    {
        Obj Issue(string key, string level, string message) => new() { ["key"] = key, ["level"] = level, ["message"] = message };
        var alerts = AssistantEngine.CollectInterviewAlerts(
            quality: new Obj
            {
                ["issues"] = new List<object?> { Issue("noise", "high", "Âm thanh nền khá lớn."), Issue("blur", "warning", "Khung hình có thể bị mờ.") },
                ["realness"] = new Obj { ["state"] = "unlikely", ["label"] = "Chưa thấy dấu hiệu rõ." },
            },
            analysis: new Obj
            {
                ["questions"] = new List<object?>
                {
                    new Obj
                    {
                        ["text"] = "Bạn có đồng ý không?", ["evidenceTimestamp"] = "00:45",
                        ["flags"] = new List<object?> { new Obj { ["key"] = "leading", ["label"] = "Câu hỏi có thể dẫn dắt" } },
                    },
                    new Obj { ["text"] = "Bạn dùng gì?", ["evidenceTimestamp"] = null, ["flags"] = new List<object?>() },
                },
            },
            fit: new Obj { ["state"] = "weak", ["summary"] = "Chưa bám sát đề tài." });
        Assert.Equal(5, alerts.Count);
        Assert.All(alerts, a => Assert.Equal("UNRESOLVED", a.Str("status")));
        Assert.Equal("CRITICAL", alerts[0].Str("severity"));
        Assert.Equal("WARN", alerts[1].Str("severity"));
        Assert.Equal(45, alerts.Single(a => a.Str("sourceType") == "BIAS_DETECTOR").Dbl("timestampSec"));
        Assert.Empty(AssistantEngine.CollectInterviewAlerts());
    }

    [Fact]
    public void Intent_detection_respects_available_context()
    {
        Assert.Equal("report-coverage", AssistantHub.DetectIntent("Báo cáo này có đạt yêu cầu không?", ["report-coverage", "duplicate"]));
        Assert.Equal("help", AssistantHub.DetectIntent("Báo cáo này có đạt yêu cầu không?", []));
        Assert.Equal("deadline", AssistantHub.DetectIntent("Tôi có kịp hạn không?", ["deadline"]));
        Assert.Equal("suggest", AssistantHub.DetectIntent("Gợi ý các bước giúp tôi", []));
    }
}
