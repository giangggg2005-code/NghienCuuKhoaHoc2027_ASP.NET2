using System.Globalization;
using System.Text;
using Microsoft.AspNetCore.StaticFiles;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;
using ProjectDesign.Api.Middleware;

namespace ProjectDesign.Api.Files;

/// <summary>Port of backend/src/files/routes.js.</summary>
public static class FileRoutes
{
    private static readonly Schema Listing = ListQuery.ListingInput(
        ("status", Z.Enum("Clean", "Quarantined", "Rejected").Optional()),
        ("kind", Z.Enum("image", "document", "video", "other").Optional()),
        ("sort", Z.Enum("newest", "oldest", "name").Default("newest")));

    // PORT-NOTE: fileRoutes(db, config) is named Map because a C# member cannot carry the name of its class.
    public static void Map(RouteGroupBuilder router, Database db, AppConfig config)
    {
        router.MapGet("/my-attachments", async Task<IResult> (HttpContext ctx) =>
        {
            var q = Listing.ParseObj(ctx.Query());
            var p = Repository.Paging(q);
            const string where =
                " FROM dbo.attachments WHERE owner_id=@userId AND original_name LIKE @search AND (@status IS NULL OR status=@status) AND (@from IS NULL OR created_at>=@from) AND (@to IS NULL OR created_at<@to) AND (@kind IS NULL OR (@kind='image' AND mime LIKE 'image/%') OR (@kind='video' AND mime LIKE 'video/%') OR (@kind='document' AND (mime='application/pdf' OR mime LIKE 'text/%' OR mime LIKE 'application/vnd.%')) OR (@kind='other' AND mime NOT LIKE 'image/%' AND mime NOT LIKE 'video/%' AND mime<>'application/pdf' AND mime NOT LIKE 'text/%' AND mime NOT LIKE 'application/vnd.%'))";
            var parameters = p.ToObj().With(
                ("userId", ctx.CurrentUser().Id),
                ("search", Repository.Like(q.Get("search"))),
                ("status", q.Get("status")),
                ("kind", q.Get("kind")),
                ("from", q.Get("from")),
                ("to", q.Get("to")));
            var order = q.Str("sort") switch
            {
                "newest" => "created_at DESC,id DESC",
                "oldest" => "created_at,id",
                _ => "original_name,id",
            };
            var result = await db.Transaction(async tx =>
            {
                var data = new Obj
                {
                    ["items"] = await db.Rows(
                        "SELECT id,original_name AS name,mime,byte_size AS size,status,target_type AS targetType,created_at AS createdAt" +
                        where +
                        " ORDER BY " +
                        order +
                        " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                        parameters, tx),
                };
                return data.Merge(await db.One("SELECT COUNT(*) AS total" + where, parameters, tx));
            });
            ctx.CacheControl("private, no-store");
            return Http.Json(result.With(("page", p.PageNumber), ("pageSize", p.PageSize)));
        });

        router.MapPost("/attachments", async Task<IResult> (HttpContext ctx) =>
        {
            var file = await Multipart.Single(ctx, "file", fileSize: 50_000_000, files: 1, fields: 0);
            return Http.Json(await FileService.UploadFile(db, config, ctx.CurrentUser(), file), 201);
        });

        router.MapGet("/attachments/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var row = await FileService.AttachmentAccess(db, ctx.CurrentUser(), Z.ParseUuid(ctx.Param("id")));
            return Http.Json(row.Without("storageName", "ownerId", "targetId"));
        });

        router.MapGet("/attachments/{id}/download", async Task<IResult> (HttpContext ctx) =>
        {
            var row = await FileService.AttachmentAccess(db, ctx.CurrentUser(), Z.ParseUuid(ctx.Param("id")));
            Errors.Ensure(row.Str("status") == "Clean", 409, "FILE_QUARANTINED", "Tệp chưa được phép tải.");
            var headers = ctx.Response.Headers;
            headers["X-Content-Type-Options"] = "nosniff";
            headers["Cache-Control"] = "private, no-store";
            headers["Content-Security-Policy"] = "sandbox; default-src 'none'";
            var mime = row.Str("mime")!;
            var path = FileService.Join(FileService.StorageDirectory(config), row.Str("storageName")!);
            if (ctx.Query().Get("inline") is "1" && mime.StartsWith("image/", StringComparison.Ordinal))
            {
                // res.type(row.mime): an image type never gets a charset from mime-types, so it is sent as stored.
                headers["Content-Type"] = mime;
                return (IResult)new SendFile(path, disposition: null);
            }
            // res.download(path, row.name)
            var name = row.Str("name");
            return (IResult)new SendFile(path, ContentDisposition(NodePath.Basename(Js.Truthy(name) ? name! : path)));
        });
    }

