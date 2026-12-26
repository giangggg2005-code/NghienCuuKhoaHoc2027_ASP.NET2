using System.Globalization;
using System.IO.Compression;
using System.Text;
using ProjectDesign.Api.Ai;
using ProjectDesign.Api.Ai.Features;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Tests;

/// <summary>BT-AI-06: render PDF (pdfium), mã hóa PNG và quy tắc thẩm định slide (không cần Ollama/CSDL).</summary>
public class AiSlideReviewTests
{
    /// <summary>PDF tối giản tự dựng: mỗi trang 960×540 pt với một luồng nội dung.</summary>
    public static byte[] MinimalPdf(params string[] contents)
    {
        var objects = new List<string>
        {
            "<< /Type /Catalog /Pages 2 0 R >>",
            "", // Pages, điền sau
            "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        };
        var kids = new List<int>();
        foreach (var content in contents)
        {
            var stream = Encoding.ASCII.GetBytes(content);
            objects.Add("<< /Length " + stream.Length + " >>\nstream\n" + content + "\nendstream");
            var contentId = objects.Count;
            objects.Add("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 960 540] /Resources << /Font << /F1 3 0 R >> >> /Contents " + contentId + " 0 R >>");
            kids.Add(objects.Count);
        }
        objects[1] = "<< /Type /Pages /Kids [" + string.Join(" ", kids.Select(k => k + " 0 R")) + "] /Count " + kids.Count + " >>";
        var output = new StringBuilder("%PDF-1.4\n");
        var offsets = new List<int>();
        for (var i = 0; i < objects.Count; i++)
        {
            offsets.Add(Encoding.ASCII.GetByteCount(output.ToString()));
            output.Append(i + 1).Append(" 0 obj\n").Append(objects[i]).Append("\nendobj\n");
        }
        var xref = Encoding.ASCII.GetByteCount(output.ToString());
        output.Append("xref\n0 ").Append(objects.Count + 1).Append("\n0000000000 65535 f \n");
        foreach (var o in offsets) output.Append(o.ToString("D10", CultureInfo.InvariantCulture)).Append(" 00000 n \n");
        output.Append("trailer\n<< /Size ").Append(objects.Count + 1).Append(" /Root 1 0 R >>\nstartxref\n").Append(xref).Append("\n%%EOF\n");
        return Encoding.ASCII.GetBytes(output.ToString());
    }

    private static readonly string TextPage =
        "BT /F1 28 Tf 60 470 Td (Gioi thieu de tai) Tj ET\n" +
        string.Join("\n", Enumerable.Range(0, 12).Select(i => "BT /F1 16 Tf 60 " + (420 - i * 28) + " Td (Dong noi dung so " + i + " mo ta van de cua nhom du an) Tj ET"));

    private const string ChartPage =
        "BT /F1 28 Tf 60 470 Td (Ket qua khao sat) Tj ET\n" +
        "0.9 0.1 0.1 rg 520 80 120 300 re f\n0.1 0.4 0.9 rg 680 80 120 200 re f";

    [Fact]
    public void Pdf_pages_render_with_pdfium_and_expose_visual_features()
    {
        var pdf = MinimalPdf(TextPage, ChartPage);
        var pages = SlideReviewRender.RenderPdf(pdf);
        Assert.Equal(2, pages.Count);
        Assert.Equal(768, pages[0].Width);
        Assert.Equal(432, pages[0].Height);
        // Trang chữ: có mực, hầu như không có màu; nền trắng sau khi ghép kênh alpha.
        Assert.True(pages[0].Visual.Ink > 0.01);
        Assert.True(pages[0].Visual.Color < 0.01);
        Assert.Equal(255, pages[0].Rgb[0]);
        // Trang biểu đồ: vùng màu lớn, trọng tâm lệch phải.
        Assert.True(pages[1].Visual.Color > 0.05);
        Assert.True(pages[1].Visual.CenterX > 0.55);

        var doc = DocumentText.Extract("f", "slide.pdf", "application/pdf", pdf);
        Assert.Equal(2, doc.Slides.Count);
        Assert.True(doc.Slides[0].Words > 90);
        var slide1 = SlidePage.From(doc.Slides[0], "PDF", pages[0].Visual);
        var slide2 = SlidePage.From(doc.Slides[1], "PDF", pages[1].Visual);
        Assert.False(slide1.HasVisual);
        Assert.True(slide2.HasVisual);
        Assert.Contains(SlideReviewRules.PageFlags(slide1, 2), f => f.Str("code") == "dense" && f.Str("severity") == "high");
        Assert.DoesNotContain(SlideReviewRules.PageFlags(slide2, 2), f => f.Str("code") == "no-visual");
    }

    [Fact]
    public void Png_encoder_writes_valid_chunks_and_lossless_pixels()
    {
        int width = 5, height = 3;
        var rgb = new byte[width * height * 3];
        for (var i = 0; i < rgb.Length; i++) rgb[i] = (byte)(i * 37 % 256);
        var png = SlideReviewPng.Encode(rgb, width, height);
        Assert.Equal(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }, png[..8]);

        var position = 8;
        var idat = new MemoryStream();
        var types = new List<string>();
        while (position < png.Length)
        {
            var length = (png[position] << 24) | (png[position + 1] << 16) | (png[position + 2] << 8) | png[position + 3];
            var type = Encoding.ASCII.GetString(png, position + 4, 4);
            var data = png.AsSpan(position + 8, length);
            var crc = (uint)((png[position + 8 + length] << 24) | (png[position + 9 + length] << 16) | (png[position + 10 + length] << 8) | png[position + 11 + length]);
            Assert.Equal(crc, SlideReviewPng.Crc(data, SlideReviewPng.Crc(Encoding.ASCII.GetBytes(type))) ^ 0xFFFFFFFF);
            if (type == "IHDR")
            {
                Assert.Equal(width, (data[0] << 24) | (data[1] << 16) | (data[2] << 8) | data[3]);
                Assert.Equal(2, data[9]);
            }
            if (type == "IDAT") idat.Write(data);
            types.Add(type);
            position += 12 + length;
        }
        Assert.Equal(["IHDR", "IDAT", "IEND"], types);
        idat.Position = 0;
        using var z = new ZLibStream(idat, CompressionMode.Decompress);
        using var raw = new MemoryStream();
        z.CopyTo(raw);
        var bytes = raw.ToArray();
        Assert.Equal(height * (width * 3 + 1), bytes.Length);
        var decoded = new byte[rgb.Length];
        for (var y = 0; y < height; y++)
        {
            Assert.Equal(1, bytes[y * (width * 3 + 1)]);
            for (var x = 0; x < width * 3; x++)
            {
                var left = x >= 3 ? decoded[y * width * 3 + x - 3] : 0;
                decoded[y * width * 3 + x] = (byte)(bytes[y * (width * 3 + 1) + 1 + x] + left);
            }
        }
        Assert.Equal(rgb, decoded);
    }

