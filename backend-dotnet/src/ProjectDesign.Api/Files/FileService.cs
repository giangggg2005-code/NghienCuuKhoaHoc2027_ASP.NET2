using System.Diagnostics;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Files;

/// <summary>Port of backend/src/files/service.js (private uploads, scanning, binding and access).</summary>
public static class FileService
{
    /// <summary>storageDirectory(config): absolute folder that holds the private files.</summary>
    public static string StorageDirectory(AppConfig config) =>
        // Không có STORAGE_ROOT thì dùng <repo>/backend-dotnet/storage. STORAGE_ROOT tương đối được giải theo
        // thư mục làm việc của tiến trình (như path.resolve()).
        Resolve(!string.IsNullOrEmpty(config.StorageRoot)
            ? config.StorageRoot
            : Path.Combine(config.RepositoryRoot, "backend-dotnet", "storage"));

    /// <summary>path.resolve(): absolute, normalized, without a trailing separator.</summary>
    private static string Resolve(string path) => Path.TrimEndingDirectorySeparator(Path.GetFullPath(path));

    /// <summary>path.join(directory, name): concatenated and normalized (never replaces the directory).</summary>
    internal static string Join(string directory, string name) => Path.GetFullPath(Path.Join(directory, name));

    /// <summary>fs.access(path): rejects when the path does not exist.</summary>
    private static void Access(string path)
    {
        if (!File.Exists(path) && !Directory.Exists(path))
            throw new FileNotFoundException("ENOENT: no such file or directory, access '" + path + "'", path);
    }

    /// <summary>scannerPath(): FILE_SCANNER_PATH, else the newest Windows Defender MpCmdRun.exe, else null.</summary>
    public static Task<string?> ScannerPath()
    {
        var configured = Environment.GetEnvironmentVariable("FILE_SCANNER_PATH");
        if (configured is not null && Js.Trim(configured).Length > 0)
        {
            Access(configured);
            return Task.FromResult<string?>(configured);
        }
        if (!OperatingSystem.IsWindows()) return Task.FromResult<string?>(null);
        const string root = "C:/ProgramData/Microsoft/Windows Defender/Platform";
        List<string> versions;
        try
        {
            versions = Directory.EnumerateFileSystemEntries(root)
                .Select(entry => Path.GetFileName(entry)!)
                .OrderBy(name => name, StringComparer.Ordinal)
                .ToList();
        }
        catch
        {
            versions = [];
        }
        versions.Reverse();
        foreach (var version in versions)
        {
            var path = Path.GetFullPath(Path.Join(root, version, "MpCmdRun.exe"));
            try
            {
                Access(path);
                return Task.FromResult<string?>(path);
            }
            catch { }
        }
        return Task.FromResult<string?>(null);
    }

