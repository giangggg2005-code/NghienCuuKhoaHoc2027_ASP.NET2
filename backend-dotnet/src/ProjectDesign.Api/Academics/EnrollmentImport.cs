using System.Globalization;
using System.IO.Compression;
using System.Text;
using System.Xml;
using System.Xml.Linq;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Academics;

/// <summary>
/// Port of backend/src/academics/enrollment-import.js: extracts exact e-mail / account-code candidates from an
/// uploaded roster (XLSX, DOCX, CSV, TXT). Nothing is guessed fuzzily and nothing leaves the process.
/// </summary>
/// <remarks>
/// PORT-NOTE: the Node module delegates to read-excel-file 9.3 (XLSX) and mammoth 1.13 extractRawText (DOCX).
/// Both readers are ported here on top of System.IO.Compression and System.Xml so that rows, lines, warnings
/// and failure conditions follow the same rules (see <see cref="Xlsx"/> and <see cref="Docx"/>).
/// DocumentFormat.OpenXml is deliberately not used: its package validation and typed DOM accept/reject
/// different files and hide the raw text rules the Node libraries apply.
/// </remarks>
public static partial class EnrollmentImport
{
    private const int MaxCandidates = 1000;

    /// <summary>ECMAScript \s (inside a character class): .NET \s also matches U+0085 and misses U+FEFF.</summary>
    private const string Space = @"\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";

    private static readonly HashSet<string> EmailHeaders =
        new(StringComparer.Ordinal) { "email", "e mail", "gmail", "thu dien tu", "dia chi email" };
    private static readonly HashSet<string> CodeHeaders =
        new(StringComparer.Ordinal) { "mssv", "ma sinh vien", "ma giang vien", "ma tai khoan", "account id" };
    private static readonly HashSet<string> AccountHeaders =
        new(StringComparer.Ordinal) { "tai khoan", "account", "username" };

    private const string LeadingJunk = "\"'`([{<";
    private const string TrailingJunk = "\"'`])}>.,:;";

    /// <summary>String(value) for the cell values produced by the readers.</summary>
    private static string Text(object? value) => value switch
    {
        string s => s,
        JsDate date => date.ToString(),
        _ => Js.JsString(value),
    };

    private static string Clean(object? value)
    {
        var text = value is null or JsUndefined ? "" : Text(value);
        if (text.Length > 0 && text[0] == '\uFEFF') text = text[1..];
        // .replace(/^["'`([{<]+|["'`\])}>.,:;]+$/g, "")
        int start = 0, end = text.Length;
        while (start < end && LeadingJunk.Contains(text[start])) start++;
        while (end > start && TrailingJunk.Contains(text[end - 1])) end--;
        return Js.Trim(text[start..end]);
    }

    private static string Key(object? value)
    {
        var text = Clean(value);
        // PORT-NOTE: String.prototype.normalize never throws; .NET rejects lone surrogates, which then stay as they are.
        try { text = text.Normalize(NormalizationForm.FormD); }
        catch (ArgumentException) { }
        text = RemoveDiacritics(text).Replace('\u0111', 'd').Replace('\u0110', 'd');
        text = JsLower(text);
        text = Js.Re("[_-]+").Replace(text, " ");
        return Js.Re("[" + Space + "]+").Replace(text, " ");
    }

    private static bool LooksLikeCode(object? value)
    {
        var text = Clean(value);
        if (text.Length < 4 || text.Length > 30) return false;
        var digit = false;
        for (var i = 0; i < text.Length; i++)
        {
            var c = text[i];
            if (c is >= '0' and <= '9') { digit = true; continue; }
            if (c is '.' or '_' or '-') continue;
            // /^[\p{L}\d._-]+$/u works on code points.
            int codePoint = c;
            if (char.IsHighSurrogate(c) && i + 1 < text.Length && char.IsLowSurrogate(text[i + 1]))
                codePoint = char.ConvertToUtf32(c, text[++i]);
            else if (char.IsSurrogate(c)) return false;
            if (CharUnicodeInfo.GetUnicodeCategory(codePoint) is not (UnicodeCategory.UppercaseLetter
                or UnicodeCategory.LowercaseLetter or UnicodeCategory.TitlecaseLetter
                or UnicodeCategory.ModifierLetter or UnicodeCategory.OtherLetter))
                return false;
        }
        return digit;
    }

    private static void AddCandidate(List<object?> items, object? raw, string source, string? forcedKind)
    {
        var value = Clean(raw);
        if (value.Length == 0) return;
        if (Z.Email().SafeParse(JsLower(value), out var email))
        {
            items.Add(new Obj { ["kind"] = "email", ["value"] = email, ["source"] = source });
            return;
        }
        if (forcedKind == "email" || value.Contains('@'))
        {
            items.Add(new Obj { ["kind"] = "invalid", ["value"] = value, ["source"] = source });
            return;
        }
        if ((forcedKind == "code" || forcedKind == "account") && LooksLikeCode(value))
            items.Add(new Obj { ["kind"] = "code", ["value"] = JsUpper(value), ["source"] = source });
    }

    private static IEnumerable<string> EmailTokens(string text) =>
        Js.Re("[^" + Space + ",;|]+@[^" + Space + ",;|]+").Matches(text).Select(m => m.Value);

    private static void CandidatesFromRows(List<List<object?>> rows, string sourceName, List<object?> items)
    {
        var limited = rows.Count > 5000 ? rows.GetRange(0, 5000) : rows;
        var headerIndex = -1;
        var columns = new List<(int ColumnIndex, string Kind)>();
        for (var rowIndex = 0; rowIndex < Math.Min(limited.Count, 20); rowIndex++)
        {
            var found = new List<(int ColumnIndex, string Kind)>();
            var cells = limited[rowIndex];
            for (var columnIndex = 0; columnIndex < cells.Count; columnIndex++)
            {
                var header = Key(cells[columnIndex]);
                if (EmailHeaders.Contains(header)) found.Add((columnIndex, "email"));
                else if (CodeHeaders.Contains(header)) found.Add((columnIndex, "code"));
                else if (AccountHeaders.Contains(header)) found.Add((columnIndex, "account"));
            }
            if (found.Count > 0)
            {
                headerIndex = rowIndex;
                columns = found;
                break;
            }
        }

        for (var rowIndex = 0; rowIndex < limited.Count; rowIndex++)
        {
            var row = limited[rowIndex] ?? [];
            var source = sourceName + " · dòng " + (rowIndex + 1).ToString(CultureInfo.InvariantCulture);
            if (headerIndex < 0)
                foreach (var cell in row)
                {
                    var text = Clean(cell);
                    foreach (var token in EmailTokens(text))
                        AddCandidate(items, token, source, "email");
                }
            if (headerIndex >= 0 && rowIndex > headerIndex)
            {
                foreach (var column in columns)
                    AddCandidate(items, column.ColumnIndex < row.Count ? row[column.ColumnIndex] : null, source, column.Kind);
            }
            else if (headerIndex < 0)
            {
                foreach (var cell in row)
                    if (LooksLikeCode(cell)) AddCandidate(items, cell, source, "code");
            }
        }
    }

    private static List<List<object?>> TextRows(byte[] buffer)
    {
        // buffer.toString("utf8") keeps a BOM; the replace removes it.
        var text = Encoding.UTF8.GetString(buffer);
        if (text.Length > 0 && text[0] == '\uFEFF') text = text[1..];
        var cell = Js.Re("\\t|;|,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)");
        return Js.Re(@"\r?\n").Split(text)
            .Select(line => cell.Split(line).Cast<object?>().ToList())
            .ToList();
    }

    private static void ValidateContainer(UploadedFile? file, string extension)
    {
        if (file?.Buffer is not { Length: > 0 })
            throw new AppError(422, "ROSTER_FILE_REQUIRED", "Hãy chọn tệp danh sách cần đối chiếu.");
        if (extension is ".xlsx" or ".docx")
        {
            // subarray(0, 2).toString("ascii") clears the high bit of every byte.
            var buffer = file.Buffer;
            var signature = buffer.Length >= 2 && (buffer[0] & 0x7F) == 'P' && (buffer[1] & 0x7F) == 'K';
            if (!signature)
                throw new AppError(422, "ROSTER_FILE_INVALID", "Tệp Office không đúng định dạng ZIP Open XML.");
        }
        else if (Array.IndexOf(file.Buffer, (byte)0) >= 0)
        {
            throw new AppError(422, "ROSTER_FILE_INVALID", "Tệp văn bản chứa dữ liệu nhị phân không hợp lệ.");
        }
    }

    /// <summary>
    /// extractRosterCandidates(file): { file: { name, size, format }, candidates: [{ kind, value, source }], warnings }.
    /// kind is "email", "code" or "invalid". Throws AppError 422 ROSTER_* exactly like the Node module.
    /// </summary>
    public static Task<Obj> ExtractRosterCandidates(UploadedFile? file)
    {
        var extension = ExtName(file?.OriginalName ?? "").ToLowerInvariant();
        if (extension is not (".xlsx" or ".docx" or ".csv" or ".txt"))
            throw new AppError(422, "ROSTER_FILE_TYPE",
                "Chỉ hỗ trợ XLSX, DOCX, CSV hoặc TXT. Hãy lưu tệp DOC/XLS cũ sang định dạng mới.");
        ValidateContainer(file, extension);

        var items = new List<object?>();
        var warnings = new List<object?>();
        try
        {
            if (extension == ".xlsx")
            {
                foreach (var sheet in Xlsx.Read(file!.Buffer))
                    CandidatesFromRows(sheet.Data!, string.IsNullOrEmpty(sheet.Sheet) ? "Trang tính" : sheet.Sheet, items);
            }
            else if (extension == ".docx")
            {
                var result = Docx.ExtractRawText(file!.Buffer);
                var lines = Js.Re(@"\r?\n").Split(result.Value);
                var codePattern = Js.Re(
                    "(?:mssv|mã[" + Space + "]+sinh[" + Space + "]+viên|ma[" + Space + "]+sinh[" + Space + "]+vien|mã[" +
                    Space + "]+tài[" + Space + "]+khoản|ma[" + Space + "]+tai[" + Space + "]+khoan)[" + Space +
                    @"]*[:\-]?[" + Space + @"]*([\p{L}\d._-]{4,30})", "iu");
                for (var index = 0; index < lines.Length; index++)
                {
                    var source = "Tài liệu Word · dòng " + (index + 1).ToString(CultureInfo.InvariantCulture);
                    foreach (var token in EmailTokens(lines[index]))
                        AddCandidate(items, token, source, "email");
                    // PORT-NOTE: with the JS "u" flag \p{L} also covers letters outside the BMP; .NET matches UTF-16
                    // units, so such a letter ends the captured code here.
                    var code = codePattern.Match(lines[index]);
                    if (code.Success) AddCandidate(items, code.Groups[1].Value, source, "code");
                }
                if (result.HasMessages)
                    warnings.Add("Một số định dạng trình bày trong Word đã được bỏ qua khi đọc danh sách.");
            }
            else
            {
                CandidatesFromRows(TextRows(file!.Buffer), "Danh sách", items);
            }
        }
        catch (Exception error) when (error is not AppError)
        {
            throw new AppError(422, "ROSTER_FILE_PARSE",
                "Không đọc được tệp. Hãy kiểm tra tệp không bị hỏng và dùng đúng định dạng.");
        }

        if (items.Count == 0)
            throw new AppError(422, "ROSTER_EMPTY", "Không tìm thấy email hoặc mã tài khoản trong tệp.");
        if (items.Count > MaxCandidates)
            throw new AppError(422, "ROSTER_TOO_MANY",
                "Tệp có quá " + MaxCandidates.ToString(CultureInfo.InvariantCulture) +
                " dòng tài khoản. Hãy chia thành nhiều lần nhập.");
        return Task.FromResult(new Obj
        {
            ["file"] = new Obj
            {
                ["name"] = file!.OriginalName,
                ["size"] = file.Size,
                ["format"] = extension[1..].ToUpperInvariant(),
            },
            ["candidates"] = items,
            ["warnings"] = warnings,
        });
    }

    // ------------------------------------------------------------------------------------------------------
    // JavaScript helpers
    // ------------------------------------------------------------------------------------------------------

    /// <summary>
    /// node:path extname(). PORT-NOTE: Node picks win32 or posix rules from the server platform; the same choice
    /// is made here (backslash and drive letters only count on Windows).
    /// </summary>
    private static string ExtName(string path)
    {
        var windows = OperatingSystem.IsWindows();
        var start = 0;
        int startDot = -1, startPart = 0, end = -1, preDotState = 0;
        var matchedSlash = true;
        if (windows && path.Length >= 2 && path[1] == ':' &&
            (path[0] is >= 'A' and <= 'Z' or >= 'a' and <= 'z'))
            start = startPart = 2;
        for (var i = path.Length - 1; i >= start; --i)
        {
            var code = path[i];
            if (code == '/' || (windows && code == '\\'))
            {
                if (!matchedSlash)
                {
                    startPart = i + 1;
                    break;
                }
                continue;
            }
            if (end == -1)
            {
                matchedSlash = false;
                end = i + 1;
            }
            if (code == '.')
            {
                if (startDot == -1) startDot = i;
                else if (preDotState != 1) preDotState = 1;
            }
            else if (startDot != -1)
            {
                preDotState = -1;
            }
        }
        if (startDot == -1 || end == -1 || preDotState == 0 ||
            (preDotState == 1 && startDot == end - 1 && startDot == startPart + 1))
            return "";
        return path[startDot..end];
    }