    private static SlidePage Slide(int number, string title, string text, int pictures = 0, double cx = 0.5, double? coverage = 0.6, string format = "PPTX") =>
        new(number, title, text, (title + " " + text).Split(' ', StringSplitOptions.RemoveEmptyEntries).Length,
            text.Split('\n').Length, pictures, 0, 0, coverage, cx, 0.5, "", null, format);

    [Fact]
    public void Page_rules_flag_density_missing_visuals_titles_and_layout()
    {
        var dense = Slide(3, "Phân tích", string.Join(" ", Enumerable.Repeat("chữ", 95)));
        Assert.Contains(SlideReviewRules.PageFlags(dense, 10), f => f.Str("code") == "dense");
        Assert.Contains(SlideReviewRules.PageFlags(dense, 10), f => f.Str("code") == "no-visual" && f.Str("severity") == "medium");
        var noTitle = Slide(4, "", "Một vài ý ngắn trên trang không có tiêu đề rõ ràng", pictures: 1, cx: 0.85, coverage: 0.1);
        var flags = SlideReviewRules.PageFlags(noTitle, 10).Select(f => f.Str("code")).ToList();
        Assert.Contains("no-title", flags);
        Assert.Contains("off-center", flags);
        Assert.DoesNotContain("small", flags); // có hình thì không xét vùng phủ chữ
        Assert.DoesNotContain("no-visual", flags);
        var cover = Slide(1, "Đề tài", string.Join(" ", Enumerable.Repeat("từ", 30)));
        Assert.DoesNotContain(SlideReviewRules.PageFlags(cover, 10), f => f.Str("code") == "no-visual");
    }

