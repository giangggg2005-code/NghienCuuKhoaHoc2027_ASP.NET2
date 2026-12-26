using System.IO.Compression;
using System.Text;
using ProjectDesign.Api.Academics;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Tests;

/// <summary>
/// Port of backend/test/enrollment-import.test.js, plus extra cases (BOM, Vietnamese headers/sheet names,
/// lower-case account codes) whose expected values were produced by running the Node module
/// backend/src/academics/enrollment-import.js on the same inputs.
/// </summary>
public class EnrollmentImportParityTests
{
    private static UploadedFile Upload(string name, byte[] buffer) => new("file", name, "application/octet-stream", buffer);

    private static UploadedFile Upload(string name, string text) => Upload(name, Encoding.UTF8.GetBytes(text));

    private static List<(string? Kind, string? Value, string? Source)> Candidates(Obj result) =>
        result.Arr("candidates")!.Cast<Obj>().Select(c => (c.Str("kind"), c.Str("value"), c.Str("source"))).ToList();

    private static byte[] Zip(params (string Path, string Content)[] entries)
    {
        using var stream = new MemoryStream();
        using (var zip = new ZipArchive(stream, ZipArchiveMode.Create, leaveOpen: true))
        {
            foreach (var (path, content) in entries)
            {
                using var writer = new StreamWriter(zip.CreateEntry(path).Open(), new UTF8Encoding(false));
                writer.Write(content);
            }
        }
        return stream.ToArray();
    }

    private const string ContentTypesHead =
        """<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>""";

    private static string RootRels(string target) =>
        $"""<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="{target}"/></Relationships>""";

    /// <summary>The workbook built by xlsxBuffer() in the Node test, generalised to several sheets of inline strings.</summary>
    private static byte[] Xlsx(params (string Name, string[][] Rows)[] sheets)
    {
        var overrides = """<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>""" +
            string.Concat(sheets.Select((_, i) =>
                $"""<Override PartName="/xl/worksheets/sheet{i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>"""));
        var entries = new List<(string, string)>
        {
            ("[Content_Types].xml", ContentTypesHead + overrides + "</Types>"),
            ("_rels/.rels", RootRels("xl/workbook.xml")),
            ("xl/workbook.xml",
                """<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>""" +
                string.Concat(sheets.Select((s, i) => $"""<sheet name="{s.Name}" sheetId="{i + 1}" r:id="rId{i + 1}"/>""")) +
                "</sheets></workbook>"),
            ("xl/_rels/workbook.xml.rels",
                """<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">""" +
                string.Concat(sheets.Select((_, i) =>
                    $"""<Relationship Id="rId{i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i + 1}.xml"/>""")) +
                "</Relationships>"),
        };
        for (var i = 0; i < sheets.Length; i++)
        {
            var rows = string.Concat(sheets[i].Rows.Select((row, r) =>
                $"""<row r="{r + 1}">""" +
                string.Concat(row.Select((value, c) =>
                    $"""<c r="{(char)('A' + c)}{r + 1}" t="inlineStr"><is><t>{value}</t></is></c>""")) +
                "</row>"));
            entries.Add(($"xl/worksheets/sheet{i + 1}.xml",
                """<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>""" +
                rows + "</sheetData></worksheet>"));
        }
        return Zip([.. entries]);
    }

    /// <summary>docxBuffer() of the Node test: one run per paragraph.</summary>
    private static byte[] Docx(params string[] paragraphs) => Zip(
        ("[Content_Types].xml", ContentTypesHead +
            """<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>"""),
        ("_rels/.rels", RootRels("word/document.xml")),
        ("word/document.xml",
            """<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>""" +
            string.Concat(paragraphs.Select(p => $"<w:p><w:r><w:t>{p}</w:t></w:r></w:p>")) +
            "</w:body></w:document>"));

    // ---------------------------------------------------------------- enrollment-import.test.js

