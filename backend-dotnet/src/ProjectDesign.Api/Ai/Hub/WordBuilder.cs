using System.IO.Compression;
using System.Text;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Hub;

/// <summary>
/// Port of backend/src/ai/word-builder.js (docx.js trong commit f378870 là bản trùng y hệt, gộp vào đây): tạo tài
/// liệu Word (.docx) từ nội dung hội thoại AI.
///
/// Tự dựng gói Open XML bằng System.IO.Compression (bản Node dùng JSZip) nên không cần thư viện ngoài và không
/// gọi dịch vụ bên ngoài. Nội dung chỉ chứa dữ liệu người dùng đã nhập. Các phần XML giữ nguyên văn bản Node.
/// </summary>
public static class WordBuilder
{
    private static string EscapeXml(string value) =>
        value.Replace("&", "&amp;").Replace("<", "&lt;").Replace(">", "&gt;").Replace("\"", "&quot;").Replace("'", "&apos;");

    /// <summary>Bỏ ký tự điều khiển không hợp lệ trong XML (U+0000–U+0008, U+000B, U+000C, U+000E–U+001F).</summary>
    private static string Clean(string value)
    {
        var sb = new StringBuilder(value.Length);
        foreach (var c in value)
            if (!(c <= '\u0008' || c == '\u000B' || c == '\u000C' || (c >= '\u000E' && c <= '\u001F')))
                sb.Append(c);
        return sb.ToString();
    }

    private static string Text(object? value) => value is null or JsUndefined ? "" : Js.JsString(value);

    private static string Paragraph(object? text, string style = "")
    {
        var properties = style.Length > 0 ? $"<w:pPr><w:pStyle w:val=\"{style}\"/></w:pPr>" : "";
        return $"<w:p>{properties}<w:r><w:t xml:space=\"preserve\">{EscapeXml(Clean(Text(text)))}</w:t></w:r></w:p>";
    }

    private static string Heading(object? text, int level = 1) => Paragraph(text, "Heading" + level);

    /// <summary>
    /// buildDocx(document): document = { title, sections?: [{ title?, paragraphs: string[] }],
    /// tables?: [{ headings: string[], rows: string[][] }] } → nội dung tệp .docx.
    /// </summary>
    public static byte[] BuildDocx(Obj document)
    {
        var body = new StringBuilder();
        body.Append(Heading(document.Get("title") ?? "Tài liệu tổng hợp", 1));
        foreach (var section in document.Arr("sections")?.OfType<Obj>() ?? [])
        {
            if (Js.Truthy(section.Get("title"))) body.Append(Heading(section.Get("title"), 2));
            foreach (var line in section.Arr("paragraphs") ?? [])
                if (Js.Truthy(line) && Js.Trim(Text(line)).Length > 0) body.Append(Paragraph(line));
        }
        foreach (var table in document.Arr("tables")?.OfType<Obj>() ?? [])
        {
            var rows = new StringBuilder();
            var allRows = new List<List<object?>> { table.Arr("headings") ?? [] };
            allRows.AddRange((table.Arr("rows") ?? []).OfType<List<object?>>());
            foreach (var row in allRows)
            {
                rows.Append("<w:tr>");
                foreach (var cell in row)
                    rows.Append("<w:tc><w:tcPr><w:tcW w:w=\"3000\" w:type=\"dxa\"/></w:tcPr>").Append(Paragraph(cell)).Append("</w:tc>");
                rows.Append("</w:tr>");
            }
            body.Append("<w:tbl><w:tblPr><w:tblStyle w:val=\"TableGrid\"/><w:tblW w:w=\"0\" w:type=\"auto\"/></w:tblPr>")
                .Append(rows).Append("</w:tbl>");
        }
        body.Append(Paragraph(
            "Tài liệu do Trợ lý AI tổng hợp từ nội dung trong hệ thống. Người dùng chịu trách nhiệm kiểm tra nội dung trước khi sử dụng."));
        var documentXml =
            "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>" +
            "<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body>" + body +
            "<w:sectPr><w:pgSz w:w=\"11906\" w:h=\"16838\"/><w:pgMar w:top=\"1134\" w:right=\"1134\" w:bottom=\"1134\" w:left=\"1134\"/></w:sectPr></w:body></w:document>";

        using var output = new MemoryStream();
        using (var zip = new ZipArchive(output, ZipArchiveMode.Create, leaveOpen: true, entryNameEncoding: Encoding.UTF8))
        {
            Add(zip, "[Content_Types].xml", ContentTypes);
            Add(zip, "_rels/.rels", RootRels);
            Add(zip, "word/_rels/document.xml.rels",
                "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"styles.xml\"/></Relationships>");
            Add(zip, "word/document.xml", documentXml);
            Add(zip, "word/styles.xml", Styles);
        }
        return output.ToArray();
    }

    private static void Add(ZipArchive zip, string name, string content)
    {
        var entry = zip.CreateEntry(name, CompressionLevel.Optimal);
        using var stream = entry.Open();
        var bytes = new UTF8Encoding(false).GetBytes(content);
        stream.Write(bytes);
    }

    private const string ContentTypes =
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/><Override PartName=\"/word/styles.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml\"/></Types>";

    private const string RootRels =
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"word/document.xml\"/></Relationships>";

    private const string Styles =
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><w:styles xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:style w:type=\"paragraph\" w:styleId=\"Heading1\"><w:name w:val=\"heading 1\"/><w:pPr><w:outlineLvl w:val=\"0\"/></w:pPr><w:rPr><w:b/><w:sz w:val=\"32\"/></w:rPr></w:style><w:style w:type=\"paragraph\" w:styleId=\"Heading2\"><w:name w:val=\"heading 2\"/><w:pPr><w:outlineLvl w:val=\"1\"/></w:pPr><w:rPr><w:b/><w:sz w:val=\"26\"/></w:rPr></w:style></w:styles>";
}
