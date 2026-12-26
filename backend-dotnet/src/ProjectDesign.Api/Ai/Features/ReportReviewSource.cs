using System.Text;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>
/// Một đơn vị văn bản của báo cáo có vị trí gốc: nguồn (nội dung nộp/tệp), số trang (hoặc đoạn khi tệp
/// không có trang thật) và tiêu đề mục đang chứa trang đó. Ref là số thứ tự toàn cục để mô hình trích dẫn.
/// </summary>
public sealed record ReportUnit(int Ref, string Source, string Kind, int Page, bool Approximate, string Section, string Text);

/// <summary>Văn bản đã trích của một phiên bản báo cáo (nội dung + tệp đính kèm đọc được).</summary>
public sealed record ReportText(List<ReportUnit> Units, List<string> Headings, List<Obj> Sources)
{
    public string FullText => string.Join("\n\n", Units.Select(u => u.Text));
    public int Words => Units.Sum(u => u.Text.Split([' ', '\n', '\t'], StringSplitOptions.RemoveEmptyEntries).Length);
}

/// <summary>
/// Đọc phiên bản báo cáo và “đề bài” của mốc với đúng ACL người yêu cầu (dùng chung cho BT-AI-01 và BT-AI-06).
/// Tệp đọc qua DocumentText.Load (đã kiểm quyền + Clean); tệp không đọc được chỉ ghi lý do, không làm hỏng cả lượt.
/// </summary>
public static class ReportReviewSource
{
    public const string ContentSource = "Nội dung nộp trên hệ thống";
    private const int MaxTotalCharacters = 400_000;

    /// <summary>Phiên bản báo cáo + mốc; kiểm người dùng là thành viên hoặc giảng viên phụ trách nhóm (404 nếu không).</summary>
    public static async Task<(Obj Report, AiGroupScope Scope)> Access(Database db, CurrentUser user, string reportId)
    {
        var report = await db.One(
            "SELECT r.id,r.group_id AS groupId,r.milestone_id AS milestoneId,r.version,r.content,r.drive_url AS driveUrl,r.submitted_at AS submittedAt,r.late,m.title AS milestoneTitle,m.description,m.expected_output AS expectedOutput,m.kind,m.due_at AS dueAt FROM dbo.report_versions r JOIN dbo.group_milestones m ON m.id=r.milestone_id WHERE r.id=@id",
            new { id = reportId });
        Errors.Ensure(report is not null, 404, "NOT_FOUND", "Không tìm thấy báo cáo.");
        var scope = await AiScope.Group(db, user, report!.Str("groupId")!);
        return (report, scope);
    }

    /// <summary>Danh sách mốc và các phiên bản báo cáo của nhóm (mới nhất trước) để chọn.</summary>
    public static async Task<List<object?>> Milestones(Database db, string groupId)
    {
        var milestones = await db.Rows(
            "SELECT id,title,kind,due_at AS dueAt FROM dbo.group_milestones WHERE group_id=@groupId ORDER BY due_at,id",
            new { groupId });
        var versions = await db.Rows(
            "SELECT r.id,r.milestone_id AS milestoneId,r.version,r.submitted_at AS submittedAt,r.late,(SELECT COUNT(*) FROM dbo.report_attachments a WHERE a.report_id=r.id) AS attachmentCount,(SELECT TOP(1) v.decision FROM dbo.report_reviews v WHERE v.report_id=r.id ORDER BY v.created_at DESC) AS decision FROM dbo.report_versions r WHERE r.group_id=@groupId ORDER BY r.version DESC",
            new { groupId });
        return milestones.Select(m =>
        {
            m["versions"] = versions.Where(v => v.Str("milestoneId") == m.Str("id"))
                .Select(v => (object?)v.Without("milestoneId")).ToList();
            return (object?)m;
        }).ToList();
    }

    /// <summary>Phiên bản liền trước của cùng mốc (null nếu đây là lần nộp đầu).</summary>
    public static Task<Obj?> Previous(Database db, Obj report) =>
        db.One(
            "SELECT TOP(1) r.id,r.version,r.content,r.submitted_at AS submittedAt,(SELECT TOP(1) v.note FROM dbo.report_reviews v WHERE v.report_id=r.id ORDER BY v.created_at DESC) AS reviewNote,(SELECT TOP(1) v.decision FROM dbo.report_reviews v WHERE v.report_id=r.id ORDER BY v.created_at DESC) AS decision FROM dbo.report_versions r WHERE r.group_id=@groupId AND r.milestone_id=@milestoneId AND r.version<@version ORDER BY r.version DESC",
            new { groupId = report.Str("groupId"), milestoneId = report.Str("milestoneId"), version = report.Int("version") });

    public static Task<List<Obj>> Attachments(Database db, string reportId) =>
        db.Rows(
            "SELECT f.id,f.original_name AS name FROM dbo.report_attachments a JOIN dbo.attachments f ON f.id=a.attachment_id WHERE a.report_id=@id ORDER BY f.original_name,f.id",
            new { id = reportId });

    public static Task<List<Obj>> Materials(Database db, string milestoneId) =>
        db.Rows(
            "SELECT f.id,f.original_name AS name FROM dbo.milestone_materials mm JOIN dbo.attachments f ON f.id=mm.attachment_id WHERE mm.milestone_id=@id ORDER BY f.original_name,f.id",
            new { id = milestoneId });

