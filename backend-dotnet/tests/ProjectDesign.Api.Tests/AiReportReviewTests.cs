using System.Text;
using ProjectDesign.Api.Ai;
using ProjectDesign.Api.Ai.Features;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Tests;

/// <summary>BT-AI-01: phần quy tắc của rà soát báo cáo (không cần Ollama/CSDL).</summary>
public class AiReportReviewTests
{
    private static ReportText Text(params (string Source, string Kind, string Body)[] docs)
    {
        var list = docs.Select(d => (d.Source, d.Kind,
            DocumentText.Extract("", d.Source + ".txt", "text/plain", Encoding.UTF8.GetBytes(d.Body)))).ToList();
        return ReportReviewSource.Build(list, list.Select(d => new Obj { ["name"] = d.Source, ["readable"] = true }).ToList());
    }

    private static ReportText Pages(params string[] pages)
    {
        var doc = new DocumentContent("f1", "bao-cao.pdf", "PDF", false,
            pages.Select((p, i) => new DocPage(i + 1, p)).ToList(),
            pages.SelectMany(p => p.Split('\n')).Where(l => l.StartsWith("1.") || l.StartsWith("2.") || l.StartsWith("3.") || l.StartsWith("4.")).ToList(),
            [], []);
        return ReportReviewSource.Build([("bao-cao.pdf", "attachment", doc)], [new Obj { ["name"] = "bao-cao.pdf", ["readable"] = true }]);
    }

    private const string Description = "Phân tích yêu cầu người dùng của hệ thống quản lý thư viện; Thiết kế cơ sở dữ liệu quan hệ\n- Kết quả khảo sát sinh viên về nhu cầu mượn sách";

    [Fact]
    public void Requirements_split_lines_semicolons_and_colon_lists()
    {
        var list = ReportReviewRules.Requirements(Description, "Báo cáo gồm: sơ đồ use case, đặc tả chức năng, kế hoạch kiểm thử");
        Assert.Equal(6, list.Count);
        Assert.Equal("Phân tích yêu cầu người dùng của hệ thống quản lý thư viện", list[0].Text);
        Assert.Contains("thiet_ke", list[1].Bigrams);
        Assert.Equal("expected", list[3].Origin);
        Assert.Equal("sơ đồ use case", list[3].Text);
        // Từ chung chung (báo cáo, yêu cầu…) không thành từ khóa.
        Assert.DoesNotContain("bao_cao", list.SelectMany(r => r.Bigrams));
        // Hai trường trống: lấy dòng gạch đầu dòng trong tài liệu đề bài.
        var fromMaterial = ReportReviewRules.Requirements("", "", "Giới thiệu chung\n1. Vẽ sơ đồ kiến trúc hệ thống\n2. Lập bảng phân công nhiệm vụ\nGhi chú khác");
        Assert.Equal(2, fromMaterial.Count);
        Assert.All(fromMaterial, r => Assert.Equal("material", r.Origin));
    }

    [Fact]
    public void Coverage_marks_covered_partial_and_missing_with_best_page()
    {
        var report = Pages(
            "1. Phân tích yêu cầu\nNhóm phân tích yêu cầu người dùng của hệ thống quản lý thư viện qua phỏng vấn thủ thư và sinh viên.",
            "2. Kết quả khảo sát\nKhảo sát 120 sinh viên về nhu cầu mượn sách cho thấy 85% muốn đặt trước trực tuyến.",
            "3. Lịch làm việc\nNhóm họp hằng tuần để cập nhật tiến độ và phân chia công việc giữa các thành viên trong nhóm dự án.");
        var reqs = ReportReviewRules.Requirements(Description, "");
        var coverage = ReportReviewRules.Coverage(reqs, report.Units);
        Assert.Equal("covered", coverage[0].Status);
        Assert.Equal(1, coverage[0].Best!.Page);
        Assert.Equal("missing", coverage[1].Status); // thiết kế cơ sở dữ liệu
        Assert.Contains("dữ liệu", coverage[1].Missing);
        Assert.Equal("covered", coverage[2].Status);
        Assert.Equal(2, coverage[2].Best!.Page);
        Assert.Equal("2. Kết quả khảo sát", coverage[2].Best!.Section);
    }