    [Fact]
    public void Flow_finds_sections_skips_agenda_and_reports_order()
    {
        var pages = new List<SlidePage>
        {
            Slide(1, "Hệ thống thư viện", "Nhóm 5"),
            Slide(2, "Nội dung trình bày", "Giới thiệu\nGiải pháp\nKết quả\nKết luận"),
            Slide(3, "Kết quả thử nghiệm", "Số liệu thử nghiệm"),
            Slide(4, "Giới thiệu", "Bối cảnh"),
            Slide(5, "Giải pháp", "Kiến trúc"),
            Slide(6, "Kết luận", "Hướng phát triển"),
        };
        var flow = SlideReviewRules.Flow(pages);
        Assert.Equal([2], flow.Arr("agendaSlides")!.Select(Js.ToInt).Select(i => i!.Value).ToList());
        var sections = flow.Arr("sections")!.OfType<Obj>().ToDictionary(s => s.Str("key")!);
        Assert.Equal(4, sections["intro"].Int("slide"));
        Assert.Equal(3, sections["results"].Int("slide"));
        Assert.False(sections["closing"].Truthy("found"));
        Assert.False(flow.Truthy("orderOk"));
        Assert.Contains(flow.Arr("issues")!.OfType<Obj>(), i => i.Str("code") == "order-results");
    }

    [Fact]
    public void Alignment_checks_report_points_sections_and_numbers()
    {
        var doc = new DocumentContent("r", "bao-cao.pdf", "PDF", false,
        [
            new DocPage(1, "1. Phân tích yêu cầu\nNhóm phỏng vấn thủ thư và sinh viên để phân tích yêu cầu mượn sách trực tuyến của thư viện."),
            new DocPage(2, "2. Thiết kế cơ sở dữ liệu\nCơ sở dữ liệu gồm các bảng sách, độc giả và phiếu mượn với khóa ngoại rõ ràng."),
            new DocPage(3, "3. Kết quả khảo sát\nKhảo sát 120 sinh viên cho thấy 85% muốn đặt trước sách qua ứng dụng di động."),
        ], ["1. Phân tích yêu cầu", "2. Thiết kế cơ sở dữ liệu", "3. Kết quả khảo sát"], [], []);
        var report = ReportReviewSource.Build([("bao-cao.pdf", "attachment", doc)], []);
        var pages = new List<SlidePage>
        {
            Slide(1, "Phân tích yêu cầu", "Phỏng vấn thủ thư và sinh viên về mượn sách trực tuyến"),
            Slide(2, "Kết quả khảo sát", "120 sinh viên, 92% muốn đặt trước sách qua ứng dụng"),
        };
        var alignment = SlideReviewRules.Alignment(pages, report);
        var sections = alignment.Arr("sections")!.OfType<Obj>().ToList();
        Assert.True(sections[0].Truthy("covered"));
        Assert.Equal(1, sections[0].Int("slide"));
        Assert.False(sections[1].Truthy("covered")); // thiết kế CSDL không có trên slide
        var number = Assert.IsType<Obj>(Assert.Single(alignment.Arr("numbers")!));
        Assert.Equal("92%", number.Str("value"));
        Assert.Contains(alignment.Arr("issues")!.OfType<Obj>(), i => i.Str("text")!.Contains("Thiết kế cơ sở dữ liệu"));
        Assert.InRange(alignment.Dbl("coverageRatio")!.Value, 0.2, 0.9);
    }

    [Fact]
    public void Vision_pages_prefer_flagged_pages_then_spread_evenly()
    {
        var pages = Enumerable.Range(1, 30).Select(n => (n, n is 7 or 21 ? 3 : 0)).ToList();
        var chosen = SlideReviewRules.VisionPages(pages, 6);
        Assert.Equal(6, chosen.Count);
        Assert.Contains(7, chosen);
        Assert.Contains(21, chosen);
        Assert.Equal(chosen.OrderBy(n => n).ToList(), chosen);
        Assert.Equal([1, 2, 3], SlideReviewRules.VisionPages([(1, 0), (2, 0), (3, 0)], 8));
        Assert.Empty(SlideReviewRules.VisionPages(pages, 0));
    }

    [Fact]
    public void BuildRules_marks_pptx_limits_and_counts()
    {
        var doc = new DocumentContent("f", "slide.pptx", "PPTX", false, [new DocPage(1, "Đề tài")], [], [], []);
        var pages = new List<SlidePage> { Slide(1, "Đề tài", "Nhóm 5"), Slide(2, "", string.Join(" ", Enumerable.Repeat("chữ", 100))) };
        var result = SlideReview.BuildRules(doc, pages, rendered: false, renderNote: null, report: null, reportText: null);
        Assert.Contains(result.Arr("limits")!.Select(Js.JsString), l => l.Contains("PPTX không render"));
        Assert.Null(result.Get("alignment"));
        Assert.True(result.O("counts")!.Int("high") >= 1);
        Assert.NotNull(Js.Parse(Js.Stringify(result)));
    }
}
