using System.Text;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Net.Http.Headers;

namespace ProjectDesign.Api.Lib;

/// <summary>req.file of multer memory storage.</summary>
public sealed record UploadedFile(string FieldName, string OriginalName, string MimeType, byte[] Buffer)
{
    public int Size => Buffer.Length;
}

/// <summary>MulterError: <see cref="Code"/> is LIMIT_FILE_SIZE, LIMIT_FILE_COUNT, LIMIT_FIELD_COUNT, LIMIT_UNEXPECTED_FILE…</summary>
public sealed class UploadLimitError(string code) : Exception(code)
{
    public string Code { get; } = code;
}

/// <summary>
/// Port of the multer usage in the Node backend: <c>multer({ storage: memoryStorage(), limits }).single(field)</c>.
/// The file stays in memory; text fields become req.body (string values).
/// </summary>
public static class Multipart
{
    /// <summary>
    /// Returns the uploaded file, or null when the request is not multipart or carries no file (req.file undefined).
    /// Throws <see cref="UploadLimitError"/> exactly where multer reports a LIMIT_* error.
    /// </summary>
    /// <summary>busboy: lowercase "type/subtype" without parameters; "text/plain" when the part has no valid type.</summary>
    private static string MimeOf(string? header) =>
        MediaTypeHeaderValue.TryParse(header, out var media) && media.MediaType.HasValue && media.MediaType.Value!.Contains('/')
            ? media.MediaType.Value!.ToLowerInvariant()
            : "text/plain";

    public static async Task<UploadedFile?> Single(HttpContext ctx, string field, long fileSize, int files = 1, int fields = int.MaxValue)
    {
        if (!MediaTypeHeaderValue.TryParse(ctx.Request.ContentType, out var media) ||
            !media.MediaType.StartsWith("multipart/", StringComparison.OrdinalIgnoreCase))
            return null;
        var boundary = HeaderUtilities.RemoveQuotes(media.Boundary).Value;
        if (string.IsNullOrEmpty(boundary)) throw new InvalidOperationException("Multipart: Boundary not found");

        var reader = new MultipartReader(boundary, ctx.Request.Body) { HeadersLengthLimit = 64 * 1024 };
        var body = new Obj();
        UploadedFile? file = null;
        int fileCount = 0, fieldCount = 0;
        string? failure = null;
        while (await reader.ReadNextSectionAsync(ctx.RequestAborted) is { } section)
        {
            if (!ContentDispositionHeaderValue.TryParse(section.ContentDisposition, out var disposition) ||
                !disposition.DispositionType.Equals("form-data"))
                continue;
            var name = HeaderUtilities.RemoveQuotes(disposition.Name).Value ?? "";
            var isFile = disposition.FileNameStar.HasValue || disposition.FileName.HasValue;
            if (failure is not null)
            {
                await section.Body.CopyToAsync(Stream.Null, ctx.RequestAborted);
                continue;
            }
            if (!isFile)
            {
                using var text = new StreamReader(section.Body, Encoding.UTF8);
                var value = await text.ReadToEndAsync(ctx.RequestAborted);
                if (++fieldCount > fields) failure = "LIMIT_FIELD_COUNT";
                else body[name] = value;
                continue;
            }
            if (++fileCount > files) { failure = "LIMIT_FILE_COUNT"; await section.Body.CopyToAsync(Stream.Null, ctx.RequestAborted); continue; }
            if (name != field) { failure = "LIMIT_UNEXPECTED_FILE"; await section.Body.CopyToAsync(Stream.Null, ctx.RequestAborted); continue; }

            using var buffer = new MemoryStream();
            var chunk = new byte[81920];
            int read;
            var tooLarge = false;
            while ((read = await section.Body.ReadAsync(chunk, ctx.RequestAborted)) > 0)
            {
                if (tooLarge) continue;
                // busboy reports the limit as soon as the file reaches fileSize bytes.
                if (buffer.Length + read >= fileSize) { tooLarge = true; continue; }
                buffer.Write(chunk, 0, read);
            }
            if (tooLarge) { failure = "LIMIT_FILE_SIZE"; continue; }
            var fileName = disposition.FileNameStar.HasValue
                ? disposition.FileNameStar.Value!
                // multer/busboy default (defParamCharset latin1): each UTF-8 byte of the name becomes one char.
                : Encoding.Latin1.GetString(Encoding.UTF8.GetBytes(HeaderUtilities.RemoveQuotes(disposition.FileName).Value ?? ""));
            file = new UploadedFile(name, fileName, MimeOf(section.ContentType), buffer.ToArray());
        }
        if (failure is not null) throw new UploadLimitError(failure);
        ctx.SetBody(body);
        return file;
    }
}