    /// <summary>
    /// String.prototype.toLowerCase() where it can change an e-mail/header decision: U+0130 becomes "i" + U+0307
    /// and the Kelvin sign becomes "k"; everything else uses the invariant mapping.
    /// </summary>
    private static string JsLower(string text) =>
        text.Replace("\u0130", "i\u0307").Replace('\u212A', 'k').ToLowerInvariant();

    /// <summary>String.prototype.toUpperCase(): the multi-character mappings of SpecialCasing plus the invariant mapping.</summary>
    private static string JsUpper(string text)
    {
        StringBuilder? builder = null;
        for (var i = 0; i < text.Length; i++)
        {
            if (UpperSpecial.TryGetValue(text[i], out var mapped))
            {
                builder ??= new StringBuilder(text, 0, i, text.Length + 8);
                builder.Append(mapped);
            }
            else
            {
                builder?.Append(text[i]);
            }
        }
        return (builder?.ToString() ?? text).ToUpperInvariant();
    }

    /// <summary>.replace(/\p{Diacritic}/gu, "") with the Unicode 16 Diacritic property of the Node runtime.</summary>
    private static string RemoveDiacritics(string text)
    {
        StringBuilder? builder = null;
        for (var i = 0; i < text.Length; i++)
        {
            int codePoint = text[i];
            var length = 1;
            if (char.IsHighSurrogate(text[i]) && i + 1 < text.Length && char.IsLowSurrogate(text[i + 1]))
            {
                codePoint = char.ConvertToUtf32(text[i], text[i + 1]);
                length = 2;
            }
            if (IsDiacritic(codePoint))
                builder ??= new StringBuilder(text, 0, i, text.Length);
            else
                builder?.Append(text, i, length);
            i += length - 1;
        }
        return builder?.ToString() ?? text;
    }

    private static bool IsDiacritic(int codePoint)
    {
        int low = 0, high = DiacriticRanges.Length - 1;
        while (low <= high)
        {
            var middle = (low + high) / 2;
            var (start, end) = DiacriticRanges[middle];
            if (codePoint < start) high = middle - 1;
            else if (codePoint > end) low = middle + 1;
            else return true;
        }
        return false;
    }

    /// <summary>parseInt(text, radix); NaN when no digits can be read.</summary>
    private static double ParseInt(string? text, int radix)
    {
        if (text is null) return double.NaN;
        var s = Js.Trim(text);
        var i = 0;
        var negative = false;
        if (i < s.Length && (s[i] == '+' || s[i] == '-')) negative = s[i++] == '-';
        if (radix == 16 && i + 1 < s.Length && s[i] == '0' && (s[i + 1] is 'x' or 'X')) i += 2;
        double result = 0;
        var any = false;
        for (; i < s.Length; i++)
        {
            var c = s[i];
            var digit = c is >= '0' and <= '9' ? c - '0'
                : c is >= 'a' and <= 'z' ? c - 'a' + 10
                : c is >= 'A' and <= 'Z' ? c - 'A' + 10
                : 99;
            if (digit >= radix) break;
            result = result * radix + digit;
            any = true;
        }
        if (!any) return double.NaN;
        return negative ? -result : result;
    }

    /// <summary>Number(text) where a missing value (undefined) is NaN.</summary>
    private static double Num(string? text) => text is null ? double.NaN : Js.Number(text);

    /// <summary>array[index] for a JS number index: only non-negative integers inside the array exist.</summary>
    private static bool TryIndex<T>(IReadOnlyList<T> list, double index, out T value)
    {
        if (index >= 0 && index < list.Count && Math.Floor(index) == index)
        {
            value = list[(int)index];
            return true;
        }
        value = default!;
        return false;
    }

    /// <summary>JavaScript Date value of a spreadsheet cell (milliseconds since the epoch; NaN = Invalid Date).</summary>
    private sealed record JsDate(double Ms)
    {
        /// <summary>
        /// String(date). PORT-NOTE: V8 prints the server's local time and an ICU zone name
        /// ("GMT+0700 (Indochina Time)"); the offset is reproduced, the zone name comes from TimeZoneInfo and can
        /// differ in wording. Dates outside years 1–9999 print "Invalid Date". Only reachable for a date cell
        /// under an e-mail header, where it becomes the text of an "invalid" candidate.
        /// </summary>
        public override string ToString()
        {
            if (!double.IsFinite(Ms) || Math.Abs(Ms) > 8.64e15) return "Invalid Date";
            DateTime utc;
            try { utc = DateTime.UnixEpoch.AddMilliseconds(Ms); }
            catch (ArgumentOutOfRangeException) { return "Invalid Date"; }
            var zone = TimeZoneInfo.Local;
            var offset = zone.GetUtcOffset(utc);
            DateTime local;
            try { local = utc + offset; }
            catch (ArgumentOutOfRangeException) { return "Invalid Date"; }
            var minutes = (int)Math.Abs(offset.TotalMinutes);
            var name = zone.IsDaylightSavingTime(utc) ? zone.DaylightName : zone.StandardName;
            return local.ToString("ddd MMM dd yyyy HH:mm:ss", CultureInfo.InvariantCulture) + " GMT" +
                   (offset < TimeSpan.Zero ? "-" : "+") +
                   (minutes / 60).ToString("00", CultureInfo.InvariantCulture) +
                   (minutes % 60).ToString("00", CultureInfo.InvariantCulture) + " (" + name + ")";
        }
    }

    /// <summary>new TextDecoder().decode(bytes): UTF-8 with replacement characters, one leading BOM removed.</summary>
    private static string DecodeUtf8(byte[] bytes)
    {
        var text = Encoding.UTF8.GetString(bytes);
        return text.Length > 0 && text[0] == '\uFEFF' ? text[1..] : text;
    }

    private static byte[] ReadEntry(ZipArchiveEntry entry)
    {
        using var stream = entry.Open();
        using var memory = new MemoryStream();
        stream.CopyTo(memory);
        return memory.ToArray();
    }

    // ------------------------------------------------------------------------------------------------------
    // XLSX: port of read-excel-file 9.3.20 (readXlsxFile → Sheet[] with rows of string | number | boolean | Date | null)
    // ------------------------------------------------------------------------------------------------------

    /// <summary>
    /// PORT-NOTE: the archive is read through ZipArchive (central directory) instead of the streaming unzipper;
    /// a damaged ZIP can therefore be accepted or rejected differently, both ends in ROSTER_FILE_PARSE when rejected.
    /// The XML is tokenised by a port of the bundled saxen parser (no namespaces, lenient, CDATA ignored).
    /// </summary>
    private static class Xlsx
    {
        // PORT-NOTE: read-excel-file pads row/column gaps without any limit, so a crafted cell address makes Node
        // allocate until it runs out of memory. The same padding is done here, but the sheet is rejected
        // (ROSTER_FILE_PARSE) after 50 million padded cells/rows instead of exhausting the process.
        private const long PaddingBudget = 50_000_000;

        private sealed class NumberFormat
        {
            public double Id;
            public string? Template;
        }

        private sealed class CellStyle
        {
            public NumberFormat? NumberFormat;
            public double XfId = double.NaN;
        }

        private sealed class Context
        {
            public List<string> SharedStrings = [];
            public List<CellStyle> Styles = [];
            public bool Epoch1904;
            public readonly Dictionary<string, bool> DateFormatDetectionCache = new(StringComparer.Ordinal);
        }

        private static readonly HashSet<double> BuiltInDateFormatIds =
        [
            14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47,
            27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 50, 51, 52, 53, 54, 55, 56, 57, 58,
            71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81,
        ];

        private static readonly HashSet<string> DateFormatTemplateTokens = new(StringComparer.Ordinal)
        {
            "s", "ss", "m", "mm", "h", "hh", "am", "pm", "a", "p", "d", "dd", "ddd", "dddd", "aaa", "aaaa", "aaaaa",
            "mmm", "mmmm", "mmmmm", "y", "yy", "yyyy", "e", "ee", "eeee",
        };

        public static List<(string? Sheet, List<List<object?>>? Data)> Read(byte[] buffer)
        {
            var contents = new Dictionary<string, string>(StringComparer.Ordinal);
            using (var archive = new ZipArchive(new MemoryStream(buffer, writable: false), ZipArchiveMode.Read))
            {
                foreach (var entry in archive.Entries)
                {
                    var path = entry.FullName;
                    if (path.EndsWith(".xml", StringComparison.Ordinal) || path.EndsWith(".xml.rels", StringComparison.Ordinal))
                        contents[path] = DecodeUtf8(ReadEntry(entry));
                }
            }
            string Required(string path) => contents.TryGetValue(path, out var content)
                ? content
                : throw new InvalidDataException("\"" + path + "\" file not found inside the `.xlsx` file");

            var filePaths = ParseFilePaths(Required("xl/_rels/workbook.xml.rels"));
            var info = ParseSpreadsheetInfo(Required("xl/workbook.xml"));
            var context = new Context { Epoch1904 = info.Epoch1904 };
            if (contents.TryGetValue(string.IsNullOrEmpty(filePaths.SharedStrings) ? "xl/sharedStrings.xml" : filePaths.SharedStrings, out var sharedStrings))
                context.SharedStrings = ParseSharedStrings(sharedStrings);
            if (contents.TryGetValue(string.IsNullOrEmpty(filePaths.Styles) ? "xl/styles.xml" : filePaths.Styles, out var styles))
                context.Styles = ParseStyles(styles);

            var relationIds = info.Sheets.Select(sheet => sheet.RelationId).ToList();
            // File path → relation id; a later relation with the same target replaces the earlier one.
            var files = new OrderedDictionary<string, string>(StringComparer.Ordinal);
            foreach (var (relationId, path) in filePaths.Sheets)
                if (relationIds.Contains(relationId)) files[path] = relationId;
            var data = new Dictionary<string, List<List<object?>>>(StringComparer.Ordinal);
            foreach (var (path, relationId) in files)
                data[relationId] = ParseSheet(Required(path), context);
            return relationIds.Select(relationId => (
                    Sheet: (string?)info.Sheets.First(sheet => sheet.RelationId == relationId).Name,
                    relationId is not null && data.TryGetValue(relationId, out var rows) ? rows : null))
                .ToList<(string? Sheet, List<List<object?>>? Data)>();
        }

        private sealed class FilePaths
        {
            public readonly OrderedDictionary<string, string> Sheets = new(StringComparer.Ordinal);
            public string? SharedStrings;
            public string? Styles;
        }

        private static FilePaths ParseFilePaths(string content)
        {
            const string transitional = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
            const string strict = "http://purl.oclc.org/ooxml/officeDocument/relationships/";
            var state = new FilePaths();
            static string FromTarget(string? path)
            {
                if (path is null) throw new InvalidDataException("Relationship without Target");
                if (path.Length > 0 && path[0] == '/') return path[1..];
                return "xl/" + path;
            }
            Sax.Parse(content, (tagName, attributes) =>
            {
                if (tagName != "Relationship") return;
                var type = attributes.GetValueOrDefault("Type");
                var target = attributes.GetValueOrDefault("Target");
                if (type == transitional + "styles" || type == strict + "styles") state.Styles = FromTarget(target);
                else if (type == transitional + "sharedStrings" || type == strict + "sharedStrings") state.SharedStrings = FromTarget(target);
                else if (type == transitional + "worksheet" || type == strict + "worksheet")
                    state.Sheets[attributes.GetValueOrDefault("Id") ?? "undefined"] = FromTarget(target);
            }, null, null);
            return state;
        }

        private static (bool Epoch1904, List<(string Name, string? RelationId)> Sheets) ParseSpreadsheetInfo(string content)
        {
            bool? epoch1904 = null;
            var sheets = new List<(string Name, string? RelationId)>();
            Sax.Parse(content, (tagName, attributes) =>
            {
                if (tagName == "workbookPr")
                {
                    epoch1904 ??= attributes.GetValueOrDefault("date1904") == "1";
                }
                else if (tagName == "sheet")
                {
                    var name = attributes.GetValueOrDefault("name");
                    if (!string.IsNullOrEmpty(name))
                        sheets.Add((UnescapeXlsxString(name), attributes.GetValueOrDefault("id")));
                }
            }, null, null);
            return (epoch1904 ?? false, sheets);
        }

        private static List<string> ParseSharedStrings(string content)
        {
            var strings = new List<string>();
            var inItem = false;
            bool t = false, r = false, rPh = false;
            var text = "";
            Sax.Parse(content,
                (tagName, _) =>
                {
                    if (tagName == "si")
                    {
                        inItem = true;
                        t = r = rPh = false;
                        text = "";
                    }
                    else if (inItem)
                    {
                        if (tagName == "t") t = true;
                        else if (tagName == "r") r = true;
                        else if (tagName == "rPh") rPh = true;
                    }
                },
                tagName =>
                {
                    if (tagName == "si")
                    {
                        if (!inItem) throw new InvalidDataException("</si>");
                        strings.Add(UnescapeXlsxString(text));
                        inItem = false;
                    }
                    else if (inItem)
                    {
                        if (tagName == "t") t = false;
                        else if (tagName == "r") r = false;
                        else if (tagName == "rPh") rPh = false;
                    }
                },
                value =>
                {
                    if (!inItem || rPh || !t) return;
                    if (r) text += value;
                    else text = value;
                });
            return strings;
        }