    // ---- content-disposition 2.0 create(filename) ----

    private static bool IsToken(string value) =>
        value.Length > 0 && value.All(c => char.IsAsciiLetterOrDigit(c) || "!#$%&'*+.^_`|~-".Contains(c));

    /// <summary>
    /// contentDisposition.create(filename): a token stays bare, other ASCII text is quoted, and a name with
    /// non-ASCII characters (or %XX sequences) gets an ASCII fallback plus <c>filename*=UTF-8''…</c>.
    /// </summary>
    internal static string ContentDisposition(string filename)
    {
        var parameters = new List<(string Name, string Value)>();
        if (filename.All(c => c >= 0x20 && c <= 0x7e) && !Js.Re("%[0-9A-Fa-f]{2}").IsMatch(filename))
            parameters.Add(("filename", filename));
        else
        {
            // getAscii(): every UTF-16 unit outside 0x20–0x7E becomes "?".
            parameters.Add(("filename", string.Concat(filename.Select(c => c >= 0x20 && c <= 0x7e ? c : '?'))));
            parameters.Add(("filename*", EncodeExtended(filename)));
        }
        var result = new StringBuilder("attachment");
        foreach (var (name, value) in parameters)
            result.Append("; ").Append(name).Append('=').Append(
                IsToken(value) ? value : "\"" + value.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\"");
        return result.ToString();
    }

    /// <summary>encodeExtended(): RFC 8187 value; only A–Z a–z 0–9 - _ . ! ~ stay unescaped.</summary>
    private static string EncodeExtended(string text)
    {
        // encodeURIComponent throws URIError on a lone surrogate; the strict encoder throws here as well (→ 500).
        var bytes = new UTF8Encoding(false, throwOnInvalidBytes: true).GetBytes(text);
        var encoded = new StringBuilder("UTF-8''", bytes.Length * 3 + 7);
        foreach (var b in bytes)
        {
            var c = (char)b;
            if (char.IsAsciiLetterOrDigit(c) || c is '-' or '_' or '.' or '!' or '~') encoded.Append(c);
            else encoded.Append('%').Append(b.ToString("X2", CultureInfo.InvariantCulture));
        }
        return encoded.ToString();
    }

    // ---- mime-types contentType(extname(path)) ----

    /// <summary>The mime-db 1.54 answers for the extensions this system stores and other common ones.</summary>
    private static readonly Dictionary<string, string> ContentTypes = new(StringComparer.Ordinal)
    {
        ["png"] = "image/png",
        ["jpg"] = "image/jpeg",
        ["jpeg"] = "image/jpeg",
        ["pdf"] = "application/pdf",
        ["gif"] = "image/gif",
        ["webp"] = "image/webp",
        ["svg"] = "image/svg+xml",
        ["bmp"] = "image/bmp",
        ["txt"] = "text/plain; charset=utf-8",
        ["csv"] = "text/csv; charset=utf-8",
        ["html"] = "text/html; charset=utf-8",
        ["json"] = "application/json; charset=utf-8",
        ["xml"] = "application/xml",
        ["md"] = "text/markdown; charset=utf-8",
        ["doc"] = "application/msword",
        ["docx"] = "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ["xls"] = "application/vnd.ms-excel",
        ["xlsx"] = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ["ppt"] = "application/vnd.ms-powerpoint",
        ["pptx"] = "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        ["zip"] = "application/zip",
        ["mp4"] = "video/mp4",
        ["webm"] = "video/webm",
        ["mp3"] = "audio/mpeg",
        ["wav"] = "audio/wav",
        ["m4a"] = "audio/mp4",
        ["ogg"] = "audio/ogg",
        ["mov"] = "video/quicktime",
    };

