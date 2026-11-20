import { uploadFile, bindAttachment } from "../src/files/service.js";
import { demoId } from "./data.js";
import { assertDemoTarget } from "./seed.js";

export function demoPdf() {
  const content =
    "BT /F1 20 Tf 50 780 Td (PROJECT DESIGN - DU LIEU MAU) Tj 0 -40 Td /F1 12 Tf (Tai lieu minh hoa giao dien va chuc nang dinh kem.) Tj 0 -24 Td (Khong phai bao cao nghien cuu hoac ket qua thuc te.) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " +
      Buffer.byteLength(content) +
      " >>\nstream\n" +
      content +
      "\nendstream",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const [i, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += i + 1 + " 0 obj\n" + object + "\nendobj\n";
  }
  const start = Buffer.byteLength(pdf);
  pdf += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  for (const offset of offsets.slice(1))
    pdf += String(offset).padStart(10, "0") + " 00000 n \n";
  pdf +=
    "trailer\n<< /Size " +
    (objects.length + 1) +
    " /Root 1 0 R >>\nstartxref\n" +
    start +
    "\n%%EOF\n";
  return Buffer.from(pdf);
}
export async function seedDemoFiles(db, config, manifest, log = () => {}) {
  const actual = await db.one("SELECT DB_NAME() AS name");
  assertDemoTarget({
    requested: manifest.database,
    actual: actual.name,
    allowDev: true,
    production: config.production,
  });
  const results = [];
  for (const file of manifest.files) {
    const existing = await db.one(
      "SELECT id,status FROM dbo.attachments WHERE owner_id=@owner AND target_type=@type AND target_id=@target AND original_name=@name AND status='Clean'",
      {
        owner: file.ownerId,
        type: file.targetType,
        target: file.targetId,
        name: file.name,
      },
    );
    if (existing) {
      results.push({
        name: file.name,
        status: "Clean",
        id: existing.id,
        created: false,
      });
      continue;
    }
    log("Đang tạo và quét tệp mẫu: " + file.name);
    try {
      const bytes = demoPdf();
      const saved = await uploadFile(
        db,
        config,
        { id: file.ownerId },
        {
          buffer: bytes,
          size: bytes.length,
          mimetype: "application/pdf",
          originalname: file.name,
        },
      );
      await db.transaction(async (tx) => {
        await bindAttachment(
          db,
          file.ownerId,
          saved.id,
          file.targetType,
          file.targetId,
          tx,
        );
        const table = {
          report: "report_attachments",
          task: "task_attachments",
          evaluation: "evaluation_attachments",
        }[file.targetType];
        if (table) {
          const column = {
            report: "report_id",
            task: "task_id",
            evaluation: "request_id",
          }[file.targetType];
          await db.exec(
            "INSERT dbo." +
              table +
              "(" +
              column +
              ",attachment_id) VALUES(@target,@file)",
            { target: file.targetId, file: saved.id },
            tx,
          );
        } else
          await db.exec(
            "INSERT dbo.chat_messages(group_id,sender_id,client_id,body,attachment_id) VALUES(@groupId,@userId,@command,N'Mẫu · Tài liệu đính kèm phục vụ thảo luận dự án.',@file)",
            {
              groupId: file.targetId,
              userId: file.ownerId,
              command: demoId("file-chat-message", manifest.namespace),
              file: saved.id,
            },
            tx,
          );
      });
      results.push({
        name: file.name,
        status: "Clean",
        id: saved.id,
        created: true,
      });
      log("Đã quét và gắn tệp mẫu: " + file.name);
    } catch (error) {
      results.push({
        name: file.name,
        status: "Unavailable",
        reason: error.code || "SCAN_OR_ATTACHMENT_FAILED",
      });
      log(
        "Tệp mẫu chưa sẵn sàng: " +
          file.name +
          " (" +
          (error.code || "SCAN_OR_ATTACHMENT_FAILED") +
          ")",
      );
    }
  }
  return results;
}
