using System.Globalization;
using System.Text;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Files;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Demo;

/// <summary>Port of backend/demo/files.js: optional sample PDFs, uploaded and scanned like any other file.</summary>
public static class DemoFiles
{
    /// <summary>demoPdf(): a one-page PDF marked as illustration data.</summary>
    public static byte[] DemoPdf()
    {
        const string content =
            "BT /F1 20 Tf 50 780 Td (PROJECT DESIGN - DU LIEU MAU) Tj 0 -40 Td /F1 12 Tf (Tai lieu minh hoa giao dien va chuc nang dinh kem.) Tj 0 -24 Td (Khong phai bao cao nghien cuu hoac ket qua thuc te.) Tj ET";
        var objects = new[]
        {
            "<< /Type /Catalog /Pages 2 0 R >>",
            "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
            "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
            "<< /Length " + Encoding.UTF8.GetByteCount(content) + " >>\nstream\n" + content + "\nendstream",
        };
        var pdf = new StringBuilder("%PDF-1.4\n");
        var offsets = new List<int> { 0 };
        for (var i = 0; i < objects.Length; i++)
        {
            offsets.Add(Encoding.UTF8.GetByteCount(pdf.ToString()));
            pdf.Append(i + 1).Append(" 0 obj\n").Append(objects[i]).Append("\nendobj\n");
        }
        var start = Encoding.UTF8.GetByteCount(pdf.ToString());
        pdf.Append("xref\n0 ").Append(objects.Length + 1).Append("\n0000000000 65535 f \n");
        foreach (var offset in offsets.Skip(1))
            pdf.Append(offset.ToString(CultureInfo.InvariantCulture).PadLeft(10, '0')).Append(" 00000 n \n");
        pdf.Append("trailer\n<< /Size ").Append(objects.Length + 1).Append(" /Root 1 0 R >>\nstartxref\n")
            .Append(start).Append("\n%%EOF\n");
        return Encoding.UTF8.GetBytes(pdf.ToString());
    }

    /// <summary>seedDemoFiles(db, config, manifest, log = () => {})</summary>
    public static async Task<List<object?>> SeedDemoFiles(Database db, AppConfig config, Obj manifest, Action<string>? log = null)
    {
        log ??= _ => { };
        var actual = await db.One("SELECT DB_NAME() AS name");
        DemoSeed.AssertDemoTarget(manifest.Str("database"), actual?.Str("name"), allowDev: true, production: config.Production);
        var results = new List<object?>();
        foreach (var file in (manifest.Arr("files") ?? []).Cast<Obj>())
        {
            var name = file.Str("name")!;
            var ownerId = file.Str("ownerId")!;
            var targetType = file.Str("targetType")!;
            var targetId = file.Str("targetId")!;
            var existing = await db.One(
                "SELECT id,status FROM dbo.attachments WHERE owner_id=@owner AND target_type=@type AND target_id=@target AND original_name=@name AND status='Clean'",
                new { owner = ownerId, type = targetType, target = targetId, name });
            if (existing is not null)
            {
                results.Add(new Obj { ["name"] = name, ["status"] = "Clean", ["id"] = existing.Get("id"), ["created"] = false });
                continue;
            }
            log("Đang tạo và quét tệp mẫu: " + name);
            try
            {
                var bytes = DemoPdf();
                var saved = await FileService.UploadFile(
                    db, config,
                    new CurrentUser { Id = ownerId, Name = "", Email = "", Roles = [], Initials = "" },
                    new UploadedFile("file", name, "application/pdf", bytes));
                var savedId = saved.Str("id")!;
                await db.Transaction(async tx =>
                {
                    await FileService.BindAttachment(db, ownerId, savedId, targetType, targetId, tx);
                    var table = targetType switch
                    {
                        "report" => "report_attachments",
                        "task" => "task_attachments",
                        "evaluation" => "evaluation_attachments",
                        _ => null,
                    };
                    if (table is not null)
                    {
                        var column = targetType switch
                        {
                            "report" => "report_id",
                            "task" => "task_id",
                            _ => "request_id",
                        };
                        await db.Exec(
                            "INSERT dbo." + table + "(" + column + ",attachment_id) VALUES(@target,@file)",
                            new { target = targetId, file = savedId }, tx);
                    }
                    else
                        await db.Exec(
                            "INSERT dbo.chat_messages(group_id,sender_id,client_id,body,attachment_id) VALUES(@groupId,@userId,@command,N'Mẫu · Tài liệu đính kèm phục vụ thảo luận dự án.',@file)",
                            new
                            {
                                groupId = targetId,
                                userId = ownerId,
                                command = DemoData.DemoId("file-chat-message", manifest.Str("namespace")),
                                file = savedId,
                            }, tx);
                });
                results.Add(new Obj { ["name"] = name, ["status"] = "Clean", ["id"] = savedId, ["created"] = true });
                log("Đã quét và gắn tệp mẫu: " + name);
            }
            catch (Exception error)
            {
                // PORT-NOTE: error.code exists on AppError (and Node system errors); other .NET exceptions carry none.
                var code = error is AppError { Code: { Length: > 0 } appCode } ? appCode : "SCAN_OR_ATTACHMENT_FAILED";
                results.Add(new Obj { ["name"] = name, ["status"] = "Unavailable", ["reason"] = code });
                log("Tệp mẫu chưa sẵn sàng: " + name + " (" + code + ")");
            }
        }
        return results;
    }
}