    [Fact]
    public async Task Roster_parser_reads_email_and_account_codes_from_CSV_and_rejects_legacy_formats()
    {
        var result = await EnrollmentImport.ExtractRosterCandidates(
            Upload("roster.csv", "Email;MSSV\nstudent@uef.edu.vn;23501234\nbad@email;23504321"));
        Assert.Equal(
            [("email", "student@uef.edu.vn"), ("code", "23501234"), ("invalid", "bad@email"), ("code", "23504321")],
            Candidates(result).Select(c => (c.Kind, c.Value)).ToList());
        var error = await Assert.ThrowsAsync<AppError>(() =>
            EnrollmentImport.ExtractRosterCandidates(Upload("legacy.xls", "legacy")));
        Assert.Equal("ROSTER_FILE_TYPE", error.Code);
    }

    [Fact]
    public async Task Roster_parser_reads_all_worksheets_from_XLSX_without_executing_formulas()
    {
        var xlsx = Xlsx(("Danh sách lớp", [["Email", "MSSV"], ["student@uef.edu.vn", "23501234"]]));
        var result = await EnrollmentImport.ExtractRosterCandidates(Upload("roster.xlsx", xlsx));
        var candidates = Candidates(result);
        Assert.Contains(candidates, x => x.Value == "student@uef.edu.vn");
        Assert.Contains(candidates, x => x.Value == "23501234");
        Assert.Equal("XLSX", result.O("file")!.Str("format"));
    }

    [Fact]
    public async Task Roster_parser_extracts_plain_identity_text_from_DOCX_without_external_access()
    {
        var docx = Docx("Email: lecturer@uef.edu.vn", "MSSV: 23505678");
        var result = await EnrollmentImport.ExtractRosterCandidates(Upload("roster.docx", docx));
        var candidates = Candidates(result);
        Assert.Contains(candidates, x => x.Value == "lecturer@uef.edu.vn");
        Assert.Contains(candidates, x => x.Value == "23505678");
        Assert.Equal("DOCX", result.O("file")!.Str("format"));
    }

    // ---------------------------------------------------------------- extra cases (expected values from Node)

    [Fact]
    public async Task CSV_with_BOM_CRLF_and_Vietnamese_headers_upper_cases_codes_like_toUpperCase()
    {
        var bytes = new byte[] { 0xEF, 0xBB, 0xBF }.Concat(Encoding.UTF8.GetBytes(
            "Họ và tên,Mã sinh viên,Địa chỉ email\r\nNguyễn Văn A,sv23a001,a@uef.edu.vn\r\nTrần Thị B,straße12,B@UEF.edu.vn\r\n")).ToArray();
        var result = await EnrollmentImport.ExtractRosterCandidates(Upload("ds.csv", bytes));
        Assert.Equal(
            [
                ("code", "SV23A001", "Danh sách · dòng 2"),
                ("email", "a@uef.edu.vn", "Danh sách · dòng 2"),
                // "ß".toUpperCase() === "SS" (multi-character SpecialCasing mapping).
                ("code", "STRASSE12", "Danh sách · dòng 3"),
                ("email", "b@uef.edu.vn", "Danh sách · dòng 3"),
            ],
            Candidates(result));
        var file = result.O("file")!;
        Assert.Equal("ds.csv", file.Str("name"));
        Assert.Equal(130, file.Int("size"));
        Assert.Equal("CSV", file.Str("format"));
        Assert.Empty(result.Arr("warnings")!);
    }

    [Fact]
    public async Task Decomposed_Vietnamese_headers_in_TSV_match_after_diacritics_are_removed()
    {
        // "Mã sinh viên" written in NFD (combining tilde / circumflex) and "Thư điện tử" (đ → d).
        var result = await EnrollmentImport.ExtractRosterCandidates(
            Upload("ds.txt", "STT\tMa\u0303 sinh vie\u0302n\tThư điện tử\n1\tsv-0001\t\"c@uef.edu.vn\"\n"));
        Assert.Equal(
            [("code", "SV-0001", "Danh sách · dòng 2"), ("email", "c@uef.edu.vn", "Danh sách · dòng 2")],
            Candidates(result));
        Assert.Equal("TXT", result.O("file")!.Str("format"));
    }

