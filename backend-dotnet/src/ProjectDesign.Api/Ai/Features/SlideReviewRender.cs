using System.IO.Compression;
using Docnet.Core;
using Docnet.Core.Models;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>
/// Đặc trưng thị giác đo trên ảnh trang (không cần mô hình): tỉ lệ điểm ảnh khác nền (Ink), tỉ lệ điểm ảnh
/// có màu đậm (Color — thường là hình/biểu đồ), khung bao nội dung và trọng tâm (0..1).
/// </summary>
public sealed record PageVisual(double Ink, double Color, double BoxLeft, double BoxTop, double BoxRight, double BoxBottom,
    double CenterX, double CenterY);

/// <summary>Trang PDF đã render (RGB 8 bit, nền trắng) kèm đặc trưng.</summary>
public sealed record RenderedPage(int Number, int Width, int Height, byte[] Rgb, PageVisual Visual)
{
    public byte[] Png() => SlideReviewPng.Encode(Rgb, Width, Height);
}

/// <summary>
/// Render trang PDF bằng pdfium (Docnet.Core, chạy cục bộ) thành ảnh ≤ <c>size</c> px để đo bố cục và gửi mô hình
/// thị giác. PPTX không render được trên máy chủ (không có engine trình chiếu) nên chỉ dùng đặc trưng OpenXML.
/// </summary>
public static class SlideReviewRender
{
    private static readonly object Gate = new();

    public static List<RenderedPage> RenderPdf(byte[] pdf, int maxPages = 60, int size = 768)
    {
        var pages = new List<RenderedPage>();
        // pdfium không an toàn đa luồng: Docnet có khóa riêng nhưng giữ thêm khóa để chắc chắn.
        lock (Gate)
        {
            RenderPages(pdf, maxPages, size, pages);
        }
        return pages;
    }

    private static void RenderPages(byte[] pdf, int maxPages, int size, List<RenderedPage> pages)
    {
        using var reader = DocLib.Instance.GetDocReader(pdf, new PageDimensions(size, size));
        var count = Math.Min(reader.GetPageCount(), maxPages);
        for (var i = 0; i < count; i++)
        {
            using var page = reader.GetPageReader(i);
            int width = page.GetPageWidth(), height = page.GetPageHeight();
            if (width <= 0 || height <= 0) continue;
            var rgb = Composite(page.GetImage(RenderFlags.RenderAnnotations), width, height);
            pages.Add(new RenderedPage(i + 1, width, height, rgb, Analyze(rgb, width, height)));
        }
    }

    /// <summary>BGRA (nền trong suốt) → RGB trên nền trắng.</summary>
    public static byte[] Composite(byte[] bgra, int width, int height)
    {
        var rgb = new byte[width * height * 3];
        for (int p = 0, q = 0; p + 3 < bgra.Length && q + 2 < rgb.Length; p += 4, q += 3)
        {
            int a = bgra[p + 3], inverse = 255 - a;
            rgb[q] = (byte)((bgra[p + 2] * a + 255 * inverse) / 255);
            rgb[q + 1] = (byte)((bgra[p + 1] * a + 255 * inverse) / 255);
            rgb[q + 2] = (byte)((bgra[p] * a + 255 * inverse) / 255);
        }
        return rgb;
    }