    /// <summary>
    /// promisify(execFile)(file, args, { timeout, windowsHide: true, maxBuffer }): completes only when the
    /// process exits with code 0 without being killed by the timeout or by too much output.
    /// </summary>
    private static async Task Run(string file, string[] args, int timeout, int maxBuffer)
    {
        var info = new ProcessStartInfo
        {
            FileName = file,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        foreach (var arg in args) info.ArgumentList.Add(arg);
        using var process = new Process { StartInfo = info };
        if (!process.Start()) throw new InvalidOperationException("spawn " + file + " failed");
        var killed = false;
        void Kill()
        {
            killed = true;
            try { process.Kill(); }
            catch { /* The process already exited. */ }
        }
        async Task Drain(Stream stream)
        {
            var buffer = new byte[8192];
            long total = 0;
            int read;
            while ((read = await stream.ReadAsync(buffer)) > 0)
            {
                total += read;
                if (total > maxBuffer && !killed) Kill();
            }
        }
        var stdout = Drain(process.StandardOutput.BaseStream);
        var stderr = Drain(process.StandardError.BaseStream);
        using var timer = new CancellationTokenSource(timeout);
        try
        {
            await process.WaitForExitAsync(timer.Token);
        }
        catch (OperationCanceledException)
        {
            Kill();
            await process.WaitForExitAsync();
        }
        await Task.WhenAll(stdout, stderr);
        if (killed || process.ExitCode != 0)
            throw new InvalidOperationException("Command failed: " + file);
    }

    /// <summary>
    /// runScanner(scanner, path) (f378870): mặc định chạy MpCmdRun.exe của Windows Defender. Khi quản trị viên cấu
    /// hình FILE_SCANNER_PATH trỏ tới một chương trình Node (.js/.mjs — chỉ dùng cho môi trường dev khi Defender bị
    /// vô hiệu hóa), chạy chương trình đó với cùng tham số. Mọi lỗi (mã thoát khác 0, quá thời gian) đều khiến tệp
    /// bị từ chối.
    /// </summary>
    private static Task RunScanner(string scanner, string path)
    {
        string[] args = ["-Scan", "-ScanType", "3", "-File", path, "-DisableRemediation"];
        if (scanner.EndsWith(".js", StringComparison.Ordinal) || scanner.EndsWith(".mjs", StringComparison.Ordinal))
            // PORT-NOTE: bản Node dùng process.execPath; tiến trình .NET gọi "node" trên PATH.
            return Run("node", [scanner, .. args], timeout: 60000, maxBuffer: 1024 * 1024);
        return Run(scanner, args, timeout: 60000, maxBuffer: 1024 * 1024);
    }

    private static bool StartsWith(byte[] bytes, params byte[] signature)
    {
        if (bytes.Length < signature.Length) return false;
        for (var i = 0; i < signature.Length; i++)
            if (bytes[i] != signature[i]) return false;
        return true;
    }

    /// <summary>A detected upload type: the stored mime, its extension and the declared types a browser may send.</summary>
    public readonly record struct UploadType(string Mime, string Extension, IReadOnlySet<string> Accepts);

    private static UploadType Kind(string mime, string extension, params string[] aliases) =>
        new(mime, extension, new HashSet<string>([mime, .. aliases], StringComparer.OrdinalIgnoreCase));

    /// <summary>
    /// Identifies an upload from its bytes, never from its name. PNG/JPEG/PDF are the original types;
    /// DOCX/PPTX (AI report and slide review) and audio/video (BT-AI-07 interview transcripts) were added
    /// 25/12/2026. Office files are checked by their package part names only (no decompression) and a
    /// macro project is refused. Every type still goes through the scanner and the 50 MB limit.
    /// </summary>
    public static UploadType? DetectType(byte[] bytes)
    {
        if (StartsWith(bytes, 137, 80, 78, 71, 13, 10, 26, 10)) return Kind("image/png", ".png");
        if (StartsWith(bytes, 255, 216, 255)) return Kind("image/jpeg", ".jpg");
        if (StartsWith(bytes, 0x25, 0x50, 0x44, 0x46, 0x2D)) return Kind("application/pdf", ".pdf");
        if (StartsWith(bytes, 0x50, 0x4B, 0x03, 0x04)) return OfficeType(bytes);
        if (StartsWith(bytes, 0x52, 0x49, 0x46, 0x46) && At(bytes, 8, 0x57, 0x41, 0x56, 0x45))
            return Kind("audio/wav", ".wav", "audio/x-wav", "audio/wave", "audio/vnd.wave");
        if (StartsWith(bytes, 0x49, 0x44, 0x33) ||
            (bytes.Length > 2 && bytes[0] == 0xFF && (bytes[1] & 0xE0) == 0xE0 && (bytes[1] & 0x06) != 0))
            return Kind("audio/mpeg", ".mp3", "audio/mp3");
        if (StartsWith(bytes, 0x4F, 0x67, 0x67, 0x53)) return Kind("audio/ogg", ".ogg", "video/ogg", "application/ogg");
        if (StartsWith(bytes, 0x1A, 0x45, 0xDF, 0xA3)) return Kind("video/webm", ".webm", "audio/webm");
        if (At(bytes, 4, 0x66, 0x74, 0x79, 0x70) && bytes.Length >= 12)
        {
            var brand = System.Text.Encoding.ASCII.GetString(bytes, 8, 4);
            if (brand is "M4A " or "M4B ") return Kind("audio/mp4", ".m4a", "audio/x-m4a", "audio/m4a");
            if (brand == "qt  ") return Kind("video/quicktime", ".mov");
            return Kind("video/mp4", ".mp4", "audio/mp4", "audio/x-m4a");
        }
        return null;
    }

    private static bool At(byte[] bytes, int offset, params byte[] signature)
    {
        if (bytes.Length < offset + signature.Length) return false;
        for (var i = 0; i < signature.Length; i++)
            if (bytes[offset + i] != signature[i]) return false;
        return true;
    }

    private static UploadType? OfficeType(byte[] bytes)
    {
        try
        {
            using var zip = new System.IO.Compression.ZipArchive(new MemoryStream(bytes, writable: false));
            if (zip.Entries.Count > 5000) return null;
            var names = zip.Entries.Select(e => e.FullName.Replace('\\', '/')).ToHashSet(StringComparer.OrdinalIgnoreCase);
            if (!names.Contains("[Content_Types].xml") || names.Any(n => n.EndsWith("vbaProject.bin", StringComparison.OrdinalIgnoreCase)))
                return null;
            if (names.Contains("word/document.xml"))
                return Kind("application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx");
            if (names.Contains("ppt/presentation.xml"))
                return Kind("application/vnd.openxmlformats-officedocument.presentationml.presentation", ".pptx");
            return null;
        }
        catch (InvalidDataException) { return null; }
    }

    /// <summary>
    /// uploadFile(db, config, user, file): checks size and signature, stores the file as Quarantined,
    /// scans it and returns it only when it is Clean.
    /// </summary>
    public static async Task<Obj> UploadFile(Database db, AppConfig config, CurrentUser user, UploadedFile? file)
    {
        Errors.Ensure(
            file is not null && file.Size > 0 && file.Size <= 50_000_000,
            422, "FILE_SIZE", "Tệp cần có dung lượng từ 1 byte đến 50 MB.");
        var bytes = file!.Buffer;
        var detected = DetectType(bytes);
        Errors.Ensure(
            detected is not null && detected.Value.Accepts.Contains(file.MimeType),
            422, "FILE_TYPE",
            "Chỉ chấp nhận PNG, JPEG, PDF, DOCX, PPTX hoặc âm thanh/video MP3, WAV, M4A, MP4, WEBM, OGG đúng định dạng.");
        var type = detected!.Value.Mime;
        var extension = detected.Value.Extension;
        var id = Repository.NewId();
        var storageName = id + extension;
        var stem = Js.Re(@"\.[^.]*$").Replace(
            Js.Re(@"[\x00-\x1f\x7f]", "g").Replace(NodePath.Basename(file.OriginalName), ""), "", 1);
        if (stem.Length > 170) stem = stem[..170];
        if (stem.Length == 0) stem = "attachment";
        var original = stem + extension;
        var directory = StorageDirectory(config);
        Directory.CreateDirectory(directory);
        var path = Join(directory, storageName);
        var options = new FileStreamOptions
        {
            Mode = FileMode.CreateNew,
            Access = FileAccess.Write,
            Share = FileShare.ReadWrite | FileShare.Delete,
            Options = FileOptions.Asynchronous,
        };
        if (!OperatingSystem.IsWindows()) options.UnixCreateMode = UnixFileMode.UserRead | UnixFileMode.UserWrite;
        await using (var stream = new FileStream(path, options))
            await stream.WriteAsync(bytes);
        await db.Exec(
            "INSERT dbo.attachments(id,owner_id,original_name,mime,byte_size,storage_name,status) VALUES(@id,@owner,@name,@mime,@size,@storage,'Quarantined')",
            new
            {
                id,
                owner = user.Id,
                name = original,
                mime = type,
                size = file.Size,
                storage = storageName,
            });
        var scanner = await ScannerPath();
        Errors.Ensure(
            !string.IsNullOrEmpty(scanner),
            503, "SCANNER_UNAVAILABLE", "Tệp đang cách ly vì chưa có máy quét. Chưa thể tải hoặc đính kèm.");
        var clean = false;
        try
        {
            await RunScanner(scanner!, path);
            Access(path);
            clean = true;
        }
        catch { }
        await db.Exec("UPDATE dbo.attachments SET status=@status WHERE id=@id", new
        {
            id,
            status = clean ? "Clean" : "Rejected",
        });
        Errors.Ensure(
            clean,
            422, "FILE_REJECTED", "Tệp không vượt qua kiểm tra an toàn, hoặc máy quét không thể hoàn tất.");
        return new Obj
        {
            ["id"] = id,
            ["name"] = original,
            ["mime"] = type,
            ["size"] = file.Size,
            ["status"] = "Clean",
        };
    }

    /// <summary>
    /// bindAttachment(db, userId, id, type, targetId, tx): locks the caller's Clean file and binds it to one
    /// target; returns the row as it was before the update.
    /// </summary>
    public static async Task<Obj> BindAttachment(Database db, string userId, string id, string type, string targetId, Tx? tx = null)
    {
        var row = await db.One(
            "SELECT id,owner_id,status,target_type,target_id,mime FROM dbo.attachments WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
            new { id }, tx);
        Errors.Ensure(
            row is not null &&
            row.Str("owner_id")!.ToLowerInvariant() == userId.ToLowerInvariant() &&
            row.Str("status") == "Clean",
            422, "ATTACHMENT_INVALID", "Tệp đính kèm không hợp lệ hoặc chưa được quét an toàn.");
        Errors.Ensure(
            !row!.Truthy("target_id") ||
            (row.Str("target_id")!.ToLowerInvariant() == targetId.ToLowerInvariant() &&
             row.Str("target_type") == type),
            409, "ATTACHMENT_BOUND", "Tệp đã được gắn với nội dung khác.");
        await db.Exec(
            "UPDATE dbo.attachments SET target_type=@type,target_id=@targetId WHERE id=@id",
            new { id, type, targetId }, tx);
        return row;
    }

    /// <summary>
    /// attachmentAccess(db, user, id): the file row when the user owns it or may read the content it is
    /// bound to; otherwise 404 NOT_FOUND.
    /// </summary>
    public static async Task<Obj> AttachmentAccess(Database db, CurrentUser user, string id)
    {
        var row = await db.One(
            "SELECT id,owner_id AS ownerId,original_name AS name,mime,byte_size AS size,storage_name AS storageName,status,target_type AS targetType,target_id AS targetId FROM dbo.attachments WHERE id=@id",
            new { id });
        Errors.Ensure(row is not null, 404, "NOT_FOUND", "Không tìm thấy tệp.");
        if (row!.Str("ownerId")!.ToLowerInvariant() == user.Id.ToLowerInvariant()) return row;
        var allowed = false;
        var targetType = row.Str("targetType");
        var targetId = row.Str("targetId");
        if (targetType == "chat")
        {
            try
            {
                allowed =
                    (await GroupAccess.Check(db, user, targetId!, new GroupAccessOptions(MemberOnly: true)))
                    .Truthy("isMember") &&
                    await db.One(
                        "SELECT id FROM dbo.chat_messages WHERE group_id=@groupId AND attachment_id=@id AND recalled_at IS NULL",
                        new { groupId = targetId, id = row.Str("id") }) is not null;
            }
            catch { }
        }
        if (targetType == "evaluation")
            allowed = await db.One(
                "SELECT e.id FROM dbo.evaluation_requests e JOIN dbo.evaluation_attachments a ON a.request_id=e.id JOIN dbo.attachments f ON f.id=a.attachment_id WHERE e.id=@id AND a.attachment_id=@fileId AND ((e.student_id=@userId AND (f.owner_id=e.student_id OR EXISTS(SELECT 1 FROM dbo.evaluation_responses x WHERE x.request_id=e.id AND x.submitted_at IS NOT NULL))) OR (e.expert_id=@userId AND @expert=1 AND e.status<>'Draft'))",
                new
                {
                    id = targetId,
                    fileId = id,
                    userId = user.Id,
                    expert = user.Roles.Contains("expert"),
                }) is not null;
        if (targetType == "milestone")
        {
            var assigned = await db.Rows(
                "SELECT DISTINCT m.group_id AS groupId FROM dbo.milestone_materials mm JOIN dbo.group_milestones m ON m.id=mm.milestone_id WHERE mm.attachment_id=@id",
                new { id });
            foreach (var a in assigned)
            {
                try
                {
                    await GroupAccess.Check(db, user, a.Str("groupId")!);
                    allowed = true;
                    break;
                }
                catch { }
            }
        }
        if (targetType == "task")
        {
            var task = await db.One(
                "SELECT t.group_id,t.status FROM dbo.tasks t WHERE t.id=@id AND (EXISTS(SELECT 1 FROM dbo.task_attachments a WHERE a.task_id=t.id AND a.attachment_id=@fileId) OR EXISTS(SELECT 1 FROM dbo.task_submissions s JOIN dbo.task_submission_files sf ON sf.submission_id=s.id WHERE s.task_id=t.id AND sf.attachment_id=@fileId))",
                new { id = targetId, fileId = id });
            if (task is not null)
                try
                {
                    var group = await GroupAccess.Check(db, user, task.Str("group_id")!);
                    allowed = task.Str("status") != "Draft" || group.Truthy("isLeader");
                }
                catch { }
        }
        if (targetType == "user-avatar")
            allowed = await db.One(
                "SELECT p.user_id FROM dbo.user_profiles p JOIN dbo.users u ON u.id=p.user_id WHERE p.user_id=@id AND p.avatar_id=@fileId AND u.active=1 AND EXISTS(SELECT 1 FROM dbo.group_members mine JOIN dbo.group_members other ON other.group_id=mine.group_id WHERE mine.user_id=@userId AND other.user_id=p.user_id AND mine.active=1 AND other.active=1 AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=mine.course_id AND e.user_id=mine.user_id AND e.role='student' AND e.active=1) AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=other.course_id AND e.user_id=other.user_id AND e.role='student' AND e.active=1))",
                new { id = targetId, fileId = id, userId = user.Id }) is not null;
        if (targetType == "group-avatar")
            allowed = await db.One(
                "SELECT g.id FROM dbo.project_groups g JOIN dbo.group_members m ON m.group_id=g.id AND m.user_id=@userId AND m.active=1 JOIN dbo.enrollments e ON e.course_id=g.course_id AND e.user_id=@userId AND e.role='student' AND e.active=1 WHERE g.id=@id AND g.avatar_id=@fileId",
                new { id = targetId, fileId = id, userId = user.Id }) is not null;
        if (targetType == "avatar")
            allowed = await db.One(
                "SELECT p.user_id FROM dbo.expert_profiles p JOIN dbo.users u ON u.id=p.user_id JOIN dbo.user_roles r ON r.user_id=p.user_id AND r.role='expert' WHERE p.user_id=@id AND p.avatar_id=@fileId AND p.active=1 AND u.active=1",
                new { id = targetId, fileId = id }) is not null;
        if (targetType == "report")
        {
            var r = await db.One(
                "SELECT group_id FROM dbo.report_versions r JOIN dbo.report_attachments a ON a.report_id=r.id WHERE r.id=@id AND a.attachment_id=@fileId",
                new { id = targetId, fileId = id });
            if (r is not null)
            {
                try
                {
                    await GroupAccess.Check(db, user, r.Str("group_id")!);
                    allowed = true;
                }
                catch { }
            }
        }
        if (targetType == "evaluation" && !allowed && user.Roles.Contains("lecturer"))
            allowed = await db.One(
                "SELECT e.id FROM dbo.evaluation_requests e JOIN dbo.project_groups g ON g.id=e.group_id JOIN dbo.enrollments n ON n.course_id=g.course_id AND n.role='lecturer' AND n.active=1 JOIN dbo.evaluation_responses r ON r.request_id=e.id AND r.submitted_at IS NOT NULL JOIN dbo.evaluation_attachments a ON a.request_id=e.id WHERE e.id=@id AND a.attachment_id=@fileId AND n.user_id=@userId",
                new { id = targetId, fileId = id, userId = user.Id }) is not null;
        Errors.Ensure(allowed, 404, "NOT_FOUND", "Không tìm thấy tệp.");
        return row;
    }
}

/// <summary>The parts of node:path that the file module relies on (platform specific, like Node).</summary>
internal static class NodePath
{
    private static bool IsSeparator(char c) => c == '/' || (OperatingSystem.IsWindows() && c == '\\');

    /// <summary>path.basename(path)</summary>
    public static string Basename(string path)
    {
        var start = 0;
        var end = -1;
        var matchedSlash = true;
        // A drive letter prefix is not part of the name on Windows.
        if (OperatingSystem.IsWindows() && path.Length >= 2 && char.IsAsciiLetter(path[0]) && path[1] == ':')
            start = 2;
        for (var i = path.Length - 1; i >= start; --i)
        {
            if (IsSeparator(path[i]))
            {
                if (!matchedSlash)
                {
                    start = i + 1;
                    break;
                }
            }
            else if (end == -1)
            {
                matchedSlash = false;
                end = i + 1;
            }
        }
        return end == -1 ? "" : path[start..end];
    }

    /// <summary>path.extname(path): from the last dot of the base name ("" for none or a leading dot).</summary>
    public static string Extname(string path)
    {
        var name = Basename(path);
        var dot = name.LastIndexOf('.');
        if (dot <= 0 || name == "..") return "";
        return name[dot..];
    }
}