        private static List<CellStyle> ParseStyles(string content)
        {
            var numberFormats = new Dictionary<string, NumberFormat>(StringComparer.Ordinal);
            var baseStyles = new List<CellStyle>();
            var styles = new List<CellStyle>();
            bool cellStyleXfs = false, cellXfs = false;
            CellStyle ParseCellStyle(Dictionary<string, string> attributes, bool withFormats)
            {
                var style = new CellStyle();
                var numFmt = attributes.GetValueOrDefault("numFmtId");
                if (!string.IsNullOrEmpty(numFmt))
                {
                    var numFmtId = Js.Number(numFmt);
                    style.NumberFormat = withFormats && numberFormats.TryGetValue(Js.NumberToString(numFmtId), out var known)
                        ? known
                        : new NumberFormat { Id = numFmtId };
                }
                return style;
            }
            Sax.Parse(content,
                (tagName, attributes) =>
                {
                    if (tagName == "numFmt")
                    {
                        var numFmtId = Num(attributes.GetValueOrDefault("numFmtId"));
                        var numberFormat = new NumberFormat { Id = numFmtId };
                        if (numFmtId >= 100)
                            numberFormat.Template = UnescapeXlsxString(
                                attributes.GetValueOrDefault("formatCode") ?? throw new InvalidDataException("numFmt without formatCode"));
                        numberFormats[Js.NumberToString(numFmtId)] = numberFormat;
                    }
                    else if (tagName == "cellStyleXfs") cellStyleXfs = true;
                    else if (tagName == "cellXfs") cellXfs = true;
                    else if (tagName == "xf")
                    {
                        if (cellStyleXfs)
                        {
                            baseStyles.Add(ParseCellStyle(attributes, withFormats: false));
                        }
                        else if (cellXfs)
                        {
                            var style = ParseCellStyle(attributes, withFormats: true);
                            var xfId = attributes.GetValueOrDefault("xfId");
                            if (!string.IsNullOrEmpty(xfId)) style.XfId = Js.Number(xfId);
                            styles.Add(style);
                        }
                    }
                },
                tagName =>
                {
                    if (tagName == "cellStyleXfs") cellStyleXfs = false;
                    else if (tagName == "cellXfs") cellXfs = false;
                },
                null);
            return styles.Select(style =>
            {
                // if (style.xfId) → { ...baseStyles[xfId], ...styleProperties }
                if (double.IsNaN(style.XfId) || style.XfId == 0) return style;
                var inherited = TryIndex(baseStyles, style.XfId, out var parent) ? parent.NumberFormat : null;
                return new CellStyle { NumberFormat = style.NumberFormat ?? inherited };
            }).ToList();
        }

        private static List<List<object?>> ParseSheet(string content, Context context)
        {
            var rows = new List<List<object?>>();
            var hasSheetData = false;
            List<object?>? row = null;
            var rowNumber = double.NaN; // NaN stands for undefined
            double cursorRow = 0, cursorColumn = 0, rowCount = 0, columnCount = 0, dataRowCount = 0, dataColumnCount = 0;
            long padded = 0;
            void Spend()
            {
                if (++padded > PaddingBudget) throw new InvalidDataException("Sheet is too sparse");
            }

            // Cell state
            var inCell = false;
            bool v = false, isInline = false, t = false, r = false, rPh = false;
            string? vText = null, inlineString = null;
            Dictionary<string, string> cellAttributes = [];

            Sax.Parse(content,
                (tagName, attributes) =>
                {
                    if (tagName == "dimension")
                    {
                        var reference = attributes.GetValueOrDefault("ref") ?? throw new InvalidDataException("<dimension/>");
                        foreach (var part in reference.Split(':')) ParseCellAddress(part);
                    }
                    else if (tagName == "sheetData")
                    {
                        hasSheetData = true;
                        rows = [];
                        row = null;
                        rowNumber = double.NaN;
                        cursorRow = cursorColumn = rowCount = columnCount = dataRowCount = dataColumnCount = 0;
                        inCell = false;
                    }
                    else if (hasSheetData)
                    {
                        if (tagName == "row")
                        {
                            var number = attributes.GetValueOrDefault("r");
                            if (!string.IsNullOrEmpty(number)) rowNumber = Js.Number(number);
                            row = [];
                        }
                        else if (tagName == "c")
                        {
                            inCell = true;
                            v = isInline = t = r = rPh = false;
                            vText = inlineString = null;
                            cellAttributes = attributes;
                        }
                        else if (inCell)
                        {
                            if (tagName == "v") v = true;
                            else if (tagName == "is")
                            {
                                isInline = true;
                                inlineString = "";
                            }
                            else if (tagName == "t") t = true;
                            else if (tagName == "r") r = true;
                            else if (tagName == "rPh") rPh = true;
                        }
                    }
                },
                tagName =>
                {
                    if (!hasSheetData) return;
                    if (tagName == "row")
                    {
                        if (!double.IsNaN(rowNumber) && rowNumber != 0)
                        {
                            double previousRowNumber = rows.Count;
                            if (rowNumber <= previousRowNumber)
                                throw new InvalidDataException("Out-of-place <row/> number");
                            while (rowNumber > rows.Count + 1)
                            {
                                Spend();
                                rows.Add([]);
                            }
                        }
                        if (row is null) throw new InvalidDataException("</row>");
                        rows.Add(row);
                        if (row.Count > 0) dataRowCount = rowNumber;
                        if (rowNumber > rowCount) rowCount = rowNumber;
                        row = null;
                        rowNumber = double.NaN;
                    }
                    else if (tagName == "c")
                    {
                        if (!inCell) throw new InvalidDataException("</c>");
                        var (cellRow, cellColumn) = ParseCellAddress(cellAttributes.GetValueOrDefault("r"));
                        var (error, value) = ParseCellAndTrimValue(
                            cellAttributes.GetValueOrDefault("t"), cellAttributes.GetValueOrDefault("s"), vText, inlineString, context);
                        if (cellRow < cursorRow || (cellRow == cursorRow && cellColumn <= cursorColumn))
                            throw new InvalidDataException("Out-of-place <c/>");
                        cursorRow = cellRow;
                        cursorColumn = cellColumn;
                        if (double.IsNaN(rowNumber) || rowNumber == 0) rowNumber = cellRow;
                        if (error is not null)
                            throw new InvalidDataException("<c/> at row " + Js.NumberToString(cellRow) + ", col " + Js.NumberToString(cellColumn) + ": " + error);
                        if (value is not null)
                        {
                            if (row is null) throw new InvalidDataException("<c/> outside <row/>");
                            while (cellColumn > row.Count + 1)
                            {
                                Spend();
                                row.Add(null);
                            }
                            row.Add(value);
                            if (cellColumn > dataColumnCount) dataColumnCount = cellColumn;
                        }
                        if (cellColumn > columnCount) columnCount = cellColumn;
                        inCell = false;
                    }
                    else if (inCell)
                    {
                        if (tagName == "v")
                        {
                            v = false;
                            if (string.IsNullOrEmpty(vText)) vText = "";
                            if (cellAttributes.GetValueOrDefault("t") == "str") vText = UnescapeXlsxString(vText);
                        }
                        else if (tagName == "is")
                        {
                            isInline = false;
                            inlineString = UnescapeXlsxString(inlineString ?? throw new InvalidDataException("</is>"));
                        }
                        else if (tagName == "t") t = false;
                        else if (tagName == "r") r = false;
                        else if (tagName == "rPh") rPh = false;
                    }
                },
                text =>
                {
                    if (!hasSheetData || !inCell) return;
                    if (v)
                    {
                        vText = text;
                    }
                    else if (isInline)
                    {
                        if (rPh)
                        {
                            // Ignore anything inside <rPh/> tags
                        }
                        else if (t)
                        {
                            if (r) inlineString += text;
                            else inlineString = text;
                        }
                    }
                });

            if (!hasSheetData) throw new InvalidDataException("<sheetData/> not found");
            // Drop empty rows at the bottom.
            if (dataRowCount < rowCount)
                rows = rows.GetRange(0, (int)Math.Min(rows.Count, Math.Max(0, Math.Truncate(dataRowCount))));
            // Drop empty columns at the right side.
            if (dataColumnCount < columnCount)
                for (var i = 0; i < rows.Count; i++)
                    if (rows[i].Count > dataColumnCount) rows[i] = rows[i].GetRange(0, (int)dataColumnCount);
            // Add null values where there are gaps at the right side of rows.
            foreach (var item in rows)
                while (item.Count < dataColumnCount)
                {
                    Spend();
                    item.Add(null);
                }
            return rows;
        }

        /// <summary>parseCellAddress("AA2091") → [2091, 27]; throws for an address without a row number.</summary>
        private static (double Row, double Column) ParseCellAddress(string? cellAddress)
        {
            if (cellAddress is null) throw new InvalidDataException("<c r>");
            double columnNumber = 0;
            for (var i = 0; i < cellAddress.Length; i++)
            {
                var charCode = cellAddress[i];
                if (charCode is >= '0' and <= '9')
                {
                    var rowNumber = Js.Number(cellAddress[i..]);
                    if (double.IsNaN(rowNumber)) break;
                    return (rowNumber, columnNumber);
                }
                columnNumber *= 26;
                columnNumber += charCode - 64;
            }
            throw new InvalidDataException("<c r=\"" + cellAddress + "\">");
        }

        /// <summary>parseCellAndTrimValue + parseCellValue: an error code, or the final cell value (null = empty).</summary>
        private static (string? Error, object? Value) ParseCellAndTrimValue(string? t, string? s, string? v, string? inlineString, Context context)
        {
            var (error, type, value) = ParseCell(t, s, v, inlineString, context);
            // parseCellWithRepairAbility
            if (error == "VALUE_MISSING" && (string.IsNullOrEmpty(t) ? "n" : t) is "str" or "inlineStr" or "s" or "b")
                return (null, null);
            if (t == "e") return (null, null);
            if (error is not null) return (error, null);
            if (type == "s")
            {
                var text = Js.Trim((string)value!);
                return (null, text.Length == 0 ? null : text);
            }
            if (type == "d") return (null, new JsDate((double)value!));
            return (null, value);
        }

        private static (string? Error, string? Type, object? Value) ParseCell(string? t, string? s, string? v, string? inlineString, Context context)
        {
            switch (string.IsNullOrEmpty(t) ? "n" : t)
            {
                case "str":
                    if (v is null) return ("VALUE_MISSING", null, null);
                    if (v.Length == 0) return (null, null, null);
                    return (null, "s", v);
                case "inlineStr":
                    if (inlineString is null) return ("VALUE_MISSING", null, null);
                    return (null, "s", inlineString);
                case "s":
                {
                    if (string.IsNullOrEmpty(v)) return ("VALUE_MISSING", null, null);
                    var sharedStringIndex = Js.Number(v);
                    if (double.IsNaN(sharedStringIndex) || !TryIndex(context.SharedStrings, sharedStringIndex, out var shared))
                        return ("VALUE_INVALID", null, null);
                    return (null, "s", shared);
                }
                case "b":
                    if (string.IsNullOrEmpty(v)) return ("VALUE_MISSING", null, null);
                    if (v == "1") return (null, "b", true);
                    if (v == "0") return (null, "b", false);
                    return ("VALUE_INVALID", null, null);
                case "e":
                    if (string.IsNullOrEmpty(v)) return ("VALUE_MISSING", null, null);
                    return (null, "e", v);
                case "d":
                {
                    if (string.IsNullOrEmpty(v)) return (null, null, null);
                    // PORT-NOTE: new Date(text) is parsed with Js.ParseDate (ISO 8601); other spellings that V8's
                    // legacy date parser accepts can be rejected here (cell type "d" is rarely written at all).
                    if (Js.ParseDate(v) is not DateTime parsed) return ("VALUE_INVALID", null, null);
                    return (null, "d", Math.Floor((parsed - DateTime.UnixEpoch).TotalMilliseconds));
                }
                case "n":
                {
                    if (string.IsNullOrEmpty(v)) return (null, null, null);
                    if (!string.IsNullOrEmpty(s))
                    {
                        var styleId = Js.Number(s);
                        if (double.IsNaN(styleId) || !TryIndex(context.Styles, styleId, out var style))
                            return ("FORMAT_INVALID", null, null);
                        if (IsDateFormatStyle(style, context))
                        {
                            var timestamp = Js.Number(v);
                            if (double.IsNaN(timestamp)) return ("VALUE_INVALID", null, null);
                            return (null, "d", ParseExcelTimestamp(timestamp, context.Epoch1904));
                        }
                    }
                    var number = Js.Number(v);
                    if (double.IsNaN(number)) return ("VALUE_INVALID", null, null);
                    return (null, "n", number);
                }
                default:
                    return ("TYPE_INVALID", null, null);
            }
        }

        private static double ParseExcelTimestamp(double excelSerialDate, bool epoch1904)
        {
            if (epoch1904) excelSerialDate += (1904 - 1900) * 365 + 1 + 1;
            const double daysBeforeUnixEpoch = 1 + 1 + (1970 - 1900) * 365 + 17;
            return Math.Floor((excelSerialDate - daysBeforeUnixEpoch) * (24 * 60 * 60 * 1000));
        }

        private static bool IsDateFormatStyle(CellStyle style, Context context)
        {
            var format = style.NumberFormat;
            if (format is null) return false;
            if (BuiltInDateFormatIds.Contains(format.Id)) return true;
            if (string.IsNullOrEmpty(format.Template)) return false;
            var key = Js.NumberToString(format.Id);
            if (!context.DateFormatDetectionCache.TryGetValue(key, out var cached))
                context.DateFormatDetectionCache[key] = cached = IsDateFormatTemplate(format.Template);
            return cached;
        }