    /// <summary>Đọc nội dung nộp + tệp đính kèm của một phiên bản thành các đơn vị có vị trí.</summary>
    /// <param name="excludeAttachmentId">Bỏ một tệp (ví dụ chính tệp slide đang thẩm định khi nó cũng gắn vào báo cáo).</param>
    public static async Task<ReportText> Load(Database db, AppConfig config, CurrentUser user, string reportId, string content,
        string? excludeAttachmentId = null)
    {
        var docs = new List<(string Source, string Kind, DocumentContent Doc)>();
        var sources = new List<Obj>();
        if (!string.IsNullOrWhiteSpace(content))
        {
            var doc = DocumentText.Extract("", "noi-dung.txt", "text/plain", Encoding.UTF8.GetBytes(content));
            docs.Add((ContentSource, "content", doc));
            sources.Add(new Obj { ["name"] = ContentSource, ["kind"] = "content", ["pages"] = doc.Pages.Count, ["approximate"] = true, ["readable"] = true });
        }
        foreach (var file in await Attachments(db, reportId))
            if (!string.Equals(file.Str("id"), excludeAttachmentId, StringComparison.OrdinalIgnoreCase))
                await ReadFile(db, config, user, file, "attachment", docs, sources);
        return Build(docs, sources);
    }

    /// <summary>Đọc tài liệu đề bài của mốc (nếu đọc được) — chỉ để trích yêu cầu, không trả nguyên văn.</summary>
    public static async Task<(string Text, List<Obj> Sources)> LoadMaterials(Database db, AppConfig config, CurrentUser user,
        string milestoneId, int maxChars = 8000)
    {
        var docs = new List<(string Source, string Kind, DocumentContent Doc)>();
        var sources = new List<Obj>();
        foreach (var file in await Materials(db, milestoneId))
            await ReadFile(db, config, user, file, "material", docs, sources);
        var text = string.Join("\n\n", docs.Select(d => d.Doc.FullText));
        return (TextTools.Clip(text, maxChars), sources);
    }

    private static async Task ReadFile(Database db, AppConfig config, CurrentUser user, Obj file, string kind,
        List<(string Source, string Kind, DocumentContent Doc)> docs, List<Obj> sources)
    {
        var name = file.Str("name") ?? "tệp";
        try
        {
            var doc = await DocumentText.Load(db, config, user, file.Str("id")!);
            docs.Add((name, kind, doc));
            sources.Add(new Obj
            {
                ["id"] = file.Str("id"), ["name"] = name, ["kind"] = kind, ["format"] = doc.Format,
                ["pages"] = doc.Pages.Count, ["approximate"] = doc.PagesApproximate, ["readable"] = true,
            });
        }
        catch (AppError error)
        {
            sources.Add(new Obj
            {
                ["id"] = file.Str("id"), ["name"] = name, ["kind"] = kind, ["readable"] = false, ["reason"] = error.Message,
            });
        }
    }

    /// <summary>Ghép các tài liệu thành đơn vị (trang) có ref toàn cục và tiêu đề mục mang theo.</summary>
    public static ReportText Build(List<(string Source, string Kind, DocumentContent Doc)> docs, List<Obj> sources)
    {
        var units = new List<ReportUnit>();
        var headings = new List<string>();
        var total = 0;
        foreach (var (source, kind, doc) in docs)
        {
            // Bỏ “tiêu đề” thực ra là câu văn (heuristic “Mục …/Phần …” của DocumentText bắt nhầm câu dài kết thúc bằng dấu chấm).
            var known = doc.Headings.Select(h => h.Trim())
                .Where(h => h.Length > 0 && !(h.EndsWith('.') && h.Split(' ', StringSplitOptions.RemoveEmptyEntries).Length > 8))
                .ToHashSet(StringComparer.Ordinal);
            headings.AddRange(known.Where(h => !headings.Contains(h)));
            var current = "";
            foreach (var page in doc.Pages)
            {
                if (total >= MaxTotalCharacters) break;
                if (string.IsNullOrWhiteSpace(page.Text)) continue;
                var first = "";
                foreach (var line in page.Text.Split('\n'))
                {
                    var trimmed = line.Trim();
                    if (!known.Contains(trimmed)) continue;
                    if (first.Length == 0) first = trimmed;
                    current = trimmed;
                }
                var section = first.Length > 0 ? first : current;
                var text = page.Text.Length + total > MaxTotalCharacters ? page.Text[..(MaxTotalCharacters - total)] : page.Text;
                total += text.Length;
                units.Add(new ReportUnit(units.Count + 1, source, kind, page.Number, doc.PagesApproximate, section, text));
            }
        }
        return new ReportText(units, headings, sources);
    }

    /// <summary>Vị trí hiển thị: “Tệp X · trang 3 · mục 2.1” (đoạn khi trang chỉ gần đúng).</summary>
    public static Obj Location(ReportUnit? unit, string? section = null)
    {
        if (unit is null)
            return new Obj { ["ref"] = null, ["source"] = "", ["page"] = null, ["approximate"] = true, ["section"] = section ?? "", ["label"] = section is { Length: > 0 } ? "Gợi ý đặt gần mục “" + section + "”" : "Chưa có trong báo cáo" };
        var sec = section ?? unit.Section;
        var label = unit.Source + " · " + (unit.Approximate ? "đoạn " : "trang ") + unit.Page +
            (sec.Length > 0 ? " · mục “" + AiStore.Truncate(sec, 80) + "”" : "");
        return new Obj
        {
            ["ref"] = unit.Ref, ["source"] = unit.Source, ["page"] = unit.Page, ["approximate"] = unit.Approximate,
            ["section"] = sec, ["label"] = label,
        };
    }
}