    /// <summary>
    /// Nền = màu phổ biến nhất ở viền trang (lượng tử 32 mức). Điểm “mực” khác nền &gt; 48; điểm “màu” có độ bão hòa
    /// (max−min) &gt; 60 và khác nền. Khung bao dùng hàng/cột có ≥ 0,5% điểm mực để bỏ nhiễu.
    /// </summary>
    public static PageVisual Analyze(byte[] rgb, int width, int height)
    {
        var votes = new Dictionary<int, int>();
        void Vote(int x, int y)
        {
            var i = (y * width + x) * 3;
            var key = (rgb[i] >> 5) << 6 | (rgb[i + 1] >> 5) << 3 | rgb[i + 2] >> 5;
            votes[key] = votes.GetValueOrDefault(key) + 1;
        }
        for (var x = 0; x < width; x += 2) { Vote(x, 0); Vote(x, height - 1); }
        for (var y = 0; y < height; y += 2) { Vote(0, y); Vote(width - 1, y); }
        var bg = votes.OrderByDescending(v => v.Value).First().Key;
        int br = ((bg >> 6) & 7) * 32 + 16, bgG = ((bg >> 3) & 7) * 32 + 16, bb = (bg & 7) * 32 + 16;

        var rows = new int[height];
        var cols = new int[width];
        long ink = 0, color = 0;
        double sx = 0, sy = 0;
        for (var y = 0; y < height; y++)
            for (var x = 0; x < width; x++)
            {
                var i = (y * width + x) * 3;
                int r = rgb[i], g = rgb[i + 1], b = rgb[i + 2];
                var diff = Math.Max(Math.Abs(r - br), Math.Max(Math.Abs(g - bgG), Math.Abs(b - bb)));
                if (diff <= 48) continue;
                ink++;
                rows[y]++;
                cols[x]++;
                sx += x;
                sy += y;
                if (Math.Max(r, Math.Max(g, b)) - Math.Min(r, Math.Min(g, b)) > 60) color++;
            }
        var total = (double)width * height;
        if (ink == 0) return new PageVisual(0, 0, 0, 0, 0, 0, 0.5, 0.5);
        int top = Array.FindIndex(rows, v => v >= width * 0.005), bottom = Array.FindLastIndex(rows, v => v >= width * 0.005);
        int left = Array.FindIndex(cols, v => v >= height * 0.005), right = Array.FindLastIndex(cols, v => v >= height * 0.005);
        if (top < 0 || left < 0) { top = 0; bottom = height - 1; left = 0; right = width - 1; }
        return new PageVisual(
            Math.Round(ink / total, 4), Math.Round(color / total, 4),
            Math.Round(left / (double)width, 3), Math.Round(top / (double)height, 3),
            Math.Round((right + 1) / (double)width, 3), Math.Round((bottom + 1) / (double)height, 3),
            Math.Round(sx / ink / width, 3), Math.Round(sy / ink / height, 3));
    }
}

/// <summary>Bộ mã hóa PNG tối giản (RGB 8 bit, bộ lọc Sub, nén zlib của .NET) — không cần gói ngoài.</summary>
public static class SlideReviewPng
{
    private static readonly byte[] Signature = [137, 80, 78, 71, 13, 10, 26, 10];
    private static readonly uint[] Table = BuildTable();

    public static byte[] Encode(byte[] rgb, int width, int height)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(width, 1);
        ArgumentOutOfRangeException.ThrowIfLessThan(height, 1);
        if (rgb.Length < width * height * 3) throw new ArgumentException("Thiếu dữ liệu điểm ảnh.", nameof(rgb));
        using var output = new MemoryStream();
        output.Write(Signature);
        var header = new byte[13];
        WriteBig(header, 0, (uint)width);
        WriteBig(header, 4, (uint)height);
        header[8] = 8; // bit depth
        header[9] = 2; // truecolor RGB
        Chunk(output, "IHDR", header);
        using var compressed = new MemoryStream();
        using (var z = new ZLibStream(compressed, CompressionLevel.Optimal, leaveOpen: true))
        {
            var stride = width * 3;
            var line = new byte[stride + 1];
            line[0] = 1; // Sub
            for (var y = 0; y < height; y++)
            {
                var row = y * stride;
                for (var x = 0; x < stride; x++)
                    line[x + 1] = (byte)(rgb[row + x] - (x >= 3 ? rgb[row + x - 3] : 0));
                z.Write(line);
            }
        }
        Chunk(output, "IDAT", compressed.ToArray());
        Chunk(output, "IEND", []);
        return output.ToArray();
    }

    public static uint Crc(ReadOnlySpan<byte> data, uint crc = 0xFFFFFFFF)
    {
        foreach (var b in data) crc = Table[(crc ^ b) & 0xFF] ^ (crc >> 8);
        return crc;
    }

    private static void Chunk(Stream output, string type, byte[] data)
    {
        var buffer = new byte[4];
        WriteBig(buffer, 0, (uint)data.Length);
        output.Write(buffer);
        var name = System.Text.Encoding.ASCII.GetBytes(type);
        output.Write(name);
        output.Write(data);
        var crc = Crc(data, Crc(name)) ^ 0xFFFFFFFF;
        WriteBig(buffer, 0, crc);
        output.Write(buffer);
    }

    private static void WriteBig(byte[] target, int offset, uint value)
    {
        target[offset] = (byte)(value >> 24);
        target[offset + 1] = (byte)(value >> 16);
        target[offset + 2] = (byte)(value >> 8);
        target[offset + 3] = (byte)value;
    }

    private static uint[] BuildTable()
    {
        var table = new uint[256];
        for (uint n = 0; n < 256; n++)
        {
            var c = n;
            for (var k = 0; k < 8; k++) c = (c & 1) != 0 ? 0xEDB88320 ^ (c >> 1) : c >> 1;
            table[n] = c;
        }
        return table;
    }
}
