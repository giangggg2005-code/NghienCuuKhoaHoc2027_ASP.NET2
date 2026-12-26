using System.Text;
using DocumentFormat.OpenXml.Packaging;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Files;
using ProjectDesign.Api.Lib;
using UglyToad.PdfPig;
using UglyToad.PdfPig.DocumentLayoutAnalysis.TextExtractor;
using A = DocumentFormat.OpenXml.Drawing;
using P = DocumentFormat.OpenXml.Presentation;
using W = DocumentFormat.OpenXml.Wordprocessing;

namespace ProjectDesign.Api.Ai;

public sealed record DocPage(int Number, string Text);

/// <summary>Đặc trưng bố cục của một trang slide (PPTX) hoặc trang PDF dạng slide.</summary>
public sealed record SlideInfo(
    int Number,
    string Title,
    string Text,
    int Words,
    int Pictures,
    int Charts,
    int Tables,
    int Shapes,
    double Coverage,
    double CenterX,
    double CenterY,
    string Notes);

/// <summary>
/// Văn bản trích từ tệp: trang (PDF: số trang thật; DOCX: theo ngắt trang đã lưu, có thể gần đúng),
/// tiêu đề mục, đặc trưng slide (PPTX). Bytes giữ lại để render ảnh trang PDF cho mô hình thị giác.
/// </summary>
public sealed record DocumentContent(
    string AttachmentId,
    string Name,
    string Format,
    bool PagesApproximate,
    List<DocPage> Pages,
    List<string> Headings,
    List<SlideInfo> Slides,
    byte[] Bytes)
{
    public string FullText => string.Join("\n\n", Pages.Select(p => p.Text));
    public int Characters => Pages.Sum(p => p.Text.Length);
}

/// <summary>
/// Đọc tệp đính kèm đã qua kiểm tra (Clean) với đúng ACL của người yêu cầu rồi trích văn bản cục bộ.
/// Hỗ trợ PDF, DOCX, PPTX, TXT/MD/CSV. Không gọi dịch vụ ngoài.
/// </summary>
public static class DocumentText
{
    public const int MaxPages = 300;
    public const int MaxCharacters = 600_000;

    public static async Task<DocumentContent> Load(Database db, AppConfig config, CurrentUser user, string attachmentId)
    {
        var file = await FileService.AttachmentAccess(db, user, attachmentId);
        Errors.Ensure(file.Str("status") == "Clean", 409, "FILE_NOT_CLEAN",
            "Tệp chưa qua kiểm tra an toàn nên AI chưa đọc được.");
        var path = Path.Combine(FileService.StorageDirectory(config), file.Str("storageName")!);
        Errors.Ensure(File.Exists(path), 404, "NOT_FOUND", "Không tìm thấy nội dung tệp.");
        var bytes = await File.ReadAllBytesAsync(path);
        return Extract(file.Str("id")!, file.Str("name") ?? "", file.Str("mime") ?? "", bytes);
    }

    public static DocumentContent Extract(string id, string name, string mime, byte[] bytes)
    {
        var extension = Path.GetExtension(name).ToLowerInvariant();
        try
        {
            return extension switch
            {
                ".pdf" => Pdf(id, name, bytes),
                ".docx" => Docx(id, name, bytes),
                ".pptx" => Pptx(id, name, bytes),
                ".txt" or ".md" or ".csv" => PlainText(id, name, bytes),
                _ when mime == "application/pdf" => Pdf(id, name, bytes),
                _ when mime.StartsWith("text/", StringComparison.Ordinal) => PlainText(id, name, bytes),
                _ => throw new AppError(422, "AI_FILE_TYPE",
                    "AI chỉ đọc được tệp PDF, DOCX, PPTX hoặc văn bản thuần (TXT/MD/CSV)."),
            };
        }
        catch (Exception error) when (error is not AppError)
        {
            throw new AppError(422, "AI_FILE_PARSE", "Không đọc được nội dung tệp. Hãy kiểm tra tệp không bị hỏng hoặc khóa mật khẩu.");
        }
    }