    [Fact]
    public void Issues_order_by_severity_and_include_location_draft_and_check_flag()
    {
        var report = Pages(
            "1. Mục tiêu\nMục tiêu của nhóm là phân tích yêu cầu người dùng của hệ thống quản lý thư viện.",
            "2. Kết quả khảo sát\nKhảo sát 120 sinh viên về nhu cầu mượn sách cho thấy 85% muốn đặt trước trực tuyến.");
        var reqs = ReportReviewRules.Requirements(Description, "");
        var coverage = ReportReviewRules.Coverage(reqs, report.Units);
        var summary = ReportReviewRules.Summary(report.Units);
        var issues = ReportReviewRules.Issues(coverage, [], summary, report, finalReport: true, driveUrl: "https://drive.google.com/x");
        Assert.Equal("high", issues[0].Str("severity"));
        Assert.Equal("missing", issues[0].Str("kind"));
        Assert.Contains("Thiết kế cơ sở dữ liệu", issues[0].Str("title"));
        Assert.True(issues[0].Truthy("needsCheck"));
        Assert.StartsWith("## ", issues[0].Str("draft"));
        Assert.Equal("rules", issues[0].Str("draftSource"));
        Assert.NotNull(issues[0].O("location")!.Str("label"));
        // Báo cáo cuối kỳ không có kết luận → cảnh báo khung mức trung bình; báo cáo ngắn; Drive không đọc được.
        Assert.Contains(issues, i => i.Str("id") == "structure-conclusions" && i.Str("severity") == "medium");
        Assert.Contains(issues, i => i.Str("id") == "quality-length");
        Assert.Contains(issues, i => i.Str("id") == "file-drive" && i.Str("severity") == "low");
        var ranks = issues.Select(i => ReportReviewRules.SeverityRank(i.Str("severity"))).ToList();
        Assert.Equal(ranks.OrderBy(r => r).ToList(), ranks);
    }

    [Fact]
    public void Summary_cites_pages_and_prefers_numbers_for_figures()
    {
        var report = Pages(
            "Mục tiêu của dự án là giúp sinh viên mượn sách nhanh hơn tại thư viện trường.",
            "Phương pháp: nhóm xây dựng ứng dụng web bằng React và Node.js theo quy trình Scrum.",
            "Kết quả khảo sát 120 sinh viên cho thấy 85% hài lòng với chức năng đặt trước.",
            "Kết luận: hệ thống đáp ứng nhu cầu; hướng phát triển là thêm thông báo qua email.");
        var summary = ReportReviewRules.Summary(report.Units);
        Assert.Equal(1, summary["goals"][0].Refs[0]);
        Assert.Equal(2, summary["methods"][0].Refs[0]);
        Assert.Contains("85%", summary["figures"][0].Text);
        Assert.Equal(4, summary["conclusions"][0].Refs[0]);
    }

    [Fact]
    public void Extras_flag_long_sections_without_brief_keywords_but_skip_structural_ones()
    {
        var filler = string.Join(" ", Enumerable.Repeat("Đội bóng đá của khoa giành giải nhất mùa giải năm nay với nhiều trận thắng đẹp.", 8));
        var report = Pages(
            "1. Phân tích yêu cầu\nNhóm phân tích yêu cầu người dùng thư viện và thiết kế cơ sở dữ liệu quan hệ cho hệ thống.",
            "2. Hoạt động ngoại khóa\n" + filler,
            "4. Tài liệu tham khảo\n" + filler);
        var reqs = ReportReviewRules.Requirements(Description, "");
        var extras = ReportReviewRules.Extras(reqs, report.Units, "Báo cáo phân tích thiết kế");
        Assert.Single(extras);
        Assert.Equal("2. Hoạt động ngoại khóa", extras[0].Section);
    }