        private static bool IsDateFormatTemplate(string template)
        {
            template = template.ToLowerInvariant();
            template = Js.Re(";@$").Replace(template, "");
            // /\\./g: "." does not match line terminators.
            template = Js.Re(@"\\[^\n\r\u2028\u2029]").Replace(template, " ");
            return template.Split(';').Any(part =>
            {
                part = Js.Re("\"[^\"]*\"").Replace(part, " ");
                part = Js.Re(@"(\[?[smhd]{1,2}\]?)[\.\,]00?0?").Replace(part, "$1");
                part = Js.Re(@"\[([smhd]{1,2})\]").Replace(part, "$1");
                part = Js.Re(@"\[[^\]]*\]").Replace(part, "");
                var tokens = Js.Re(@"[^a-z0#\?%]+").Split(part).Where(token => token.Length > 0).ToList();
                return tokens.Count != 0 && tokens.All(DateFormatTemplateTokens.Contains);
            });
        }

        /// <summary>Decodes the _xHHHH_ escapes of ST_Xstring.</summary>
        private static string UnescapeXlsxString(string text)
        {
            if (text.IndexOf("_x", StringComparison.Ordinal) < 0) return text;
            return Js.Re("_x([0-9A-Fa-f]{4})_").Replace(text,
                match => ((char)Convert.ToInt32(match.Groups[1].Value, 16)).ToString());
        }
    }

    // ------------------------------------------------------------------------------------------------------
    // saxen 11 (as bundled by read-excel-file): lenient XML tokenizer without namespace processing
    // ------------------------------------------------------------------------------------------------------

    private static class Sax
    {
        private static int Code(string s, int index) => index >= 0 && index < s.Length ? s[index] : -1;

        private static bool IsSpace(int w) => w == 32 || (w < 14 && w > 8);

        private static int IndexOf(string s, string value, int start) =>
            start >= s.Length ? -1 : s.IndexOf(value, Math.Max(0, start), StringComparison.Ordinal);

        private static int IndexOf(string s, char value, int start) =>
            start >= s.Length ? -1 : s.IndexOf(value, Math.Max(0, start));

        /// <summary>String.prototype.substring (clamps and swaps the indexes).</summary>
        private static string Substring(string s, int from, int to)
        {
            from = Math.Clamp(from, 0, s.Length);
            to = Math.Clamp(to, 0, s.Length);
            return from <= to ? s[from..to] : s[to..from];
        }

        /// <summary>decodeEntities: &amp;#123; &amp;#x1f; and the five predefined names (lower or upper case).</summary>
        public static string DecodeEntities(string s)
        {
            if (s.Length <= 3 || !s.Contains('&')) return s;
            return Js.Re(@"&#(\d+);|&#x([0-9a-f]+);|&(\w+);", "i").Replace(s, match =>
            {
                if (match.Groups[3].Success && match.Groups[3].Length > 0)
                    return match.Groups[3].Value switch
                    {
                        "amp" or "AMP" => "&",
                        "apos" or "APOS" => "'",
                        "gt" or "GT" => ">",
                        "lt" or "LT" => "<",
                        "quot" or "QUOT" => "\"",
                        var other => "&" + other + ";",
                    };
                // String.fromCharCode truncates to 16 bits.
                var number = match.Groups[1].Success && match.Groups[1].Length > 0
                    ? Js.Number(match.Groups[1].Value)
                    : ParseInt(match.Groups[2].Value, 16);
                if (!double.IsFinite(number)) number = 0;
                return ((char)(ushort)(number % 65536)).ToString();
            });
        }

        private static string TrimXmlnsPrefix(string text, bool isAttributeName)
        {
            for (var i = 0; i < text.Length; i++)
            {
                if (text[i] != ':') continue;
                if (isAttributeName && i == 5 && text.StartsWith("xmlns", StringComparison.Ordinal)) continue;
                return text[(i + 1)..];
            }
            return text;
        }

        /// <summary>getAttrs(): attribute name/value pairs in document order (malformed attributes are skipped).</summary>
        private static List<(string Name, string Value)> ReadAttributes(string s, int start)
        {
            var attrs = new List<(string Name, string Value)>();
            var seen = new HashSet<string>(StringComparer.Ordinal);
            var l = s.Length;
            var value = "";
            for (var i = start; i < l; i++)
            {
                var skipAttr = false;
                var w = Code(s, i);
                if (IsSpace(w)) continue;
                if (w < 65 || w > 122 || (w > 90 && w < 97))
                {
                    if (w != 95 && w != 58) skipAttr = true;
                }
                int j;
                var restart = false;
                for (j = i + 1; j < l; j++)
                {
                    w = Code(s, j);
                    if ((w > 96 && w < 123) || (w > 64 && w < 91) || (w > 47 && w < 59) || w == 46 || w == 45 || w == 95)
                        continue;
                    if (IsSpace(w))
                    {
                        // missing attribute value
                        i = j;
                        restart = true;
                        break;
                    }
                    if (w == 61) break;
                    skipAttr = true;
                }
                if (restart) continue;
                var name = Substring(s, i, j);
                if (name == "xmlns:xmlns") skipAttr = true;
                w = Code(s, j + 1);
                if (w == 34)
                {
                    j = IndexOf(s, '"', i = j + 2);
                    if (j == -1)
                    {
                        j = IndexOf(s, '\'', i);
                        if (j != -1) skipAttr = true;
                    }
                }
                else if (w == 39)
                {
                    j = IndexOf(s, '\'', i = j + 2);
                    if (j == -1)
                    {
                        j = IndexOf(s, '"', i);
                        if (j != -1) skipAttr = true;
                    }
                }
                else
                {
                    skipAttr = true;
                    for (j = j + 1; j < l; j++)
                    {
                        w = Code(s, j + 1);
                        if (IsSpace(w)) break;
                    }
                }
                if (j == -1)
                {
                    j = l;
                    skipAttr = true;
                }
                if (!skipAttr) value = Substring(s, i, j);
                i = j;
                for (; j + 1 < l; j++)
                {
                    w = Code(s, j + 1);
                    if (IsSpace(w)) break;
                    if (i == j) skipAttr = true;
                }
                i = j + 1;
                if (skipAttr) continue;
                if (!seen.Add(name)) continue;
                attrs.Add((name, value));
            }
            return attrs;
        }

        /// <summary>
        /// parser.write(xml); parser.end() with the read-excel-file wrapper: names lose their prefix, attribute
        /// values and text have entities decoded, each attribute is also stored under its unprefixed name.
        /// Any parse error throws.
        /// </summary>
        public static void Parse(string xml, Action<string, Dictionary<string, string>>? onOpenTag, Action<string>? onCloseTag, Action<string>? onText)
        {
            var nodeStack = new List<string>();
            var rootTagFound = false;
            var j = 0;
            while (j != -1)
            {
                var i = Code(xml, j) == 60 ? j : IndexOf(xml, '<', j);
                if (i == -1)
                {
                    if (nodeStack.Count > 0) throw new InvalidDataException("unexpected end of file");
                    if (!rootTagFound) throw new InvalidDataException("missing start tag");
                    return;
                }
                rootTagFound = true;
                if (j != i && nodeStack.Count > 0) onText?.Invoke(DecodeEntities(xml[j..i]));
                var w = Code(xml, i + 1);
                int q;
                if (w == 33)
                {
                    q = Code(xml, i + 2);
                    if (q == 91 && string.CompareOrdinal(xml, i + 3, "CDATA[", 0, 6) == 0)
                    {
                        j = IndexOf(xml, "]]>", i);
                        if (j == -1) throw new InvalidDataException("unclosed cdata");
                        j += 3;
                        continue;
                    }
                    if (q == 45 && Code(xml, i + 3) == 45)
                    {
                        j = IndexOf(xml, "-->", i);
                        if (j == -1) throw new InvalidDataException("unclosed comment");
                        j += 3;
                        continue;
                    }
                }
                if (w == 63)
                {
                    j = IndexOf(xml, "?>", i);
                    if (j == -1) throw new InvalidDataException("unclosed question");
                    j += 2;
                    continue;
                }
                int x;
                for (x = i + 1; ; x++)
                {
                    var v = Code(xml, x);
                    if (v == -1) throw new InvalidDataException("unclosed tag");
                    if (v == 34)
                    {
                        q = IndexOf(xml, '"', x + 1);
                        x = q != -1 ? q : x;
                    }
                    else if (v == 39)
                    {
                        q = IndexOf(xml, '\'', x + 1);
                        x = q != -1 ? q : x;
                    }
                    else if (v == 62)
                    {
                        j = x;
                        break;
                    }
                }
                if (w == 33)
                {
                    j += 1;
                    continue;
                }
                bool tagStart, tagEnd;
                string elementName, tag;
                var hasAttributes = false;
                if (w == 47)
                {
                    tagStart = false;
                    tagEnd = true;
                    if (nodeStack.Count == 0) throw new InvalidDataException("missing open tag");
                    tag = elementName = nodeStack[^1];
                    nodeStack.RemoveAt(nodeStack.Count - 1);
                    q = i + 2 + tag.Length;
                    if (Substring(xml, i + 2, q) != tag) throw new InvalidDataException("closing tag mismatch");
                    for (; q < j; q++)
                    {
                        w = Code(xml, q);
                        if (IsSpace(w)) continue;
                        throw new InvalidDataException("close tag");
                    }
                }
                else
                {
                    if (Code(xml, j - 1) == 47)
                    {
                        tag = elementName = Substring(xml, i + 1, j - 1);
                        tagStart = true;
                        tagEnd = true;
                    }
                    else
                    {
                        tag = elementName = Substring(xml, i + 1, j);
                        tagStart = true;
                        tagEnd = false;
                    }
                    if (!((w > 96 && w < 123) || (w > 64 && w < 91) || w == 95 || w == 58))
                        throw new InvalidDataException("illegal first char nodeName");
                    for (q = 1; q < tag.Length; q++)
                    {
                        w = tag[q];
                        if ((w > 96 && w < 123) || (w > 64 && w < 91) || (w > 47 && w < 59) || w == 45 || w == 95 || w == 46)
                            continue;
                        if (IsSpace(w))
                        {
                            elementName = tag[..q];
                            hasAttributes = true;
                            break;
                        }
                        throw new InvalidDataException("invalid nodeName");
                    }
                    if (!tagEnd) nodeStack.Add(elementName);
                }
                if (tagStart && onOpenTag is not null)
                {
                    var attributes = new Dictionary<string, string>(StringComparer.Ordinal);
                    if (hasAttributes)
                    {
                        var list = ReadAttributes(tag, q);
                        foreach (var (name, value) in list) attributes[name] = value;
                        // for (name in attributes) attributes[trimXmlnsPrefix(name, true)] = decodeEntities(attributes[name])
                        foreach (var (name, _) in list)
                            attributes[TrimXmlnsPrefix(name, true)] = DecodeEntities(attributes[name]);
                    }
                    onOpenTag(TrimXmlnsPrefix(elementName, false), attributes);
                }
                if (tagEnd) onCloseTag?.Invoke(TrimXmlnsPrefix(elementName, false));
                j += 1;
            }
        }
    }

    // ------------------------------------------------------------------------------------------------------
    // DOCX: port of mammoth 1.13 extractRawText (docx-reader + body-reader + raw-text)
    // ------------------------------------------------------------------------------------------------------

    /// <summary>
    /// PORT-NOTE: mammoth parses the parts with @xmldom/xmldom 0.8 and fails on anything xmldom reports; here the
    /// parts go through System.Xml (DTD ignored, characters unchecked). Well-formed parts give the same tree;
    /// some malformed markup that xmldom lets through silently (a bare "&amp;", an undeclared prefix) is rejected
    /// here and ends as ROSTER_FILE_PARSE. JavaScript quirks tied to Object.prototype member names used as style
    /// or element names are not reproduced.
    /// </summary>
    private static class Docx
    {
        private static readonly Dictionary<string, string> NamespaceMap = new(StringComparer.Ordinal)
        {
            // Transitional format
            ["http://schemas.openxmlformats.org/wordprocessingml/2006/main"] = "w",
            ["http://schemas.openxmlformats.org/officeDocument/2006/relationships"] = "r",
            ["http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"] = "wp",
            ["http://schemas.openxmlformats.org/drawingml/2006/main"] = "a",
            ["http://schemas.openxmlformats.org/drawingml/2006/picture"] = "pic",
            // Strict format
            ["http://purl.oclc.org/ooxml/wordprocessingml/main"] = "w",
            ["http://purl.oclc.org/ooxml/officeDocument/relationships"] = "r",
            ["http://purl.oclc.org/ooxml/drawingml/wordprocessingDrawing"] = "wp",
            ["http://purl.oclc.org/ooxml/drawingml/main"] = "a",
            ["http://purl.oclc.org/ooxml/drawingml/picture"] = "pic",
            // Common
            ["http://schemas.openxmlformats.org/package/2006/content-types"] = "content-types",
            ["http://schemas.openxmlformats.org/package/2006/relationships"] = "relationships",
            ["http://schemas.openxmlformats.org/markup-compatibility/2006"] = "mc",
            ["urn:schemas-microsoft-com:vml"] = "v",
            ["urn:schemas-microsoft-com:office:word"] = "office-word",
            ["http://schemas.microsoft.com/office/word/2010/wordml"] = "wordml",
        };

        private static readonly HashSet<string> IgnoreElements = new(StringComparer.Ordinal)
        {
            "office-word:wrap", "v:shadow", "v:shapetype", "w:annotationRef", "w:bookmarkEnd", "w:sectPr", "w:proofErr",
            "w:lastRenderedPageBreak", "w:commentRangeStart", "w:commentRangeEnd", "w:del", "w:footnoteRef",
            "w:endnoteRef", "w:moveFrom", "w:pPr", "w:rPr", "w:tblPr", "w:tblGrid", "w:trPr", "w:tcPr",
        };

        private static readonly HashSet<string> SupportedImageTypes = new(StringComparer.Ordinal)
        {
            "image/png", "image/gif", "image/jpeg", "image/svg+xml", "image/tiff",
        };