    private static DocumentContent Pdf(string id, string name, byte[] bytes)
    {
        var pages = new List<DocPage>();
        var slides = new List<SlideInfo>();
        using var document = PdfDocument.Open(bytes);
        var total = 0;
        foreach (var page in document.GetPages())
        {
            if (pages.Count >= MaxPages || total >= MaxCharacters) break;
            var text = Clean(ContentOrderTextExtractor.GetText(page));
            total += text.Length;
            pages.Add(new DocPage(page.Number, text));
            var words = Words(text);
            var images = page.GetImages().Count();
            var firstLine = text.Split('\n', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? "";
            slides.Add(new SlideInfo(page.Number, AiStore.Truncate(firstLine, 160), text, words, images, 0, 0, 0, 0, 0.5, 0.5, ""));
        }
        return new DocumentContent(id, name, "PDF", false, pages, Headings(pages), slides, bytes);
    }

    private static DocumentContent Docx(string id, string name, byte[] bytes)
    {
        using var stream = new MemoryStream(bytes, writable: false);
        using var document = WordprocessingDocument.Open(stream, false);
        var body = document.MainDocumentPart?.Document?.Body;
        var pages = new List<DocPage>();
        var headings = new List<string>();
        var current = new StringBuilder();
        var number = 1;
        var total = 0;
        void Flush()
        {
            pages.Add(new DocPage(number, Clean(current.ToString())));
            current.Clear();
            number++;
        }
        foreach (var paragraph in body?.Descendants<W.Paragraph>() ?? [])
        {
            if (total >= MaxCharacters || pages.Count >= MaxPages) break;
            // Ngắt trang Word đã lưu (lastRenderedPageBreak) hoặc ngắt trang thủ công.
            var breaks = paragraph.Descendants<W.LastRenderedPageBreak>().Count() +
                paragraph.Descendants<W.Break>().Count(b => b.Type?.Value == W.BreakValues.Page);
            if (breaks > 0 && current.Length > 0) Flush();
            var text = string.Concat(paragraph.Descendants<W.Text>().Select(t => t.Text));
            if (text.Length == 0) continue;
            total += text.Length;
            var style = paragraph.ParagraphProperties?.ParagraphStyleId?.Val?.Value ?? "";
            if (style.StartsWith("Heading", StringComparison.OrdinalIgnoreCase) ||
                style.Contains("Title", StringComparison.OrdinalIgnoreCase) ||
                style.StartsWith("Tieude", StringComparison.OrdinalIgnoreCase))
                headings.Add(AiStore.Truncate(text.Trim(), 200));
            current.AppendLine(text);
        }
        if (current.Length > 0 || pages.Count == 0) Flush();
        if (headings.Count == 0) headings = Headings(pages);
        return new DocumentContent(id, name, "DOCX", true, pages.Where(p => p.Text.Length > 0).ToList(), headings, [], bytes);
    }

    private static DocumentContent Pptx(string id, string name, byte[] bytes)
    {
        using var stream = new MemoryStream(bytes, writable: false);
        using var document = PresentationDocument.Open(stream, false);
        var presentationPart = document.PresentationPart!;
        var size = presentationPart.Presentation?.SlideSize;
        double width = size?.Cx?.Value ?? 12192000, height = size?.Cy?.Value ?? 6858000;
        var pages = new List<DocPage>();
        var slides = new List<SlideInfo>();
        var number = 0;
        foreach (var slideId in presentationPart.Presentation?.SlideIdList?.Elements<P.SlideId>() ?? [])
        {
            if (++number > MaxPages) break;
            if (presentationPart.GetPartById(slideId.RelationshipId!) is not SlidePart part) continue;
            var tree = part.Slide?.CommonSlideData?.ShapeTree;
            var title = "";
            var lines = new List<string>();
            double area = 0, cx = 0, cy = 0, weight = 0;
            var shapes = 0;
            foreach (var shape in tree?.Elements<P.Shape>() ?? [])
            {
                shapes++;
                var text = string.Join("\n", shape.Descendants<A.Paragraph>()
                    .Select(p => string.Concat(p.Descendants<A.Text>().Select(t => t.Text))).Where(t => t.Length > 0));
                var placeholder = shape.NonVisualShapeProperties?.ApplicationNonVisualDrawingProperties?.PlaceholderShape?.Type?.Value;
                if (title.Length == 0 && (placeholder == P.PlaceholderValues.Title || placeholder == P.PlaceholderValues.CenteredTitle))
                    title = text;
                else if (text.Length > 0) lines.Add(text);
                var transform = shape.ShapeProperties?.Transform2D;
                if (transform?.Offset is { } offset && transform.Extents is { } extents)
                {
                    double w = extents.Cx?.Value ?? 0, h = extents.Cy?.Value ?? 0;
                    var a = w * h;
                    area += a;
                    cx += ((offset.X?.Value ?? 0) + w / 2) * a;
                    cy += ((offset.Y?.Value ?? 0) + h / 2) * a;
                    weight += a;
                }
            }
            var pictures = tree?.Descendants<P.Picture>().Count() ?? 0;
            var frames = tree?.Descendants<P.GraphicFrame>().ToList() ?? [];
            var charts = frames.Count(f => f.Descendants<A.GraphicData>().Any(g => (g.Uri?.Value ?? "").Contains("chart")));
            var tables = frames.Count(f => f.Descendants<A.Table>().Any());
            var notes = part.NotesSlidePart?.NotesSlide is { } notesSlide
                ? string.Join("\n", notesSlide.Descendants<A.Text>().Select(t => t.Text))
                : "";
            var body = string.Join("\n", lines);
            var full = Clean((title.Length > 0 ? title + "\n" : "") + body);
            pages.Add(new DocPage(number, full));
            slides.Add(new SlideInfo(number, AiStore.Truncate(title, 200), Clean(body), Words(full), pictures, charts, tables,
                shapes, Math.Min(1, area / (width * height)),
                weight > 0 ? cx / weight / width : 0.5, weight > 0 ? cy / weight / height : 0.5,
                AiStore.Truncate(Clean(notes), 2000)));
        }
        return new DocumentContent(id, name, "PPTX", false, pages, slides.Select(s => s.Title).Where(t => t.Length > 0).ToList(),
            slides, bytes);
    }

    private static DocumentContent PlainText(string id, string name, byte[] bytes)
    {
        var text = Encoding.UTF8.GetString(bytes);
        if (text.Length > 0 && text[0] == '\uFEFF') text = text[1..];
        if (text.Length > MaxCharacters) text = text[..MaxCharacters];
        var pages = new List<DocPage>();
        const int size = 3000;
        for (var i = 0; i < text.Length; i += size)
            pages.Add(new DocPage(pages.Count + 1, Clean(text.Substring(i, Math.Min(size, text.Length - i)))));
        if (pages.Count == 0) pages.Add(new DocPage(1, ""));
        return new DocumentContent(id, name, "TXT", true, pages, Headings(pages), [], bytes);
    }

    /// <summary>Dòng ngắn có dạng tiêu đề (1. / 1.2 / CHƯƠNG / MỤC) dùng làm mục lục khi tệp không có style.</summary>
    private static List<string> Headings(List<DocPage> pages) =>
        pages.SelectMany(p => p.Text.Split('\n'))
            .Select(l => l.Trim())
            .Where(l => l.Length is >= 3 and <= 120 &&
                System.Text.RegularExpressions.Regex.IsMatch(l, @"^(?:(?:\d+\.)+\d*\s+\S|(?:CHƯƠNG|Chương|PHẦN|Phần|MỤC|Mục)\s+\S|[IVX]+\.\s+\S)"))
            .Distinct()
            .Take(80)
            .ToList();

    private static string Clean(string text) =>
        System.Text.RegularExpressions.Regex.Replace(text.Replace("\r\n", "\n").Replace('\r', '\n'), @"[ \t\u00A0]+", " ")
            .Replace("\n\n\n", "\n\n").Trim();

    private static int Words(string text) =>
        text.Split([' ', '\n', '\t'], StringSplitOptions.RemoveEmptyEntries).Length;
}
