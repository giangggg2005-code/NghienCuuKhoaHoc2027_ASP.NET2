import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ensure } from "../lib/errors.js";
import { assessCoverage, parseInterviewDialogue } from "./engine.js";
import { INTERVIEW_REQUIREMENTS } from "./requirements.js";

export const documentInput = z.object({
  title: z.string().trim().min(2).max(200),
  transcript: z.string().trim().min(10).max(30000),
}).strict();
export const revisionInput = z.object({
  version: z.number().int().positive(),
  acceptedAdditions: z.array(z.object({
    section: z.enum(["questions", "answers", "summary"]),
    text: z.string().trim().min(1).max(4000),
    sourceText: z.string().trim().min(1).max(8000),
  }).strict()).min(1).max(30),
}).strict();

export function contentTranscript(content) {
  // Preserve original labels and all supplied speech, including unclassified lines.
  if (typeof content.transcript === "string") return content.transcript;
  return [
    ...(content.questions ?? []).map((s) => `Câu hỏi: ${s}`),
    ...(content.answers ?? []).map((s) => `Trả lời: ${s}`),
    ...(content.summary ?? []).map((s) => `Tổng kết: ${s}`),
  ].join("\n");
}

export function interviewDocumentContent(transcript, metadata = {}) {
  return {
    ...parseInterviewDialogue(transcript),
    transcript,
    metadata,
    coverage: assessCoverage(transcript, INTERVIEW_REQUIREMENTS),
    acceptedAdditions: [],
    provider: "local",
    requiresReview: true,
  };
}

export function applyDocumentAdditions(previous, additions, metadata) {
  const content = {
    ...previous,
    metadata,
    questions: [...(previous.questions ?? [])],
    answers: [...(previous.answers ?? [])],
    summary: [...(previous.summary ?? [])],
    acceptedAdditions: additions.map((a) => ({ ...a, source: "user-supplied-transcript" })),
    provider: "local",
    requiresReview: true,
  };
  const labels = { questions: "Câu hỏi", answers: "Trả lời", summary: "Tổng kết" };
  let transcript = contentTranscript(previous);
  for (const addition of additions) {
    ensure(addition.sourceText.includes(addition.text), 422, "SOURCE_TEXT_MISMATCH",
      "Nội dung bổ sung phải trích nguyên văn từ nội dung trao đổi nguồn.");
    ensure(!content[addition.section].includes(addition.text), 422, "DUPLICATE_ADDITION",
      "Nội dung bổ sung đã có trong tài liệu.");
    content[addition.section].push(addition.text);
    transcript += `\n${labels[addition.section]}: ${addition.text}`;
  }
  ensure(transcript.length <= 60000, 422, "DOCUMENT_TOO_LARGE", "Nội dung tài liệu quá dài.");
  content.transcript = transcript;
  content.coverage = assessCoverage(transcript, INTERVIEW_REQUIREMENTS);
  return content;
}

export function documentResult(row) {
  const content = typeof row.contentJson === "string" ? JSON.parse(row.contentJson) : row.content;
  return {
    id: row.id,
    requestId: row.requestId,
    parentDocumentId: row.parentDocumentId ?? null,
    version: row.version,
    title: row.title,
    fileName: row.fileName,
    createdAt: row.createdAt,
    download: `/api/v1/ai/documents/${row.id}/download`,
    content,
    coverage: content?.coverage?.coverageScore ?? null,
    missing: (content?.coverage?.deviating ?? []).map((d) => d.label),
    provider: "local",
    requiresReview: true,
  };
}

export async function insertInterviewDocument(db, tx, { userId, requestId, title, content, parentDocumentId = null, version = 1 }) {
  // Lock the owner row before the daily quota query: creations and revisions share the quota.
  await db.one("SELECT id FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE id=@userId", { userId }, tx);
  const recent = await db.one(
    "SELECT COUNT(*) AS count FROM dbo.ai_documents WHERE user_id=@userId AND created_at>=CAST(CAST(SYSUTCDATETIME() AS date) AS datetime2)",
    { userId }, tx,
  );
  ensure(Number(recent?.count ?? 0) < 20, 429, "RATE_LIMIT", "Đã tạo nhiều tài liệu trong ngày. Vui lòng thử lại sau.");
  const id = randomUUID();
  const fileName = (title.replace(/[^\p{L}\p{N}\-_ ]/gu, "").trim().slice(0, 180) || "Phong-van") + ".docx";
  const row = await db.one(
    "INSERT dbo.ai_documents(id,user_id,request_id,title,file_name,content_json,parent_document_id,version) OUTPUT inserted.id,inserted.request_id AS requestId,inserted.parent_document_id AS parentDocumentId,inserted.version,inserted.title,inserted.file_name AS fileName,inserted.content_json AS contentJson,inserted.created_at AS createdAt VALUES(@id,@userId,@requestId,@title,@fileName,@content,@parentDocumentId,@version)",
    { id, userId, requestId, title, fileName, content: JSON.stringify(content), parentDocumentId, version }, tx,
  );
  return documentResult(row);
}

/** Same four sections are used for every download, including legacy documents. */
export function documentWordInput(doc, content) {
  const metadata = content.metadata ?? {};
  const coverage = content.coverage ?? assessCoverage(contentTranscript(content), INTERVIEW_REQUIREMENTS);
  return {
    title: doc.title,
    sections: [
      { title: "1. Thông tin buổi phỏng vấn", paragraphs: [
        `Yêu cầu: ${doc.requestId ?? metadata.requestId ?? "Chưa ghi nhận"}`,
        `Hình thức: ${metadata.mode ?? "Chưa ghi nhận"}`,
        `Nhóm: ${metadata.groupName ?? "Chưa ghi nhận"}`,
        `Người gửi: ${metadata.studentName ?? "Chưa ghi nhận"}`,
        `Chuyên gia: ${metadata.expertName ?? "Chưa ghi nhận"}`,
        `Phiên bản: ${doc.version ?? 1}`,
        `Tài liệu trước: ${doc.parentDocumentId ?? "Không có"}`,
      ] },
      { title: "2. Tổng kết", paragraphs: content.summary?.length ? content.summary : ["Chưa có tổng kết trong nội dung nguồn."] },
      { title: "3. Nội dung trao đổi", paragraphs: contentTranscript(content).split(/\r?\n/).filter(Boolean) },
      { title: "4. Nhận xét và đối chiếu", paragraphs: [
        coverage.summary,
        ...coverage.requirements.map((r) => `${r.label}: ${r.coverage}/100 — ${r.coverage >= 40 ? "đã có nội dung" : "cần bổ sung"}`),
        "Đối chiếu từ khóa cục bộ; không chấm điểm, không xác minh lời nói hoặc nội dung video.",
      ] },
    ],
  };
}
