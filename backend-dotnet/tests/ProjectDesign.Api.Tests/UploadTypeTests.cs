using System.IO.Compression;
using System.Text;
using ProjectDesign.Api.Files;

namespace ProjectDesign.Api.Tests;

/// <summary>FileService.DetectType: uploads are typed by content, Office packages by part names, macros refused.</summary>
public class UploadTypeTests
{
    private static byte[] Package(params string[] parts)
    {
        using var memory = new MemoryStream();
        using (var zip = new ZipArchive(memory, ZipArchiveMode.Create, leaveOpen: true))
            foreach (var part in parts)
                using (var writer = new StreamWriter(zip.CreateEntry(part).Open())) writer.Write("<x/>");
        return memory.ToArray();
    }

    private static byte[] Bytes(string ascii, int pad = 16) =>
        [.. Encoding.ASCII.GetBytes(ascii), .. new byte[pad]];

    [Fact]
    public void KeepsOriginalImageAndPdfTypes()
    {
        Assert.Equal("image/png", FileService.DetectType([137, 80, 78, 71, 13, 10, 26, 10, 0])?.Mime);
        Assert.Equal("image/jpeg", FileService.DetectType([255, 216, 255, 224])?.Mime);
        Assert.Equal("application/pdf", FileService.DetectType(Bytes("%PDF-1.7"))?.Mime);
        Assert.Null(FileService.DetectType(Bytes("GIF89a")));
        Assert.Null(FileService.DetectType(Bytes("<html>")));
    }

    [Fact]
    public void RecognizesOfficePackagesAndRefusesMacrosOrUnknownPackages()
    {
        Assert.Equal(".docx", FileService.DetectType(Package("[Content_Types].xml", "word/document.xml"))?.Extension);
        Assert.Equal(".pptx", FileService.DetectType(Package("[Content_Types].xml", "ppt/presentation.xml"))?.Extension);
        Assert.Null(FileService.DetectType(Package("[Content_Types].xml", "word/document.xml", "word/vbaProject.bin")));
        Assert.Null(FileService.DetectType(Package("[Content_Types].xml", "xl/workbook.xml")));
        Assert.Null(FileService.DetectType(Package("readme.txt")));
        Assert.Null(FileService.DetectType([0x50, 0x4B, 0x03, 0x04, 1, 2, 3]));
    }

    [Fact]
    public void RecognizesAudioAndVideoContainersWithBrowserAliases()
    {
        var wav = FileService.DetectType([.. Encoding.ASCII.GetBytes("RIFF"), 0, 0, 0, 0, .. Encoding.ASCII.GetBytes("WAVEfmt ")]);
        Assert.Equal("audio/wav", wav?.Mime);
        Assert.Contains("audio/x-wav", wav!.Value.Accepts);
        Assert.Equal("audio/mpeg", FileService.DetectType(Bytes("ID3"))?.Mime);
        Assert.Equal("audio/mpeg", FileService.DetectType([0xFF, 0xFB, 0x90, 0x00])?.Mime);
        Assert.Equal("audio/ogg", FileService.DetectType(Bytes("OggS"))?.Mime);
        Assert.Equal("video/webm", FileService.DetectType([0x1A, 0x45, 0xDF, 0xA3, 0, 0])?.Mime);
        var m4a = FileService.DetectType([0, 0, 0, 0x20, .. Encoding.ASCII.GetBytes("ftypM4A "), 0, 0]);
        Assert.Equal(".m4a", m4a?.Extension);
        Assert.Contains("audio/x-m4a", m4a!.Value.Accepts);
        Assert.Equal("video/mp4", FileService.DetectType([0, 0, 0, 0x20, .. Encoding.ASCII.GetBytes("ftypisom"), 0, 0])?.Mime);
        Assert.DoesNotContain("application/octet-stream", m4a.Value.Accepts);
    }
}