        private static readonly Dictionary<string, string> FallbackContentTypes = new(StringComparer.Ordinal)
        {
            ["png"] = "png", ["gif"] = "gif", ["jpeg"] = "jpeg", ["jpg"] = "jpeg", ["tif"] = "tiff", ["tiff"] = "tiff", ["bmp"] = "bmp",
        };

        /// <summary>Converted XML node: an element (Name set) or a text node.</summary>
        private sealed class Node
        {
            public static readonly Node Empty = new() { Name = "" };
            public string? Name;
            public string Value = "";
            public Dictionary<string, string> Attributes = new(StringComparer.Ordinal);
            public List<Node> Children = [];

            public bool IsElement => Name is not null;
            public string? Attr(string name) => Attributes.GetValueOrDefault(name);
            public Node? First(string name) => Children.FirstOrDefault(child => child.Name == name);
            public Node FirstOrEmpty(string name) => First(name) ?? Empty;
            public IEnumerable<Node> Named(string name) => Children.Where(child => child.Name == name);

            /// <summary>Element.prototype.text()</summary>
            public string Text()
            {
                if (Children.Count == 0) return "";
                if (Children.Count != 1 || Children[0].IsElement) throw new InvalidDataException("Not implemented");
                return Children[0].Value;
            }
        }

        /// <summary>Document model element; only what raw text and table merging need.</summary>
        private sealed class Element(string type, List<Element>? children = null, string value = "")
        {
            public string Type = type;
            public string Value = value;
            public List<Element>? Children = children;
            public bool? VMerge;
            public double ColSpan = 1;
        }

        private sealed class ReadResult
        {
            public List<Element> Value = [];
            public List<Element> Extra = [];
            public static ReadResult Of(Element element) => new() { Value = [element] };
        }

        private sealed class Relationships
        {
            public static readonly Relationships None = new();
            private readonly Dictionary<string, string?> byId = new(StringComparer.Ordinal);
            private readonly Dictionary<string, List<string?>> byType = new(StringComparer.Ordinal);

            public static Relationships Read(Node element)
            {
                var result = new Relationships();
                foreach (var child in element.Children)
                {
                    if (child.Name != "relationships:Relationship") continue;
                    var target = child.Attr("Target");
                    result.byId[child.Attr("Id") ?? "undefined"] = target;
                    var type = child.Attr("Type") ?? "undefined";
                    if (!result.byType.TryGetValue(type, out var targets)) result.byType[type] = targets = [];
                    targets.Add(target);
                }
                return result;
            }

            public string? FindTargetByRelationshipId(string id) => byId.GetValueOrDefault(id);
            public List<string?> FindTargetsByType(string type) => byType.GetValueOrDefault(type) ?? [];
        }

        private sealed class ContentTypes
        {
            private readonly Dictionary<string, string?> overrides = new(StringComparer.Ordinal);
            private readonly Dictionary<string, string?> extensionDefaults = new(StringComparer.Ordinal);

            public static ContentTypes Read(Node element)
            {
                var result = new ContentTypes();
                foreach (var child in element.Children)
                {
                    if (child.Name == "content-types:Default")
                        result.extensionDefaults[child.Attr("Extension") ?? "undefined"] = child.Attr("ContentType");
                    if (child.Name == "content-types:Override")
                    {
                        var name = child.Attr("PartName") ?? throw new InvalidDataException("Override without PartName");
                        if (name.Length > 0 && name[0] == '/') name = name[1..];
                        result.overrides[name] = child.Attr("ContentType");
                    }
                }
                return result;
            }

            public string? FindContentType(string path)
            {
                if (overrides.TryGetValue(path, out var overrideContentType) && !string.IsNullOrEmpty(overrideContentType))
                    return overrideContentType;
                var parts = path.Split('.');
                var extension = parts[^1];
                if (extensionDefaults.TryGetValue(extension, out var known)) return known ?? "undefined";
                return FallbackContentTypes.TryGetValue(extension.ToLowerInvariant(), out var fallback) ? "image/" + fallback : null;
            }
        }

        private sealed class Styles
        {
            public HashSet<string> Paragraph = new(StringComparer.Ordinal);
            public HashSet<string> Character = new(StringComparer.Ordinal);
            // Null when the document has no styles part: defaultStyles is built without these two maps,
            // so looking a table or numbering style up fails in mammoth.
            public HashSet<string>? Table;
            public Dictionary<string, string?>? Numbering;

            public static Styles Read(Node root)
            {
                var styles = new Styles { Table = new(StringComparer.Ordinal), Numbering = new(StringComparer.Ordinal) };
                foreach (var style in root.Named("w:style"))
                {
                    var styleId = style.Attr("w:styleId") ?? "undefined";
                    switch (style.Attr("w:type"))
                    {
                        case "paragraph": styles.Paragraph.Add(styleId); break;
                        case "character": styles.Character.Add(styleId); break;
                        case "table": styles.Table.Add(styleId); break;
                        case "numbering":
                            styles.Numbering.TryAdd(styleId,
                                style.FirstOrEmpty("w:pPr").FirstOrEmpty("w:numPr").FirstOrEmpty("w:numId").Attr("w:val"));
                            break;
                    }
                }
                return styles;
            }
        }

        /// <summary>numbering-xml.js, reduced to what decides whether mammoth throws while resolving a level.</summary>
        private sealed class Numbering
        {
            private readonly Dictionary<string, string> nums = new(StringComparer.Ordinal);
            private readonly Dictionary<string, (Dictionary<string, string?> Levels, string? NumStyleLink)> abstractNums = new(StringComparer.Ordinal);
            private readonly HashSet<string> paragraphStyleIds = new(StringComparer.Ordinal);
            private Styles? styles;

            public static Numbering Read(Node root, Styles styles)
            {
                var numbering = new Numbering { styles = styles };
                foreach (var element in root.Named("w:abstractNum"))
                {
                    var levels = new Dictionary<string, string?>(StringComparer.Ordinal);
                    var hasLevelWithoutIndex = false;
                    string? levelWithoutIndexStyle = null;
                    foreach (var level in element.Named("w:lvl"))
                    {
                        var levelIndex = level.Attr("w:ilvl");
                        var paragraphStyleId = level.FirstOrEmpty("w:pStyle").Attr("w:val");
                        if (levelIndex is null)
                        {
                            hasLevelWithoutIndex = true;
                            levelWithoutIndexStyle = paragraphStyleId;
                        }
                        else
                        {
                            levels[levelIndex] = paragraphStyleId;
                        }
                    }
                    if (hasLevelWithoutIndex && !levels.ContainsKey("0")) levels["0"] = levelWithoutIndexStyle;
                    numbering.abstractNums[element.Attr("w:abstractNumId") ?? "undefined"] =
                        (levels, element.FirstOrEmpty("w:numStyleLink").Attr("w:val"));
                }
                foreach (var element in root.Named("w:num"))
                {
                    var abstractNumId = (element.First("w:abstractNumId") ?? throw new InvalidDataException("w:num")).Attr("w:val");
                    numbering.nums[element.Attr("w:numId") ?? "undefined"] = abstractNumId ?? "undefined";
                }
                foreach (var abstractNum in numbering.abstractNums.Values)
                    foreach (var paragraphStyleId in abstractNum.Levels.Values)
                        if (paragraphStyleId is not null) numbering.paragraphStyleIds.Add(paragraphStyleId);
                return numbering;
            }

            /// <summary>findLevel(numId, level): only the failure of a dangling w:numStyleLink is observable.</summary>
            public void FindLevel(string numId)
            {
                var seen = new HashSet<string>(StringComparer.Ordinal);
                while (true)
                {
                    if (!seen.Add(numId)) return;
                    if (!nums.TryGetValue(numId, out var abstractNumId)) return;
                    if (!abstractNums.TryGetValue(abstractNumId, out var abstractNum)) return;
                    if (abstractNum.NumStyleLink is null) return;
                    var numberingStyles = styles?.Numbering ?? throw new InvalidDataException("numbering styles");
                    if (!numberingStyles.TryGetValue(abstractNum.NumStyleLink, out var styleNumId))
                        throw new InvalidDataException("numbering style");
                    numId = styleNumId ?? "undefined";
                }
            }

            public bool HasLevelForParagraphStyle(string styleId) => paragraphStyleIds.Contains(styleId);
        }

        private sealed class Package(Dictionary<string, ZipArchiveEntry> entries)
        {
            public ContentTypes ContentTypes = new();
            public Styles Styles = new();
            public Numbering Numbering = new();
            public bool HasMessages;

            public bool Exists(string name) => entries.ContainsKey(name);

            /// <summary>readXmlFromZipFile(docxFile, path): null when the part does not exist.</summary>
            public Node? ReadXml(string path)
            {
                if (!entries.TryGetValue(path, out var entry)) return null;
                return Docx.ReadXml(DecodeUtf8(ReadEntry(entry)));
            }

            public Relationships ReadRelationships(string path) =>
                ReadXml(RelationshipsFilename(path)) is { } element ? Relationships.Read(element) : Relationships.None;
        }

        public static (string Value, bool HasMessages) ExtractRawText(byte[] buffer)
        {
            using var archive = new ZipArchive(new MemoryStream(buffer, writable: false), ZipArchiveMode.Read);
            var entries = new Dictionary<string, ZipArchiveEntry>(StringComparer.Ordinal);
            foreach (var entry in archive.Entries)
                if (!entry.FullName.EndsWith('/')) entries[entry.FullName] = entry;
            var package = new Package(entries);

            if (package.ReadXml("[Content_Types].xml") is { } contentTypes) package.ContentTypes = ContentTypes.Read(contentTypes);
            var packageRelationships = package.ReadXml("_rels/.rels") is { } rels ? Relationships.Read(rels) : Relationships.None;
            var mainDocument = FindPartPath(package, packageRelationships,
                "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument", "", "word/document.xml");
            if (!package.Exists(mainDocument))
                throw new InvalidDataException("Could not find main document part. Are you sure this is a valid .docx file?");
            var documentRelationships = package.ReadRelationships(mainDocument);
            string Related(string name) => FindPartPath(package, documentRelationships,
                "http://schemas.openxmlformats.org/officeDocument/2006/relationships/" + name, SplitPath(mainDocument).Dirname,
                "word/" + name + ".xml");
            var commentsPath = Related("comments");
            var endnotesPath = Related("endnotes");
            var footnotesPath = Related("footnotes");
            var numberingPath = Related("numbering");
            var stylesPath = Related("styles");

            if (package.ReadXml(stylesPath) is { } styles) package.Styles = Styles.Read(styles);
            if (package.ReadXml(numberingPath) is { } numbering) package.Numbering = Numbering.Read(numbering, package.Styles);

            void ReadNotes(string path, string elementName, bool notes)
            {
                var relationships = package.ReadRelationships(path);
                if (package.ReadXml(path) is not { } xml) return;
                foreach (var note in xml.Named(elementName))
                {
                    if (notes && note.Attr("w:type") is "continuationSeparator" or "separator") continue;
                    new BodyReader(package, relationships).ReadXmlElements(note.Children);
                }
            }
            ReadNotes(footnotesPath, "w:footnote", notes: true);
            ReadNotes(endnotesPath, "w:endnote", notes: true);
            ReadNotes(commentsPath, "w:comment", notes: false);

            var mainRelationships = package.ReadRelationships(mainDocument);
            var document = package.ReadXml(mainDocument) ?? throw new InvalidDataException("main document");
            var body = document.First("w:body") ??
                       throw new InvalidDataException("Could not find the body element: are you sure this is a docx file?");
            var result = new BodyReader(package, mainRelationships).ReadXmlElements(body.Children);
            var text = new StringBuilder();
            foreach (var element in result.Value) AppendRawText(text, element);
            return (text.ToString(), package.HasMessages);
        }

        /// <summary>convertElementToRawText</summary>
        private static void AppendRawText(StringBuilder text, Element element)
        {
            if (element.Type == "text")
            {
                text.Append(element.Value);
            }
            else if (element.Type == "tab")
            {
                text.Append('\t');
            }
            else
            {
                if (element.Children is not null)
                    foreach (var child in element.Children) AppendRawText(text, child);
                if (element.Type == "paragraph") text.Append("\n\n");
            }
        }

        private static (string Dirname, string Basename) SplitPath(string path)
        {
            var lastIndex = path.LastIndexOf('/');
            return lastIndex == -1 ? ("", path) : (path[..lastIndex], path[(lastIndex + 1)..]);
        }

        private static string JoinPath(params string?[] paths)
        {
            var relevantPaths = new List<string>();
            foreach (var path in paths)
            {
                if (string.IsNullOrEmpty(path)) continue;
                if (path[0] == '/') relevantPaths = [path];
                else relevantPaths.Add(path);
            }
            return string.Join("/", relevantPaths);
        }

        private static string RelationshipsFilename(string filename)
        {
            var (dirname, basename) = SplitPath(filename);
            return JoinPath(dirname, "_rels", basename + ".rels");
        }

        private static string FindPartPath(Package package, Relationships relationships, string relationshipType, string basePath, string fallbackPath)
        {
            foreach (var target in relationships.FindTargetsByType(relationshipType))
            {
                var joined = JoinPath(basePath, target);
                var normalised = joined.StartsWith('/') ? joined[1..] : joined;
                if (package.Exists(normalised)) return normalised;
            }
            return fallbackPath;
        }

