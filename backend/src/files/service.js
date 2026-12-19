import { mkdir, writeFile, readdir, access } from "node:fs/promises";
import { join, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ensure } from "../lib/errors.js";
import { groupAccess } from "../groups/access.js";
const run = promisify(execFile);
export const storageDirectory = (config) =>
  resolve(
    config.storageRoot ||
      fileURLToPath(new URL("../../storage/", import.meta.url)),
  );
export async function scannerPath() {
  if (process.env.FILE_SCANNER_PATH?.trim()) {
    await access(process.env.FILE_SCANNER_PATH);
    return process.env.FILE_SCANNER_PATH;
  }
  if (process.platform !== "win32") return null;
  const root = "C:/ProgramData/Microsoft/Windows Defender/Platform";
  for (const version of (await readdir(root).catch(() => []))
    .sort()
    .reverse()) {
    const path = join(root, version, "MpCmdRun.exe");
    try {
      await access(path);
      return path;
    } catch {}
  }  return null;
}
/**
 * Chạy máy quét tệp.
 *
 * Mặc định dùng MpCmdRun.exe của Windows Defender. Khi quản trị viên cấu
 * hình FILE_SCANNER_PATH trỏ tới một chương trình Node (chỉ dùng cho môi
 * trường dev khi Defender bị vô hiệu hóa), chạy chương trình đó với cùng
 * tham số. Mọi lỗi đều khiến tệp bị từ chối.
 */
async function runScanner(scanner, path) {
  const args = ["-Scan", "-ScanType", "3", "-File", path, "-DisableRemediation"];
  if (scanner.endsWith(".js") || scanner.endsWith(".mjs"))
    return run(process.execPath, [scanner, ...args], {
      timeout: 60000,
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    });
  return run(scanner, args, {
    timeout: 60000,
    windowsHide: true,
    maxBuffer: 1024 * 1024,
  });
}

/**
 * Nhận diện định dạng tệp dựa trên chữ ký nhị phân.
 * Chỉ PNG, JPEG, PDF và video webm/mp4 được phép lưu trữ.
 */