    [Fact]
    public async Task Account_and_Gmail_headers_normalise_codes_and_flag_invalid_emails()
    {
        var result = await EnrollmentImport.ExtractRosterCandidates(
            Upload("ds.csv", "Tài khoản;Gmail\nnv.an-01;An.Nguyen@Gmail.com\nabc;khong-hop-le\n"));
        Assert.Equal(
            [
                ("code", "NV.AN-01", "Danh sách · dòng 2"),
                ("email", "an.nguyen@gmail.com", "Danh sách · dòng 2"),
                ("invalid", "khong-hop-le", "Danh sách · dòng 3"),
            ],
            Candidates(result));
    }

    [Fact]
    public async Task Text_without_header_collects_email_tokens_and_code_like_cells()
    {
        var result = await EnrollmentImport.ExtractRosterCandidates(
            Upload("ds.txt", "Danh sách: d@uef.edu.vn, e@uef.edu.vn\nsv2024x\n"));
        Assert.Equal(
            [
                ("email", "d@uef.edu.vn", "Danh sách · dòng 1"),
                ("email", "e@uef.edu.vn", "Danh sách · dòng 1"),
                ("code", "SV2024X", "Danh sách · dòng 2"),
            ],
            Candidates(result));
    }

    [Fact]
    public async Task XLSX_reads_every_sheet_with_Vietnamese_sheet_names_as_sources()
    {
        var xlsx = Xlsx(
            ("Danh sách lớp", [["Email", "MSSV"], ["student@uef.edu.vn", "23501234"]]),
            ("Giảng viên", [["Ghi chú"], ["Họ tên", "Mã giảng viên"], ["Đặng Quốc Bảo", "gv0001đ"]]));
        var result = await EnrollmentImport.ExtractRosterCandidates(Upload("ds.xlsx", xlsx));
        Assert.Equal(
            [
                ("email", "student@uef.edu.vn", "Danh sách lớp · dòng 2"),
                ("code", "23501234", "Danh sách lớp · dòng 2"),
                ("code", "GV0001Đ", "Giảng viên · dòng 3"),
            ],
            Candidates(result));
        Assert.Empty(result.Arr("warnings")!);
    }

    [Fact]
    public async Task DOCX_matches_Vietnamese_code_labels_case_insensitively()
    {
        var docx = Docx("Mã sinh viên: sv2350abc", "mã tài khoản - gv-12345", "Liên hệ: Lan@UEF.edu.vn; sai@email");
        var result = await EnrollmentImport.ExtractRosterCandidates(Upload("ds.docx", docx));
        // mammoth separates paragraphs with a blank line, hence lines 1, 3 and 5.
        Assert.Equal(
            [
                ("code", "SV2350ABC", "Tài liệu Word · dòng 1"),
                ("code", "GV-12345", "Tài liệu Word · dòng 3"),
                ("email", "lan@uef.edu.vn", "Tài liệu Word · dòng 5"),
                ("invalid", "sai@email", "Tài liệu Word · dòng 5"),
            ],
            Candidates(result));
        Assert.Empty(result.Arr("warnings")!);
    }

    [Theory]
    [InlineData("ds.csv", "Họ tên\nNguyễn Văn A\n", "ROSTER_EMPTY")]
    [InlineData("ds.xlsx", "hello", "ROSTER_FILE_INVALID")]
    [InlineData("ds.docx", "PKnot a zip", "ROSTER_FILE_PARSE")]
    [InlineData("ds.csv", "", "ROSTER_FILE_REQUIRED")]
    public async Task Rejected_files_use_the_Node_error_codes(string name, string content, string code)
    {
        var error = await Assert.ThrowsAsync<AppError>(() => EnrollmentImport.ExtractRosterCandidates(Upload(name, content)));
        Assert.Equal(422, error.Status);
        Assert.Equal(code, error.Code);
    }

    [Fact]
    public async Task Text_with_binary_bytes_is_rejected()
    {
        var error = await Assert.ThrowsAsync<AppError>(() =>
            EnrollmentImport.ExtractRosterCandidates(Upload("ds.txt", new byte[] { 0x61, 0x00, 0x62 })));
        Assert.Equal("ROSTER_FILE_INVALID", error.Code);
    }
}