        /// <summary>office-xml-reader read(): parse, map namespaces to prefixes, collapse mc:AlternateContent.</summary>
        private static Node ReadXml(string xmlString)
        {
            if (xmlString.Length > 0 && xmlString[0] == '\uFEFF') xmlString = xmlString[1..];
            // xmldom normalizeLineEndings
            xmlString = Js.Re(@"\r[\n\u0085]").Replace(xmlString, "\n");
            xmlString = Js.Re(@"[\r\u0085\u2028]").Replace(xmlString, "\n");
            var settings = new XmlReaderSettings
            {
                DtdProcessing = DtdProcessing.Ignore,
                XmlResolver = null,
                CheckCharacters = false,
                IgnoreWhitespace = false,
            };
            XDocument document;
            using (var reader = XmlReader.Create(new StringReader(xmlString), settings))
                document = XDocument.Load(reader, LoadOptions.PreserveWhitespace);
            var root = ConvertElement(document.Root ?? throw new InvalidDataException("empty document"));
            var collapsed = CollapseAlternateContent(root);
            return collapsed.Count > 0 ? collapsed[0] : throw new InvalidDataException("empty document");
        }

        private static string ConvertName(XName name)
        {
            if (name.NamespaceName.Length == 0) return name.LocalName;
            return (NamespaceMap.TryGetValue(name.NamespaceName, out var prefix) ? prefix + ":" : "{" + name.NamespaceName + "}") +
                   name.LocalName;
        }

        private static Node ConvertElement(XElement element)
        {
            var node = new Node { Name = ConvertName(element.Name) };
            foreach (var child in element.Nodes())
            {
                // xmldom: only ELEMENT_NODE and TEXT_NODE are converted (CDATA, comments and PIs are dropped).
                if (child is XElement childElement) node.Children.Add(ConvertElement(childElement));
                else if (child is XText text and not XCData) node.Children.Add(new Node { Value = text.Value });
            }
            foreach (var attribute in element.Attributes())
                if (!attribute.IsNamespaceDeclaration) node.Attributes[ConvertName(attribute.Name)] = attribute.Value;
            return node;
        }

        private static List<Node> CollapseAlternateContent(Node node)
        {
            if (!node.IsElement) return [node];
            if (node.Name == "mc:AlternateContent") return node.FirstOrEmpty("mc:Fallback").Children;
            node.Children = node.Children.SelectMany(CollapseAlternateContent).ToList();
            return [node];
        }

        /// <summary>body-reader.js BodyReader: one instance per readXmlElements call of the outer reader.</summary>
        private sealed class BodyReader(Package package, Relationships relationships)
        {
            private int complexFieldDepth;
            private List<Node> deletedParagraphContents = [];

            private void Warn() => package.HasMessages = true;

            public ReadResult ReadXmlElements(IEnumerable<Node> elements)
            {
                var combined = new ReadResult();
                foreach (var element in elements.ToList())
                {
                    var result = ReadXmlElement(element);
                    combined.Value.AddRange(result.Value);
                    combined.Extra.AddRange(result.Extra);
                }
                return combined;
            }

            private ReadResult ReadChildElements(Node element) => ReadXmlElements(element.Children);

            private ReadResult ReadXmlElement(Node element)
            {
                if (!element.IsElement) return new ReadResult();
                switch (element.Name)
                {
                    case "w:p":
                    {
                        var paragraphPropertiesElement = element.FirstOrEmpty("w:pPr");
                        var isDeleted = paragraphPropertiesElement.FirstOrEmpty("w:rPr").First("w:del") is not null;
                        if (isDeleted)
                        {
                            deletedParagraphContents.AddRange(element.Children);
                            return new ReadResult();
                        }
                        var childrenXml = element.Children;
                        if (deletedParagraphContents.Count > 0)
                        {
                            childrenXml = [.. deletedParagraphContents, .. childrenXml];
                            deletedParagraphContents = [];
                        }
                        ReadParagraphProperties(paragraphPropertiesElement);
                        var children = ReadXmlElements(childrenXml);
                        // .insertExtra(): elements moved out of w:pict follow their paragraph.
                        return new ReadResult { Value = [new Element("paragraph", children.Value), .. children.Extra] };
                    }
                    case "w:r":
                    {
                        ReadStyle(element.FirstOrEmpty("w:rPr"), "w:rStyle", package.Styles.Character);
                        var children = ReadXmlElements(element.Children);
                        return new ReadResult { Value = [new Element("run", children.Value)], Extra = children.Extra };
                    }
                    case "w:fldChar":
                    {
                        var type = element.Attr("w:fldCharType");
                        if (type == "begin")
                        {
                            complexFieldDepth++;
                        }
                        else if (type == "end")
                        {
                            if (complexFieldDepth == 0) Warn();
                            else complexFieldDepth--;
                        }
                        else if (type == "separate")
                        {
                            if (complexFieldDepth == 0) Warn();
                        }
                        return new ReadResult();
                    }
                    case "w:instrText":
                        element.Text();
                        return new ReadResult();
                    case "w:t":
                        return ReadResult.Of(new Element("text", value: element.Text()));
                    case "w:tab":
                        return ReadResult.Of(new Element("tab"));
                    case "w:noBreakHyphen":
                        return ReadResult.Of(new Element("text", value: "\u2011"));
                    case "w:softHyphen":
                        return ReadResult.Of(new Element("text", value: "\u00AD"));
                    case "w:sym":
                        return ReadSymbol(element);
                    case "w:hyperlink":
                    {
                        var relationshipId = element.Attr("r:id");
                        var anchor = element.Attr("w:anchor");
                        var children = ReadXmlElements(element.Children);
                        if (!string.IsNullOrEmpty(relationshipId))
                        {
                            var href = relationships.FindTargetByRelationshipId(relationshipId);
                            if (!string.IsNullOrEmpty(anchor) && href is null)
                                throw new InvalidDataException("hyperlink target");
                            return new ReadResult { Value = [new Element("hyperlink", children.Value)], Extra = children.Extra };
                        }
                        if (!string.IsNullOrEmpty(anchor))
                            return new ReadResult { Value = [new Element("hyperlink", children.Value)], Extra = children.Extra };
                        return children;
                    }
                    case "w:tbl":
                    {
                        ReadStyle(element.FirstOrEmpty("w:tblPr"), "w:tblStyle", null);
                        var rows = ReadXmlElements(element.Children);
                        CalculateRowSpans(rows.Value);
                        return new ReadResult { Value = [new Element("table", rows.Value)], Extra = rows.Extra };
                    }
                    case "w:tr":
                    {
                        if (element.FirstOrEmpty("w:trPr").First("w:del") is not null) return new ReadResult();
                        var children = ReadXmlElements(element.Children);
                        return new ReadResult { Value = [new Element("tableRow", children.Value)], Extra = children.Extra };
                    }
                    case "w:tc":
                    {
                        var children = ReadXmlElements(element.Children);
                        var properties = element.FirstOrEmpty("w:tcPr");
                        var gridSpan = properties.FirstOrEmpty("w:gridSpan").Attr("w:val");
                        var cell = new Element("tableCell", children.Value)
                        {
                            ColSpan = !string.IsNullOrEmpty(gridSpan) ? ParseInt(gridSpan, 10) : 1,
                        };
                        if (properties.First("w:vMerge") is { } vMerge)
                        {
                            var val = vMerge.Attr("w:val");
                            cell.VMerge = val == "continue" || string.IsNullOrEmpty(val);
                        }
                        return new ReadResult { Value = [cell], Extra = children.Extra };
                    }
                    case "w:footnoteReference":
                    case "w:endnoteReference":
                        return ReadResult.Of(new Element("noteReference"));
                    case "w:commentReference":
                        return ReadResult.Of(new Element("commentReference"));
                    case "w:br":
                    {
                        var breakType = element.Attr("w:type");
                        if (breakType is null or "textWrapping" or "page" or "column") return ReadResult.Of(new Element("break"));
                        Warn();
                        return new ReadResult();
                    }
                    case "w:bookmarkStart":
                        return element.Attr("w:name") == "_GoBack" ? new ReadResult() : ReadResult.Of(new Element("bookmarkStart"));
                    case "mc:AlternateContent":
                        return ReadChildElements(element.FirstOrEmpty("mc:Fallback"));
                    case "w:sdt":
                    {
                        var content = ReadXmlElements(element.FirstOrEmpty("w:sdtContent").Children);
                        if (element.FirstOrEmpty("w:sdtPr").First("wordml:checkbox") is null) return content;
                        var documentCheckbox = new Element("checkbox");
                        var hasCheckbox = false;
                        Element Transform(Element item)
                        {
                            if (item.Children is not null)
                                for (var i = 0; i < item.Children.Count; i++) item.Children[i] = Transform(item.Children[i]);
                            if (item.Type == "text" && item.Value.Length > 0 && !hasCheckbox)
                            {
                                hasCheckbox = true;
                                return documentCheckbox;
                            }
                            return item;
                        }
                        var replacedContent = content.Value.Select(Transform).ToList();
                        return new ReadResult { Value = hasCheckbox ? replacedContent : [documentCheckbox], Extra = content.Extra };
                    }
                    case "w:customXml":
                    case "w:ins":
                    case "w:moveFromRangeEnd":
                    case "w:moveFromRangeStart":
                    case "w:moveTo":
                    case "w:moveToRangeEnd":
                    case "w:moveToRangeStart":
                    case "w:object":
                    case "w:smartTag":
                    case "w:drawing":
                    case "v:roundrect":
                    case "v:shape":
                    case "v:textbox":
                    case "w:txbxContent":
                    case "v:group":
                    case "v:rect":
                        return ReadChildElements(element);
                    case "w:pict":
                    {
                        var children = ReadChildElements(element);
                        return new ReadResult { Extra = [.. children.Extra, .. children.Value] };
                    }
                    case "wp:inline":
                    case "wp:anchor":
                    {
                        var result = new ReadResult();
                        var blips = element.Named("a:graphic")
                            .SelectMany(x => x.Named("a:graphicData"))
                            .SelectMany(x => x.Named("pic:pic"))
                            .SelectMany(x => x.Named("pic:blipFill"))
                            .SelectMany(x => x.Named("a:blip"))
                            .ToList();
                        foreach (var blip in blips)
                        {
                            var embedRelationshipId = blip.Attr("r:embed");
                            var linkRelationshipId = blip.Attr("r:link");
                            string? path;
                            if (!string.IsNullOrEmpty(embedRelationshipId)) path = EmbeddedImagePath(embedRelationshipId);
                            else if (!string.IsNullOrEmpty(linkRelationshipId)) path = relationships.FindTargetByRelationshipId(linkRelationshipId);
                            else
                            {
                                Warn();
                                continue;
                            }
                            result.Value.Add(ReadImage(path));
                        }
                        return result;
                    }
                    case "v:imagedata":
                    {
                        var relationshipId = element.Attr("r:id");
                        if (!string.IsNullOrEmpty(relationshipId)) return ReadResult.Of(ReadImage(EmbeddedImagePath(relationshipId)));
                        Warn();
                        return new ReadResult();
                    }
                    default:
                        if (!IgnoreElements.Contains(element.Name!)) Warn();
                        return new ReadResult();
                }
            }

            /// <summary>readStyle: returns the style id; warns when the id is not defined in the styles part.</summary>
            private string? ReadStyle(Node element, string styleTagName, HashSet<string>? known)
            {
                var styleElement = element.First(styleTagName);
                if (styleElement is null) return null;
                var styleId = styleElement.Attr("w:val");
                if (!string.IsNullOrEmpty(styleId))
                {
                    if (styleTagName == "w:tblStyle") known = package.Styles.Table ?? throw new InvalidDataException("table styles");
                    if (!known!.Contains(styleId)) Warn();
                }
                return styleId;
            }

            private void ReadParagraphProperties(Node element)
            {
                var styleId = ReadStyle(element, "w:pStyle", package.Styles.Paragraph);
                // readNumberingProperties(style.styleId, element.firstOrEmpty("w:numPr"), numbering)
                var numberingProperties = element.FirstOrEmpty("w:numPr");
                var level = numberingProperties.FirstOrEmpty("w:ilvl").Attr("w:val");
                var numId = numberingProperties.FirstOrEmpty("w:numId").Attr("w:val");
                if (level is not null && numId is not null)
                {
                    package.Numbering.FindLevel(numId);
                    return;
                }
                if (styleId is not null && package.Numbering.HasLevelForParagraphStyle(styleId)) return;
                if (numId is not null) package.Numbering.FindLevel(numId);
            }

            private ReadResult ReadSymbol(Node element)
            {
                var font = element.Attr("w:font") ?? throw new InvalidDataException("w:sym without w:font");
                var character = element.Attr("w:char");
                var unicodeCharacter = DingbatToUnicode(font, ParseInt(character, 16));
                if (unicodeCharacter is null && character is not null && Js.Re(@"^F0[^\n\r\u2028\u2029]{2}$").IsMatch(character))
                    unicodeCharacter = DingbatToUnicode(font, ParseInt(character[2..], 16));
                if (unicodeCharacter is null)
                {
                    Warn();
                    return new ReadResult();
                }
                return ReadResult.Of(new Element("text", value: unicodeCharacter));
            }

            private void CalculateRowSpans(List<Element> rows)
            {
                if (rows.Any(row => row.Type != "tableRow"))
                {
                    Warn();
                    return;
                }
                if (rows.Any(row => row.Children!.Any(cell => cell.Type != "tableCell")))
                {
                    Warn();
                    return;
                }
                var columns = new HashSet<string>(StringComparer.Ordinal);
                foreach (var row in rows)
                {
                    double cellIndex = 0;
                    foreach (var cell in row.Children!)
                    {
                        var key = Js.NumberToString(cellIndex);
                        if (cell.VMerge == true && columns.Contains(key))
                        {
                            // columns[cellIndex].rowSpan++
                        }
                        else
                        {
                            columns.Add(key);
                            cell.VMerge = false;
                        }
                        cellIndex += cell.ColSpan;
                    }
                }
                foreach (var row in rows)
                    row.Children = row.Children!.Where(cell => cell.VMerge != true).ToList();
            }