    [Fact]
    public void Changes_report_paragraph_diff_requirement_progress_and_feedback()
    {
        var reqs = ReportReviewRules.Requirements(Description, "");
        var before = Text(("Nội dung", "content", "Nhóm phân tích yêu cầu người dùng của hệ thống quản lý thư viện.\nĐoạn cũ sẽ bị xóa khỏi bản mới của nhóm."));
        var after = Text(("Nội dung", "content", "Nhóm phân tích yêu cầu người dùng của hệ thống quản lý thư viện.\nNhóm thiết kế cơ sở dữ liệu quan hệ gồm bảng sách, độc giả và phiếu mượn."));
        var previous = new Obj { ["id"] = "p1", ["version"] = 1, ["reviewNote"] = "Bổ sung thiết kế cơ sở dữ liệu và sơ đồ quan hệ", ["decision"] = "RevisionRequested" };
        var changes = ReportReviewRules.Changes(previous, before.FullText, after.FullText,
            ReportReviewRules.Coverage(reqs, before.Units), ReportReviewRules.Coverage(reqs, after.Units));
        Assert.Equal(1, changes.Int("addedCount"));
        Assert.Equal(1, changes.Int("removedCount"));
        var change = Assert.IsType<Obj>(Assert.Single(changes.Arr("requirementChanges")!));
        Assert.Equal("missing", change.Str("before"));
        Assert.True(change.Truthy("improved"));
        Assert.True(changes.O("feedback")!.Dbl("ratio") >= 0.5);
        Assert.Contains("yêu cầu được đáp ứng tốt hơn", changes.Str("summary"));
    }

    [Fact]
    public void Model_output_is_validated_against_refs_and_source_numbers()
    {
        var output = Js.Parse("""{"goals":[{"text":"Giúp sinh viên mượn sách nhanh","refs":[1,99]}],"methods":[],"figures":[{"text":"85% hài lòng","refs":[3]},{"text":"97% hài lòng","refs":[3]}],"conclusions":[]}""") as Obj;
        var parsed = ReportReview.ParseAspects(output!, [1, 2, 3], "Khảo sát cho thấy 85% hài lòng.");
        Assert.Equal([1], parsed["goals"][0].Refs);
        Assert.Single(parsed["figures"]); // 97% không có trong báo cáo → bỏ
        Assert.Equal(["97%"], ReportReviewRules.UnverifiedNumbers("Tỉ lệ 97% và 85% trong bước 1", "đạt 85%"));
    }

    [Fact]
    public void Chunks_keep_at_most_six_labelled_parts()
    {
        var report = Pages(Enumerable.Range(1, 40).Select(i => "Trang " + i + " " + new string('x', 3000)).ToArray());
        var chunks = ReportReview.Chunks(report.Units);
        Assert.InRange(chunks.Count, 2, 6);
        Assert.StartsWith("[#1 · bao-cao.pdf · trang 1]", chunks[0].Text);
        Assert.Equal(40, chunks.Sum(c => c.Refs.Count));
    }

    [Fact]
    public void BuildRules_produces_complete_result_without_model()
    {
        var report = new Obj
        {
            ["id"] = "r2", ["groupId"] = "g", ["milestoneId"] = "m", ["milestoneTitle"] = "Báo cáo phân tích", ["kind"] = "Progress",
            ["version"] = 2, ["description"] = Description, ["expectedOutput"] = "", ["driveUrl"] = "",
        };
        var text = Pages("Mục tiêu là phân tích yêu cầu người dùng của hệ thống quản lý thư viện cho sinh viên.");
        var previous = new Obj { ["id"] = "r1", ["version"] = 1 };
        var result = ReportReview.BuildRules(report, text, "", [], previous, Pages("Bản cũ chỉ có một đoạn giới thiệu ngắn về đề tài của nhóm."));
        Assert.Equal(3, result.O("stats")!.Int("requirements"));
        Assert.True(result.O("counts")!.Int("high") >= 1);
        Assert.Equal("rules", result.O("summary")!.Str("source"));
        Assert.Equal("r1", result.O("changes")!.O("previous")!.Str("id"));
        Assert.Contains("không ghi vào báo cáo", result.Str("notice"));
        // Kết quả phải tuần tự hóa được để lưu vào ai_runs.result_json.
        Assert.NotNull(Js.Parse(Js.Stringify(result)));
    }
}