    private static readonly FileExtensionContentTypeProvider OtherTypes = new();

    private static string ContentTypeOf(string path)
    {
        var extension = NodePath.Extname(path);
        if (extension.Length < 2) return "application/octet-stream";
        if (ContentTypes.TryGetValue(extension[1..].ToLowerInvariant(), out var known)) return known;
        // PORT-NOTE: stored names always end in .png/.jpg/.pdf (uploadFile). For any other extension the
        // framework table stands in for mime-db, so the exact type string may differ from the Node backend.
        if (!OtherTypes.TryGetContentType("x" + extension, out var type)) return "application/octet-stream";
        return type.StartsWith("text/", StringComparison.OrdinalIgnoreCase) && !type.Contains("charset", StringComparison.Ordinal)
            ? type + "; charset=utf-8"
            : type;
    }

    // ---- res.sendFile / res.download (Express 5.3 + send 1.2) ----

    /// <summary>
    /// Sends one file like <c>send</c>: Accept-Ranges, Last-Modified, weak ETag, conditional GET (304),
    /// a single byte range (206) and HEAD. Every failure that send reports through next(err) – missing
    /// file, dot-directory in the path, 412, 416 – ends as 500 "Internal Server Error", because the Node
    /// error handler does not read the status of those errors.
    /// </summary>
    internal sealed class SendFile(string path, string? disposition) : IResult
    {
        public async Task ExecuteAsync(HttpContext ctx)
        {
            var request = ctx.Request;
            var response = ctx.Response;
            var headers = response.Headers;

            if (path.Contains('\0')) throw new InvalidOperationException("Bad Request");
            // dotfiles: "ignore" – any path part that starts with a dot is refused (send answers 404 → 500 here).
            foreach (var part in path.Split(Path.DirectorySeparatorChar))
                if (part.Length > 1 && part[0] == '.') throw new FileNotFoundException("Not Found", path);
            if (Directory.Exists(path))
            {
                // send emits "directory" → Express calls next() without an error → the request ends as 404.
                await ProblemDetails.Send(ctx, 404, "Not Found");
                return;
            }
            // PORT-NOTE: a missing file is 500 "Internal Server Error" (no code) in the Node backend: send
            // passes an ENOENT error with status 404 to next(err) and problem-details.js only maps safe, zod,
            // body-parser, LIMIT_*, 415 and duplicate-key errors. Only the logged code differs (ENOENT there).
            var info = new FileInfo(path);
            if (!info.Exists) throw new FileNotFoundException("ENOENT: no such file or directory, stat '" + path + "'", path);
            var size = info.Length;
            var modifiedMs = (info.LastWriteTimeUtc.Ticks - DateTime.UnixEpoch.Ticks) / TimeSpan.TicksPerMillisecond;

            // setHeader(): the "headers" event of res.download, then the fields that are not set yet.
            if (disposition is not null) headers["Content-Disposition"] = disposition;
            if (!Has(headers.AcceptRanges)) headers.AcceptRanges = "bytes";
            if (!Has(headers.LastModified))
                headers.LastModified = DateTime.UnixEpoch.AddMilliseconds(modifiedMs)
                    .ToString("ddd, dd MMM yyyy HH:mm:ss 'GMT'", CultureInfo.InvariantCulture);
            if (!Has(headers.ETag))
                headers.ETag = "W/\"" + size.ToString("x", CultureInfo.InvariantCulture) + "-" +
                               modifiedMs.ToString("x", CultureInfo.InvariantCulture) + "\"";
            // type()
            if (!Has(headers.ContentType)) headers.ContentType = ContentTypeOf(path);

            var etag = headers.ETag.ToString();
            var lastModified = headers.LastModified.ToString();

            // conditional GET support
            var ifMatch = Header(request, "If-Match");
            var ifUnmodifiedSince = Header(request, "If-Unmodified-Since", first: true);
            var ifNoneMatch = Header(request, "If-None-Match");
            var ifModifiedSince = Header(request, "If-Modified-Since", first: true);
            if (ifMatch is not null || ifUnmodifiedSince is not null || ifNoneMatch is not null || ifModifiedSince is not null)
            {
                if (IsPreconditionFailure(ifMatch, ifUnmodifiedSince, etag, lastModified))
                    throw new InvalidOperationException("Precondition Failed");
                if (IsFresh(Header(request, "Cache-Control"), ifNoneMatch, ifModifiedSince, etag, lastModified))
                {
                    headers.Remove("Content-Encoding");
                    headers.Remove("Content-Language");
                    headers.Remove("Content-Length");
                    headers.Remove("Content-Range");
                    headers.Remove("Content-Type");
                    response.StatusCode = 304;
                    return;
                }
            }

            long offset = 0;
            var length = Math.Max(0, size);

            // Range support
            var range = Header(request, "Range");
            if (range is not null && Js.Re("^ *bytes=").IsMatch(range))
            {
                var ranges = ParseRange(length, range, out var code);
                // If-Range support
                if (!IsRangeFresh(Header(request, "If-Range"), etag, lastModified)) code = -2;
                if (code == -1)
                {
                    headers.ContentRange = "bytes */" + length.ToString(CultureInfo.InvariantCulture);
                    throw new InvalidOperationException("Range Not Satisfiable");
                }
                // Syntactically invalid or multiple ranges are answered with the whole file.
                if (code != -2 && ranges.Count == 1)
                {
                    response.StatusCode = 206;
                    headers.ContentRange = "bytes " + ranges[0].Start.ToString(CultureInfo.InvariantCulture) + "-" +
                                           ranges[0].End.ToString(CultureInfo.InvariantCulture) + "/" +
                                           length.ToString(CultureInfo.InvariantCulture);
                    offset += ranges[0].Start;
                    length = ranges[0].End - ranges[0].Start + 1;
                }
            }

            response.ContentLength = length;
            if (HttpMethods.IsHead(request.Method) || length == 0) return;

            try
            {
                await using var stream = new FileStream(
                    path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete,
                    64 * 1024, FileOptions.Asynchronous | FileOptions.SequentialScan);
                stream.Seek(offset, SeekOrigin.Begin);
                var buffer = new byte[64 * 1024];
                var remaining = length;
                while (remaining > 0)
                {
                    var read = await stream.ReadAsync(
                        buffer.AsMemory(0, (int)Math.Min(buffer.Length, remaining)), ctx.RequestAborted);
                    if (read == 0) break;
                    await response.Body.WriteAsync(buffer.AsMemory(0, read), ctx.RequestAborted);
                    remaining -= read;
                }
            }
            catch (OperationCanceledException) when (ctx.RequestAborted.IsCancellationRequested)
            {
                // The client went away (Express ignores ECONNABORTED).
            }
        }