            /// <summary>findEmbeddedImageFile: uriToZipEntryName("word", target).</summary>
            private string EmbeddedImagePath(string relationshipId)
            {
                var uri = relationships.FindTargetByRelationshipId(relationshipId) ?? throw new InvalidDataException("image target");
                return uri.Length > 0 && uri[0] == '/' ? uri[1..] : "word/" + uri;
            }

            private Element ReadImage(string? path)
            {
                var contentType = package.ContentTypes.FindContentType(path ?? throw new InvalidDataException("image path"));
                if (contentType is null || !SupportedImageTypes.Contains(contentType)) Warn();
                return new Element("image");
            }
        }

        /// <summary>dingbat-to-unicode codePoint(typeface, codePoint).string</summary>
        private static string? DingbatToUnicode(string typeface, double codePoint)
        {
            if (!Dingbats.TryGetValue(JsUpper(typeface), out var codePointMap)) return null;
            if (double.IsNaN(codePoint) || Math.Floor(codePoint) != codePoint || Math.Abs(codePoint) > int.MaxValue) return null;
            return codePointMap.TryGetValue((int)codePoint, out var unicodeCodePoint) ? char.ConvertFromUtf32(unicodeCodePoint) : null;
        }
    }

    // ------------------------------------------------------------------------------------------------------
    // Data tables generated from the Node runtime and packages (Unicode 16; dingbat-to-unicode 1.0.2)
    // ------------------------------------------------------------------------------------------------------

    private static readonly (int Start, int End)[] DiacriticRanges = DiacriticData.Split(',')
        .Select(range =>
        {
            var parts = range.Split('-');
            var start = Convert.ToInt32(parts[0], 16);
            return (start, parts.Length > 1 ? Convert.ToInt32(parts[1], 16) : start);
        })
        .ToArray();

    private static readonly Dictionary<char, string> UpperSpecial = UpperData.Split(',')
        .Select(item => item.Split('='))
        .ToDictionary(
            parts => (char)Convert.ToInt32(parts[0], 16),
            parts => string.Concat(parts[1].Split('+').Select(hex => char.ConvertFromUtf32(Convert.ToInt32(hex, 16)))));

    private static readonly Dictionary<string, Dictionary<int, int>> Dingbats = DingbatData.Split(';')
        .Select(font => font.Split(':'))
        .ToDictionary(
            parts => parts[0],
            parts => parts[1].Split(',').Select(pair => pair.Split('=')).ToDictionary(
                pair => Convert.ToInt32(pair[0], 16), pair => Convert.ToInt32(pair[1], 16)),
            StringComparer.Ordinal);

    /// <summary>Code points with the Unicode property Diacritic (hex ranges).</summary>
    private const string DiacriticData = "5e,60,a8,af,b4,b7-b8,2b0-34e,350-357,35d-362,374-375,37a,384-385,483-487,559,591-5a1,5a3-5bd,5bf,5c1-5c2,5c4,64b-652,657-658,6df-6e0,6e5-6e6,6ea-6ec,730-74a,7a6-7b0,7eb-7f5,818-819,898-89f,8c9-8d2,8e3-8fe,93c,94d,951-954,971,9bc,9cd,a3c,a4d,abc,acd,afd-aff,b3c,b4d,b55,bcd,c3c,c4d,cbc,ccd,d3b-d3c,d4d,dca,e3a,e47-e4c,e4e,eba,ec8-ecc,f18-f19,f35,f37,f39,f3e-f3f,f82-f84,f86-f87,fc6,1037,1039-103a,1063-1064,1069-106d,1087-108d,108f,109a-109b,135d-135f,1714-1715,1734,17c9-17d3,17dd,1939-193b,1a60,1a75-1a7c,1a7f,1ab0-1abe,1ac1-1acb,1b34,1b44,1b6b-1b73,1baa-1bab,1be6,1bf2-1bf3,1c36-1c37,1c78-1c7d,1cd0-1ce8,1ced,1cf4,1cf7-1cf9,1d2c-1d6a,1dc4-1dcf,1df5-1dff,1fbd,1fbf-1fc1,1fcd-1fcf,1fdd-1fdf,1fed-1fef,1ffd-1ffe,2cef-2cf1,2e2f,302a-302f,3099-309c,30fc,a66f,a67c-a67d,a67f,a69c-a69d,a6f0-a6f1,a700-a721,a788-a78a,a7f8-a7f9,a806,a82c,a8c4,a8e0-a8f1,a92b-a92e,a953,a9b3,a9c0,a9e5,aa7b-aa7d,aabf-aac2,aaf6,ab5b-ab5f,ab69-ab6b,abec-abed,fb1e,fe20-fe2f,ff3e,ff40,ff70,ff9e-ff9f,ffe3,102e0,10780-10785,10787-107b0,107b2-107ba,10a38-10a3a,10a3f,10ae5-10ae6,10d22-10d27,10d4e,10d69-10d6d,10efd-10eff,10f46-10f50,10f82-10f85,11046,11070,110b9-110ba,11133-11134,11173,111c0,111ca-111cc,11235-11236,112e9-112ea,1133b-1133c,1134d,11366-1136c,11370-11374,113ce-113d0,113d2-113d3,113e1-113e2,11442,11446,114c2-114c3,115bf-115c0,1163f,116b6-116b7,1172b,11839-1183a,1193d-1193e,11943,119e0,11a34,11a47,11a99,11c3f,11d42,11d44-11d45,11d97,11f41-11f42,11f5a,13447-13455,1612f,16af0-16af4,16b30-16b36,16d6b-16d6c,16f8f-16f9f,16ff0-16ff1,1aff0-1aff3,1aff5-1affb,1affd-1affe,1cf00-1cf2d,1cf30-1cf46,1d167-1d169,1d16d-1d172,1d17b-1d182,1d185-1d18b,1d1aa-1d1ad,1e030-1e06d,1e130-1e136,1e2ae,1e2ec-1e2ef,1e5ee-1e5ef,1e8d0-1e8d6,1e944-1e946,1e948-1e94a";

    /// <summary>Characters whose toUpperCase() is more than one code point, plus U+0131 (hex "from=to+to").</summary>
    private const string UpperData = "131=49,df=53+53,149=2bc+4e,1f0=4a+30c,390=399+308+301,3b0=3a5+308+301,587=535+552,1e96=48+331,1e97=54+308,1e98=57+30a,1e99=59+30a,1e9a=41+2be,1f50=3a5+313,1f52=3a5+313+300,1f54=3a5+313+301,1f56=3a5+313+342,1f80=1f08+399,1f81=1f09+399,1f82=1f0a+399,1f83=1f0b+399,1f84=1f0c+399,1f85=1f0d+399,1f86=1f0e+399,1f87=1f0f+399,1f88=1f08+399,1f89=1f09+399,1f8a=1f0a+399,1f8b=1f0b+399,1f8c=1f0c+399,1f8d=1f0d+399,1f8e=1f0e+399,1f8f=1f0f+399,1f90=1f28+399,1f91=1f29+399,1f92=1f2a+399,1f93=1f2b+399,1f94=1f2c+399,1f95=1f2d+399,1f96=1f2e+399,1f97=1f2f+399,1f98=1f28+399,1f99=1f29+399,1f9a=1f2a+399,1f9b=1f2b+399,1f9c=1f2c+399,1f9d=1f2d+399,1f9e=1f2e+399,1f9f=1f2f+399,1fa0=1f68+399,1fa1=1f69+399,1fa2=1f6a+399,1fa3=1f6b+399,1fa4=1f6c+399,1fa5=1f6d+399,1fa6=1f6e+399,1fa7=1f6f+399,1fa8=1f68+399,1fa9=1f69+399,1faa=1f6a+399,1fab=1f6b+399,1fac=1f6c+399,1fad=1f6d+399,1fae=1f6e+399,1faf=1f6f+399,1fb2=1fba+399,1fb3=391+399,1fb4=386+399,1fb6=391+342,1fb7=391+342+399,1fbc=391+399,1fc2=1fca+399,1fc3=397+399,1fc4=389+399,1fc6=397+342,1fc7=397+342+399,1fcc=397+399,1fd2=399+308+300,1fd3=399+308+301,1fd6=399+342,1fd7=399+308+342,1fe2=3a5+308+300,1fe3=3a5+308+301,1fe4=3a1+313,1fe6=3a5+342,1fe7=3a5+308+342,1ff2=1ffa+399,1ff3=3a9+399,1ff4=38f+399,1ff6=3a9+342,1ff7=3a9+342+399,1ffc=3a9+399,fb00=46+46,fb01=46+49,fb02=46+4c,fb03=46+46+49,fb04=46+46+4c,fb05=53+54,fb06=53+54,fb13=544+546,fb14=544+535,fb15=544+53b,fb16=54e+546,fb17=544+53d";