function detectType(bytes, mimetype) {
  if (
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return { type: "image/png", extension: ".png" };
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    return { type: "image/jpeg", extension: ".jpg" };
  if (bytes.subarray(0, 5).toString() === "%PDF-")
    return { type: "application/pdf", extension: ".pdf" };
  if (
    bytes.subarray(0, 4).toString("latin1") === "ftyp" &&
    bytes[4] === 0x69 &&
    bytes[5] === 0x73 // isom/mp4
  )
    return { type: "video/mp4", extension: ".mp4" };
  // EBML: WebM và Matroska đều dùng chữ ký 0x1A45DFA3.
  if (bytes.length >= 4 && bytes.readUInt32BE(0) === 0x1a45dfa3)
    return { type: "video/webm", extension: ".webm" };
  return { type: null, extension: null, mimetype };
}

export async function uploadFile(db, config, user, file) {
  ensure(
    file && file.size > 0 && file.size <= 50_000_000,
    422,
    "FILE_SIZE",
    "Tệp cần có dung lượng từ 1 byte đến 50 MB.",
  );
  const bytes = file.buffer;
  const detected = detectType(bytes, file.mimetype);
  ensure(
    detected.type && file.mimetype === detected.type,
    422,
    "FILE_TYPE",
    "Chỉ chấp nhận PNG, JPEG, PDF và video MP4 hoặc WebM đúng định dạng.",
  );
  const id = randomUUID(),
    storageName = id + detected.extension;
  const stem =
    basename(file.originalname)
      .replace(/[\x00-\x1f\x7f]/g, "")
      .replace(/\.[^.]*$/, "")
      .slice(0, 170) || "attachment";
  const original = stem + detected.extension;
  const directory = storageDirectory(config);
  await mkdir(directory, { recursive: true });
  const path = join(directory, storageName);
  await writeFile(path, bytes, { flag: "wx", mode: 0o600 });
  await db.exec(
    "INSERT dbo.attachments(id,owner_id,original_name,mime,byte_size,storage_name,status) VALUES(@id,@owner,@name,@mime,@size,@storage,'Quarantined')",
    {
      id,
      owner: user.id,
      name: original,
      mime: detected.type,
      size: file.size,
      storage: storageName,
    },
  );
  const scanner = await scannerPath();
  ensure(
    scanner,
    503,
    "SCANNER_UNAVAILABLE",
    "Tệp đang cách ly vì chưa có máy quét. Chưa thể tải hoặc đính kèm.",
  );
  let clean = false;
  try {
    await runScanner(scanner, path);
    await access(path);
    clean = true;
  } catch {}
  await db.exec("UPDATE dbo.attachments SET status=@status WHERE id=@id", {
    id,
    status: clean ? "Clean" : "Rejected",
  });
  ensure(
    clean,
    422,
    "FILE_REJECTED",
    "Tệp không vượt qua kiểm tra an toàn, hoặc máy quét không thể hoàn tất.",
  );
  return {
    id,
    name: original,
    mime: detected.type,
    size: file.size,
    status: "Clean",
  };
}
export async function bindAttachment(db, userId, id, type, targetId, tx) {
  const row = await db.one(
    "SELECT id,owner_id,status,target_type,target_id,mime FROM dbo.attachments WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
    { id },
    tx,
  );
  ensure(
    row &&
      row.owner_id.toLowerCase() === userId.toLowerCase() &&
      row.status === "Clean",
    422,
    "ATTACHMENT_INVALID",
    "Tệp đính kèm không hợp lệ hoặc chưa được quét an toàn.",
  );
  ensure(
    !row.target_id ||
      (row.target_id.toLowerCase() === targetId.toLowerCase() &&
        row.target_type === type),
    409,
    "ATTACHMENT_BOUND",
    "Tệp đã được gắn với nội dung khác.",
  );
  await db.exec(
    "UPDATE dbo.attachments SET target_type=@type,target_id=@targetId WHERE id=@id",
    { id, type, targetId },
    tx,
  );
  return row;
}
export async function attachmentAccess(db, user, id) {
  const row = await db.one(
    "SELECT id,owner_id AS ownerId,original_name AS name,mime,byte_size AS size,storage_name AS storageName,status,target_type AS targetType,target_id AS targetId FROM dbo.attachments WHERE id=@id",
    { id },
  );
  ensure(row, 404, "NOT_FOUND", "Không tìm thấy tệp.");
  if (row.ownerId.toLowerCase() === user.id.toLowerCase()) return row;
  let allowed = false;
  if (row.targetType === "chat") {
    try {
      allowed =
        (await groupAccess(db, user, row.targetId, { memberOnly: true }))
          .isMember &&
        Boolean(
          await db.one(
            "SELECT id FROM dbo.chat_messages WHERE group_id=@groupId AND attachment_id=@id AND recalled_at IS NULL",
            { groupId: row.targetId, id: row.id },
          ),
        );
    } catch {}
  }
  if (row.targetType === "evaluation")
    allowed = Boolean(
      await db.one(
        "SELECT e.id FROM dbo.evaluation_requests e JOIN dbo.evaluation_attachments a ON a.request_id=e.id JOIN dbo.attachments f ON f.id=a.attachment_id WHERE e.id=@id AND a.attachment_id=@fileId AND ((e.student_id=@userId AND (f.owner_id=e.student_id OR EXISTS(SELECT 1 FROM dbo.evaluation_responses x WHERE x.request_id=e.id AND x.submitted_at IS NOT NULL))) OR (e.expert_id=@userId AND @expert=1 AND e.status<>\'Draft\'))",
        {
          id: row.targetId,
          fileId: id,
          userId: user.id,
          expert: user.roles.includes("expert"),
        },
      ),
    );
  if (row.targetType === "milestone") {
    const assigned = await db.rows(
      "SELECT DISTINCT m.group_id AS groupId FROM dbo.milestone_materials mm JOIN dbo.group_milestones m ON m.id=mm.milestone_id WHERE mm.attachment_id=@id",
      { id },
    );
    for (const a of assigned) {
      try {
        await groupAccess(db, user, a.groupId);
        allowed = true;
        break;
      } catch {}
    }
  }
  if (row.targetType === "task") {
    const task = await db.one(
      "SELECT t.group_id,t.status FROM dbo.tasks t WHERE t.id=@id AND (EXISTS(SELECT 1 FROM dbo.task_attachments a WHERE a.task_id=t.id AND a.attachment_id=@fileId) OR EXISTS(SELECT 1 FROM dbo.task_submissions s JOIN dbo.task_submission_files sf ON sf.submission_id=s.id WHERE s.task_id=t.id AND sf.attachment_id=@fileId))",
      { id: row.targetId, fileId: id },
    );
    if (task)
      try {
        const group = await groupAccess(db, user, task.group_id);
        allowed = task.status !== "Draft" || group.isLeader;
      } catch {}
  }
  if (row.targetType === "user-avatar")
    allowed = Boolean(
      await db.one(
        "SELECT p.user_id FROM dbo.user_profiles p JOIN dbo.users u ON u.id=p.user_id WHERE p.user_id=@id AND p.avatar_id=@fileId AND u.active=1 AND EXISTS(SELECT 1 FROM dbo.group_members mine JOIN dbo.group_members other ON other.group_id=mine.group_id WHERE mine.user_id=@userId AND other.user_id=p.user_id AND mine.active=1 AND other.active=1 AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=mine.course_id AND e.user_id=mine.user_id AND e.role=\'student\' AND e.active=1) AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=other.course_id AND e.user_id=other.user_id AND e.role=\'student\' AND e.active=1))",
        { id: row.targetId, fileId: id, userId: user.id },
      ),
    );
  if (row.targetType === "group-avatar")
    allowed = Boolean(
      await db.one(
        "SELECT g.id FROM dbo.project_groups g JOIN dbo.group_members m ON m.group_id=g.id AND m.user_id=@userId AND m.active=1 JOIN dbo.enrollments e ON e.course_id=g.course_id AND e.user_id=@userId AND e.role='student' AND e.active=1 WHERE g.id=@id AND g.avatar_id=@fileId",
        { id: row.targetId, fileId: id, userId: user.id },
      ),
    );
  if (row.targetType === "avatar")
    allowed = Boolean(
      await db.one(
        "SELECT p.user_id FROM dbo.expert_profiles p JOIN dbo.users u ON u.id=p.user_id JOIN dbo.user_roles r ON r.user_id=p.user_id AND r.role='expert' WHERE p.user_id=@id AND p.avatar_id=@fileId AND p.active=1 AND u.active=1",
        { id: row.targetId, fileId: id },
      ),
    );
  if (row.targetType === "report") {
    const r = await db.one(
      "SELECT group_id FROM dbo.report_versions r JOIN dbo.report_attachments a ON a.report_id=r.id WHERE r.id=@id AND a.attachment_id=@fileId",
      { id: row.targetId, fileId: id },
    );
    if (r) {
      try {
        await groupAccess(db, user, r.group_id);
        allowed = true;
      } catch {}
    }
  }
  if (
    row.targetType === "evaluation" &&
    !allowed &&
    user.roles.includes("lecturer")
  )
    allowed = Boolean(
      await db.one(
        "SELECT e.id FROM dbo.evaluation_requests e JOIN dbo.project_groups g ON g.id=e.group_id JOIN dbo.enrollments n ON n.course_id=g.course_id AND n.role=\'lecturer\' AND n.active=1 JOIN dbo.evaluation_responses r ON r.request_id=e.id AND r.submitted_at IS NOT NULL JOIN dbo.evaluation_attachments a ON a.request_id=e.id WHERE e.id=@id AND a.attachment_id=@fileId AND n.user_id=@userId",
        { id: row.targetId, fileId: id, userId: user.id },
      ),
    );
  ensure(allowed, 404, "NOT_FOUND", "Không tìm thấy tệp.");
  return row;
}