        private static bool Has(Microsoft.Extensions.Primitives.StringValues value) =>
            !string.IsNullOrEmpty(value.ToString());

        /// <summary>req.headers[name] of Node: repeated fields are joined with ", " (or the first one is kept).</summary>
        private static string? Header(HttpRequest request, string name, bool first = false)
        {
            if (!request.Headers.TryGetValue(name, out var values) || values.Count == 0) return null;
            var value = first ? values[0] : string.Join(", ", values.ToArray());
            return string.IsNullOrEmpty(value) ? null : value;
        }

        /// <summary>
        /// Date.parse of an HTTP date in milliseconds, NaN when it cannot be read.
        /// PORT-NOTE: V8 accepts more legacy date spellings than DateTimeOffset.TryParse; HTTP dates agree.
        /// </summary>
        private static double ParseHttpDate(string? date) =>
            !string.IsNullOrEmpty(date) && DateTimeOffset.TryParse(
                date, CultureInfo.InvariantCulture,
                DateTimeStyles.AssumeUniversal | DateTimeStyles.AllowWhiteSpaces, out var parsed)
                ? parsed.ToUnixTimeMilliseconds()
                : double.NaN;

        private static List<string> ParseTokenList(string text)
        {
            var list = new List<string>();
            int start = 0, end = 0;
            for (var i = 0; i < text.Length; i++)
            {
                switch (text[i])
                {
                    case ' ':
                        if (start == end) start = end = i + 1;
                        break;
                    case ',':
                        if (start != end) list.Add(text[start..end]);
                        start = end = i + 1;
                        break;
                    default:
                        end = i + 1;
                        break;
                }
            }
            if (start != end) list.Add(text[start..end]);
            return list;
        }