    /// <summary>dingbat-to-unicode tables: FONT:dingbat=unicode,… (hex).</summary>
    private const string DingbatData = "SYMBOL:20=20,21=21,22=2200,23=23,24=2203,25=25,26=26,27=220d,28=28,29=29,2a=2a,2b=2b,2c=2c,2d=2212,2e=2e,2f=2f,30=30,31=31,32=32,33=33,34=34,35=35,36=36,37=37,38=38,39=39,3a=3a,3b=3b,3c=3c,3d=3d,3e=3e,3f=3f,40=2245,41=391,42=392,43=3a7,44=394,45=395,46=3a6,47=393,48=397,49=399,4a=3d1,4b=39a,4c=39b,4d=39c,4e=39d,4f=39f,50=3a0,51=398,52=3a1,53=3a3,54=3a4,55=3a5,56=3c2,57=3a9,58=39e,59=3a8,5a=396,5b=5b,5c=2234,5d=5d,5e=22a5,5f=5f,60=203e,61=3b1,62=3b2,63=3c7,64=3b4,65=3b5,66=3c6,67=3b3,68=3b7,69=3b9,6a=3d5,6b=3ba,6c=3bb,6d=3bc,6e=3bd,6f=3bf,70=3c0,71=3b8,72=3c1,73=3c3,74=3c4,75=3c5,76=3d6,77=3c9,78=3be,79=3c8,7a=3b6,7b=7b,7c=7c,7d=7d,7e=7e,a0=20ac,a1=3d2,a2=2032,a3=2264,a4=2044,a5=221e,a6=192,a7=2663,a8=2666,a9=2665,aa=2660,ab=2194,ac=2190,ad=2191,ae=2192,af=2193,b0=b0,b1=b1,b2=2033,b3=2265,b4=d7,b5=221d,b6=2202,b7=2022,b8=f7,b9=2260,ba=2261,bb=2248,bc=2026,bd=23d0,be=23af,bf=21b5,c0=2135,c1=2111,c2=211c,c3=2118,c4=2297,c5=2295,c6=2205,c7=2229,c8=222a,c9=2283,ca=2287,cb=2284,cc=2282,cd=2286,ce=2208,cf=2209,d0=2220,d1=2207,d2=ae,d3=a9,d4=2122,d5=220f,d6=221a,d7=22c5,d8=ac,d9=2227,da=2228,db=21d4,dc=21d0,dd=21d1,de=21d2,df=21d3,e0=25ca,e1=3008,e2=ae,e3=a9,e4=2122,e5=2211,e6=239b,e7=239c,e8=239d,e9=23a1,ea=23a2,eb=23a3,ec=23a7,ed=23a8,ee=23a9,ef=23aa,f0=f8ff,f1=3009,f2=222b,f3=2320,f4=23ae,f5=2321,f6=239e,f7=239f,f8=23a0,f9=23a4,fa=23a5,fb=23a6,fc=23ab,fd=23ac,fe=23ad;WEBDINGS:20=20,21=1f577,22=1f578,23=1f572,24=1f576,25=1f3c6,26=1f396,27=1f587,28=1f5e8,29=1f5e9,2a=1f5f0,2b=1f5f1,2c=1f336,2d=1f397,2e=1f67e,2f=1f67c,30=1f5d5,31=1f5d6,32=1f5d7,33=23f4,34=23f5,35=23f6,36=23f7,37=23ea,38=23e9,39=23ee,3a=23ed,3b=23f8,3c=23f9,3d=23fa,3e=1f5da,3f=1f5f3,40=1f6e0,41=1f3d7,42=1f3d8,43=1f3d9,44=1f3da,45=1f3dc,46=1f3ed,47=1f3db,48=1f3e0,49=1f3d6,4a=1f3dd,4b=1f6e3,4c=1f50d,4d=1f3d4,4e=1f441,4f=1f442,50=1f3de,51=1f3d5,52=1f6e4,53=1f3df,54=1f6f3,55=1f56c,56=1f56b,57=1f568,58=1f508,59=1f394,5a=1f395,5b=1f5ec,5c=1f67d,5d=1f5ed,5e=1f5ea,5f=1f5eb,60=2b94,61=2714,62=1f6b2,63=2b1c,64=1f6e1,65=1f4e6,66=1f6f1,67=2b1b,68=1f691,69=1f6c8,6a=1f6e9,6b=1f6f0,6c=1f7c8,6d=1f574,6e=2b24,6f=1f6e5,70=1f694,71=1f5d8,72=1f5d9,73=2753,74=1f6f2,75=1f687,76=1f68d,77=26f3,78=29b8,79=2296,7a=1f6ad,7b=1f5ee,7c=23d0,7d=1f5ef,7e=1f5f2,80=1f6b9,81=1f6ba,82=1f6c9,83=1f6ca,84=1f6bc,85=1f47d,86=1f3cb,87=26f7,88=1f3c2,89=1f3cc,8a=1f3ca,8b=1f3c4,8c=1f3cd,8d=1f3ce,8e=1f698,8f=1f5e0,90=1f6e2,91=1f4b0,92=1f3f7,93=1f4b3,94=1f46a,95=1f5e1,96=1f5e2,97=1f5e3,98=272f,99=1f584,9a=1f585,9b=1f583,9c=1f586,9d=1f5b9,9e=1f5ba,9f=1f5bb,a0=1f575,a1=1f570,a2=1f5bd,a3=1f5be,a4=1f4cb,a5=1f5d2,a6=1f5d3,a7=1f56e,a8=1f4da,a9=1f5de,aa=1f5df,ab=1f5c3,ac=1f5c2,ad=1f5bc,ae=1f3ad,af=1f39c,b0=1f398,b1=1f399,b2=1f3a7,b3=1f4bf,b4=1f39e,b5=1f4f7,b6=1f39f,b7=1f3ac,b8=1f4fd,b9=1f4f9,ba=1f4fe,bb=1f4fb,bc=1f39a,bd=1f39b,be=1f4fa,bf=1f4bb,c0=1f5a5,c1=1f5a6,c2=1f5a7,c3=1f579,c4=1f3ae,c5=1f57b,c6=1f57c,c7=1f4df,c8=1f581,c9=1f580,ca=1f5a8,cb=1f5a9,cc=1f5bf,cd=1f5aa,ce=1f5dc,cf=1f512,d0=1f513,d1=1f5dd,d2=1f4e5,d3=1f4e4,d4=1f573,d5=1f323,d6=1f324,d7=1f325,d8=1f326,d9=2601,da=1f328,db=1f327,dc=1f329,dd=1f32a,de=1f32c,df=1f32b,e0=1f31c,e1=1f321,e2=1f6cb,e3=1f6cf,e4=1f37d,e5=1f378,e6=1f6ce,e7=1f6cd,e8=24c5,e9=267f,ea=1f6c6,eb=1f588,ec=1f393,ed=1f5e4,ee=1f5e5,ef=1f5e6,f0=1f5e7,f1=1f6ea,f2=1f43f,f3=1f426,f4=1f41f,f5=1f415,f6=1f408,f7=1f66c,f8=1f66e,f9=1f66d,fa=1f66f,fb=1f5fa,fc=1f30d,fd=1f30f,fe=1f30e,ff=1f54a;WINGDINGS:20=20,21=1f589,22=2702,23=2701,24=1f453,25=1f56d,26=1f56e,27=1f56f,28=1f57f,29=2706,2a=1f582,2b=1f583,2c=1f4ea,2d=1f4eb,2e=1f4ec,2f=1f4ed,30=1f5c0,31=1f5c1,32=1f5ce,33=1f5cf,34=1f5d0,35=1f5c4,36=231b,37=1f5ae,38=1f5b0,39=1f5b2,3a=1f5b3,3b=1f5b4,3c=1f5ab,3d=1f5ac,3e=2707,3f=270d,40=1f58e,41=270c,42=1f58f,43=1f44d,44=1f44e,45=261c,46=261e,47=261d,48=261f,49=1f590,4a=263a,4b=1f610,4c=2639,4d=1f4a3,4e=1f571,4f=1f3f3,50=1f3f1,51=2708,52=263c,53=1f322,54=2744,55=1f546,56=271e,57=1f548,58=2720,59=2721,5a=262a,5b=262f,5c=1f549,5d=2638,5e=2648,5f=2649,60=264a,61=264b,62=264c,63=264d,64=264e,65=264f,66=2650,67=2651,68=2652,69=2653,6a=1f670,6b=1f675,6c=26ab,6d=1f53e,6e=25fc,6f=1f78f,70=1f790,71=2751,72=2752,73=1f79f,74=29eb,75=25c6,76=2756,77=2b29,78=2327,79=2bb9,7a=2318,7b=1f3f5,7c=1f3f6,7d=1f676,7e=1f677,7f=25af,80=1f10b,81=2780,82=2781,83=2782,84=2783,85=2784,86=2785,87=2786,88=2787,89=2788,8a=2789,8b=1f10c,8c=278a,8d=278b,8e=278c,8f=278d,90=278e,91=278f,92=2790,93=2791,94=2792,95=2793,96=1f662,97=1f660,98=1f661,99=1f663,9a=1f65e,9b=1f65c,9c=1f65d,9d=1f65f,9e=2219,9f=2022,a0=2b1d,a1=2b58,a2=1f786,a3=1f788,a4=1f78a,a5=1f78b,a6=1f53f,a7=25aa,a8=1f78e,a9=1f7c1,aa=1f7c5,ab=2605,ac=1f7cb,ad=1f7cf,ae=1f7d3,af=1f7d1,b0=2bd0,b1=2316,b2=2bce,b3=2bcf,b4=2bd1,b5=272a,b6=2730,b7=1f550,b8=1f551,b9=1f552,ba=1f553,bb=1f554,bc=1f555,bd=1f556,be=1f557,bf=1f558,c0=1f559,c1=1f55a,c2=1f55b,c3=2bb0,c4=2bb1,c5=2bb2,c6=2bb3,c7=2bb4,c8=2bb5,c9=2bb6,ca=2bb7,cb=1f66a,cc=1f66b,cd=1f655,ce=1f654,cf=1f657,d0=1f656,d1=1f650,d2=1f651,d3=1f652,d4=1f653,d5=232b,d6=2326,d7=2b98,d8=2b9a,d9=2b99,da=2b9b,db=2b88,dc=2b8a,dd=2b89,de=2b8b,df=1f868,e0=1f86a,e1=1f869,e2=1f86b,e3=1f86c,e4=1f86d,e5=1f86f,e6=1f86e,e7=1f878,e8=1f87a,e9=1f879,ea=1f87b,eb=1f87c,ec=1f87d,ed=1f87f,ee=1f87e,ef=21e6,f0=21e8,f1=21e7,f2=21e9,f3=2b04,f4=21f3,f5=2b01,f6=2b00,f7=2b03,f8=2b02,f9=1f8ac,fa=1f8ad,fb=1f5f6,fc=2713,fd=1f5f7,fe=1f5f9;WINGDINGS 2:20=20,21=1f58a,22=1f58b,23=1f58c,24=1f58d,25=2704,26=2700,27=1f57e,28=1f57d,29=1f5c5,2a=1f5c6,2b=1f5c7,2c=1f5c8,2d=1f5c9,2e=1f5ca,2f=1f5cb,30=1f5cc,31=1f5cd,32=1f4cb,33=1f5d1,34=1f5d4,35=1f5b5,36=1f5b6,37=1f5b7,38=1f5b8,39=1f5ad,3a=1f5af,3b=1f5b1,3c=1f592,3d=1f593,3e=1f598,3f=1f599,40=1f59a,41=1f59b,42=1f448,43=1f449,44=1f59c,45=1f59d,46=1f59e,47=1f59f,48=1f5a0,49=1f5a1,4a=1f446,4b=1f447,4c=1f5a2,4d=1f5a3,4e=1f591,4f=1f5f4,50=1f5f8,51=1f5f5,52=2611,53=2bbd,54=2612,55=2bbe,56=2bbf,57=1f6c7,58=29b8,59=1f671,5a=1f674,5b=1f672,5c=1f673,5d=203d,5e=1f679,5f=1f67a,60=1f67b,61=1f666,62=1f664,63=1f665,64=1f667,65=1f65a,66=1f658,67=1f659,68=1f65b,69=24ea,6a=2460,6b=2461,6c=2462,6d=2463,6e=2464,6f=2465,70=2466,71=2467,72=2468,73=2469,74=24ff,75=2776,76=2777,77=2778,78=2779,79=277a,7a=277b,7b=277c,7c=277d,7d=277e,7e=277f,80=2609,81=1f315,82=263d,83=263e,84=2e3f,85=271d,86=1f547,87=1f55c,88=1f55d,89=1f55e,8a=1f55f,8b=1f560,8c=1f561,8d=1f562,8e=1f563,8f=1f564,90=1f565,91=1f566,92=1f567,93=1f668,94=1f669,95=22c5,96=1f784,97=2981,98=25cf,99=25cb,9a=1f785,9b=1f787,9c=1f789,9d=2299,9e=29bf,9f=1f78c,a0=1f78d,a1=25fe,a2=25a0,a3=25a1,a4=1f791,a5=1f792,a6=1f793,a7=1f794,a8=25a3,a9=1f795,aa=1f796,ab=1f797,ac=1f798,ad=2b29,ae=2b25,af=25c7,b0=1f79a,b1=25c8,b2=1f79b,b3=1f79c,b4=1f79d,b5=1f79e,b6=2b2a,b7=2b27,b8=25ca,b9=1f7a0,ba=25d6,bb=25d7,bc=2bca,bd=2bcb,be=2bc0,bf=2bc1,c0=2b1f,c1=2bc2,c2=2b23,c3=2b22,c4=2bc3,c5=2bc4,c6=1f7a1,c7=1f7a2,c8=1f7a3,c9=1f7a4,ca=1f7a5,cb=1f7a6,cc=1f7a7,cd=1f7a8,ce=1f7a9,cf=1f7aa,d0=1f7ab,d1=1f7ac,d2=1f7ad,d3=1f7ae,d4=1f7af,d5=1f7b0,d6=1f7b1,d7=1f7b2,d8=1f7b3,d9=1f7b4,da=1f7b5,db=1f7b6,dc=1f7b7,dd=1f7b8,de=1f7b9,df=1f7ba,e0=1f7bb,e1=1f7bc,e2=1f7bd,e3=1f7be,e4=1f7bf,e5=1f7c0,e6=1f7c2,e7=1f7c4,e8=1f7c6,e9=1f7c9,ea=1f7ca,eb=2736,ec=1f7cc,ed=1f7ce,ee=1f7d0,ef=1f7d2,f0=2739,f1=1f7c3,f2=1f7c7,f3=272f,f4=1f7cd,f5=1f7d4,f6=2bcc,f7=2bcd,f8=203b,f9=2042;WINGDINGS 3:20=20,21=2b60,22=2b62,23=2b61,24=2b63,25=2b66,26=2b67,27=2b69,28=2b68,29=2b70,2a=2b72,2b=2b71,2c=2b73,2d=2b76,2e=2b78,2f=2b7b,30=2b7d,31=2b64,32=2b65,33=2b6a,34=2b6c,35=2b6b,36=2b6d,37=2b4d,38=2ba0,39=2ba1,3a=2ba2,3b=2ba3,3c=2ba4,3d=2ba5,3e=2ba6,3f=2ba7,40=2b90,41=2b91,42=2b92,43=2b93,44=2b80,45=2b83,46=2b7e,47=2b7f,48=2b84,49=2b86,4a=2b85,4b=2b87,4c=2b8f,4d=2b8d,4e=2b8e,4f=2b8c,50=2b6e,51=2b6f,52=238b,53=2324,54=2303,55=2325,56=2423,57=237d,58=21ea,59=2bb8,5a=1f8a0,5b=1f8a1,5c=1f8a2,5d=1f8a3,5e=1f8a4,5f=1f8a5,60=1f8a6,61=1f8a7,62=1f8a8,63=1f8a9,64=1f8aa,65=1f8ab,66=1f850,67=1f852,68=1f851,69=1f853,6a=1f854,6b=1f855,6c=1f857,6d=1f856,6e=1f858,6f=1f859,70=25b2,71=25bc,72=25b3,73=25bd,74=25c0,75=25b6,76=25c1,77=25b7,78=25e3,79=25e2,7a=25e4,7b=25e5,7c=1f780,7d=1f782,7e=1f781,80=1f783,81=2bc5,82=2bc6,83=2bc7,84=2bc8,85=2b9c,86=2b9e,87=2b9d,88=2b9f,89=1f810,8a=1f812,8b=1f811,8c=1f813,8d=1f814,8e=1f816,8f=1f815,90=1f817,91=1f818,92=1f81a,93=1f819,94=1f81b,95=1f81c,96=1f81e,97=1f81d,98=1f81f,99=1f800,9a=1f802,9b=1f801,9c=1f803,9d=1f804,9e=1f806,9f=1f805,a0=1f807,a1=1f808,a2=1f80a,a3=1f809,a4=1f80b,a5=1f820,a6=1f822,a7=1f824,a8=1f826,a9=1f828,aa=1f82a,ab=1f82c,ac=1f89c,ad=1f89d,ae=1f89e,af=1f89f,b0=1f82e,b1=1f830,b2=1f832,b3=1f834,b4=1f836,b5=1f838,b6=1f83a,b7=1f839,b8=1f83b,b9=1f898,ba=1f89a,bb=1f899,bc=1f89b,bd=1f83c,be=1f83e,bf=1f83d,c0=1f83f,c1=1f840,c2=1f842,c3=1f841,c4=1f843,c5=1f844,c6=1f846,c7=1f845,c8=1f847,c9=2ba8,ca=2ba9,cb=2baa,cc=2bab,cd=2bac,ce=2bad,cf=2bae,d0=2baf,d1=1f860,d2=1f862,d3=1f861,d4=1f863,d5=1f864,d6=1f865,d7=1f867,d8=1f866,d9=1f870,da=1f872,db=1f871,dc=1f873,dd=1f874,de=1f875,df=1f877,e0=1f876,e1=1f880,e2=1f882,e3=1f881,e4=1f883,e5=1f884,e6=1f885,e7=1f887,e8=1f886,e9=1f890,ea=1f892,eb=1f891,ec=1f893,ed=1f894,ee=1f896,ef=1f895,f0=1f897";
}