        private static bool Matches(string match, string etag) =>
            match == etag || match == "W/" + etag || "W/" + match == etag;

        private static bool IsPreconditionFailure(string? ifMatch, string? ifUnmodifiedSince, string etag, string lastModified)
        {
            if (ifMatch is not null)
                return etag.Length == 0 || (ifMatch != "*" && ParseTokenList(ifMatch).All(match => !Matches(match, etag)));
            var unmodifiedSince = ParseHttpDate(ifUnmodifiedSince);
            if (!double.IsNaN(unmodifiedSince))
            {
                var modified = ParseHttpDate(lastModified);
                return double.IsNaN(modified) || modified > unmodifiedSince;
            }
            return false;
        }

        /// <summary>fresh(reqHeaders, { etag, "last-modified" })</summary>
        private static bool IsFresh(string? cacheControl, string? noneMatch, string? modifiedSince, string etag, string lastModified)
        {
            if (modifiedSince is null && noneMatch is null) return false;
            if (cacheControl is not null && Js.Re(@"(?:^|,)\s*?no-cache\s*?(?:,|$)").IsMatch(cacheControl)) return false;
            if (noneMatch is not null)
            {
                if (noneMatch == "*") return true;
                if (etag.Length == 0) return false;
                return ParseTokenList(noneMatch).Any(match => Matches(match, etag));
            }
            if (modifiedSince is not null)
            {
                var stale = lastModified.Length == 0 || !(ParseHttpDate(lastModified) <= ParseHttpDate(modifiedSince));
                if (stale) return false;
            }
            return true;
        }

        private static bool IsRangeFresh(string? ifRange, string etag, string lastModified)
        {
            if (ifRange is null) return true;
            if (ifRange.Contains('"')) return etag.Length > 0 && ifRange.Contains(etag, StringComparison.Ordinal);
            return ParseHttpDate(lastModified) <= ParseHttpDate(ifRange);
        }

        private static double ParsePosition(string text) =>
            text.Length > 0 && text.All(char.IsAsciiDigit)
                ? double.Parse(text, NumberStyles.None, CultureInfo.InvariantCulture)
                : double.NaN;

        /// <summary>
        /// range-parser with { combine: true }. <paramref name="code"/> is 0 for a list of ranges,
        /// -1 when none can be satisfied and -2 when the header is malformed.
        /// </summary>
        private static List<(long Start, long End)> ParseRange(long size, string text, out int code)
        {
            var result = new List<(long Start, long End)>();
            code = -2;
            var index = text.IndexOf('=');
            if (index == -1) return result;
            var ranges = new List<(double Start, double End, int Index)>();
            foreach (var item in text[(index + 1)..].Split(','))
            {
                var dash = item.IndexOf('-');
                if (dash == -1) return result;
                var startText = Js.Trim(item[..dash]);
                var endText = Js.Trim(item[(dash + 1)..]);
                var start = ParsePosition(startText);
                var end = ParsePosition(endText);
                if (startText.Length == 0)
                {
                    start = size - end;
                    end = size - 1;
                }
                else if (endText.Length == 0) end = size - 1;
                // limit last-byte-pos to current length
                if (end > size - 1) end = size - 1;
                if (double.IsNaN(start) || double.IsNaN(end)) return result;
                // invalid or unsatisfiable
                if (start > end || start < 0) continue;
                ranges.Add((start, end, ranges.Count));
            }
            if (ranges.Count < 1)
            {
                code = -1;
                return result;
            }
            // combineRanges(): merge overlapping and adjacent ranges, keep the order of first appearance.
            var ordered = ranges.OrderBy(r => r.Start).ToList();
            var j = 0;
            for (var i = 1; i < ordered.Count; i++)
            {
                var next = ordered[i];
                var current = ordered[j];
                if (next.Start > current.End + 1) ordered[++j] = next;
                else if (next.End > current.End) ordered[j] = (current.Start, next.End, Math.Min(current.Index, next.Index));
            }
            code = 0;
            foreach (var (start, end, _) in ordered.Take(j + 1).OrderBy(r => r.Index))
                result.Add(((long)start, (long)end));
            return result;
        }
    }
}
