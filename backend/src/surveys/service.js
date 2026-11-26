import { z } from "zod";
import { randomUUID, randomBytes, createHmac } from "node:crypto";
import { ensure } from "../lib/errors.js";
import { groupAccess } from "../groups/access.js";
import { audit } from "../lib/repository.js";

const option = z
  .object({ id: z.uuid().optional(), label: z.string().trim().min(1).max(500) })
  .strict();
const condition = z
  .object({
    questionId: z.uuid(),
    value: z.union([z.string(), z.number(), z.boolean()]),
  })
  .strict();
const question = z
  .object({
    id: z.uuid().optional(),
    prompt: z.string().trim().min(1).max(1000),
    description: z.string().max(1000).default(""),
    type: z.enum([
      "short",
      "long",
      "single",
      "multiple",
      "rating",
      "yesno",
      "date",
    ]),
    required: z.boolean().default(false),
    options: z.array(option).max(30).default([]),
    min: z.number().int().min(0).max(100).default(1),
    max: z.number().int().min(1).max(100).default(5),
    condition: condition.nullable().default(null),
  })
  .strict();
export const surveyInput = z
  .object({
    title: z.string().trim().min(2).max(200),
    description: z.string().max(4000).default(""),
    audience: z.string().max(300).default(""),
    groupId: z.uuid().nullable().default(null),
    anonymous: z.boolean().default(true),
    accessMode: z.enum(["Public", "Authenticated"]).default("Public"),
    duplicatePolicy: z
      .enum(["Browser", "Account", "Unlimited"])
      .default("Browser"),
    opensAt: z.iso.datetime({ offset: true }).nullable().default(null),
    closesAt: z.iso.datetime({ offset: true }).nullable().default(null),
    audienceSize: z.number().int().positive().nullable().default(null),
    questions: z.array(question).max(50).default([]),
  })
  .strict();
export async function surveyAccess(db, user, id, write = false, tx) {
  const row = await db.one(
    "SELECT id,owner_id AS ownerId,group_id AS groupId,title,description,audience,status,access_mode AS accessMode,anonymous,duplicate_policy AS duplicatePolicy,public_slug AS publicSlug,opens_at AS opensAt,closes_at AS closesAt,audience_size AS audienceSize,version,created_at AS createdAt FROM dbo.surveys " +
      (tx ? "WITH(UPDLOCK,HOLDLOCK) " : "") +
      "WHERE id=@id AND deleted_at IS NULL",
    { id },
    tx,
  );
  ensure(row, 404, "NOT_FOUND", "Không tìm thấy khảo sát.");
  const owner = row.ownerId.toLowerCase() === user.id.toLowerCase();
  let teacher = false;
  if (!owner && row.groupId) {
    try {
      teacher = (await groupAccess(db, user, row.groupId, {}, tx)).isTeacher;
    } catch {}
  }
  ensure(
    owner || (!write && teacher),
    404,
    "NOT_FOUND",
    "Không tìm thấy khảo sát.",
  );
  return { ...row, isOwner: owner };
}
export async function questionsFor(db, surveyId, tx) {
  const questions = await db.rows(
    "SELECT id,prompt,description,type,required,min_value AS min,max_value AS max,condition_json AS conditionJson,position FROM dbo.survey_questions WHERE survey_id=@surveyId ORDER BY position",
    { surveyId },
    tx,
  );
  const options = await db.rows(
    "SELECT o.id,o.question_id AS questionId,o.label,o.position FROM dbo.survey_options o JOIN dbo.survey_questions q ON q.id=o.question_id WHERE q.survey_id=@surveyId ORDER BY o.position",
    { surveyId },
    tx,
  );
  return questions.map(({ conditionJson, ...q }) => ({
    ...q,
    condition: conditionJson ? JSON.parse(conditionJson) : null,
    options: options
      .filter((o) => o.questionId.toLowerCase() === q.id.toLowerCase())
      .map(({ questionId, ...o }) => o),
  }));
}
export async function saveSurvey(db, user, id, input) {
  return db.transaction(async (tx) => {
    if (input.groupId)
      await groupAccess(
        db,
        user,
        input.groupId,
        { memberOnly: true, write: true, activity: "surveys" },
        tx,
      );
    if (id) {
      const survey = await surveyAccess(db, user, id, true, tx);
      ensure(
        survey.status === "Draft",
        409,
        "SURVEY_LOCKED",
        "Nội dung khảo sát đã phát hành không thể chỉnh sửa. Hãy nhân bản.",
      );
    } else id = randomUUID();
    const previous = new Set();
    const questions = input.questions.map((q, position) => {
      const key = q.id ?? randomUUID();
      ensure(
        !previous.has(key),
        422,
        "QUESTION_DUPLICATE",
        "Mã câu hỏi bị trùng.",
      );
      if (q.condition)
        ensure(
          previous.has(q.condition.questionId),
          422,
          "QUESTION_CONDITION",
          "Điều kiện phải tham chiếu câu hỏi đứng trước.",
        );
      previous.add(key);
      if (["single", "multiple"].includes(q.type))
        ensure(
          q.options.length >= 2,
          422,
          "QUESTION_OPTIONS",
          "Câu hỏi lựa chọn cần ít nhất hai phương án.",
        );
      if (q.type === "rating")
        ensure(
          q.max > q.min,
          422,
          "QUESTION_SCALE",
          "Giá trị cuối thang phải lớn hơn giá trị đầu.",
        );
      return { ...q, id: key, position };
    });
    if (input.opensAt && input.closesAt)
      ensure(
        new Date(input.closesAt) > new Date(input.opensAt),
        422,
        "SURVEY_DATES",
        "Thời gian kết thúc phải sau thời gian bắt đầu.",
      );
    ensure(
      input.duplicatePolicy !== "Account" ||
        input.accessMode === "Authenticated",
      422,
      "SURVEY_DUPLICATE_POLICY",
      "Giới hạn theo tài khoản cần yêu cầu đăng nhập.",
    );
    const params = {
      id,
      ownerId: user.id,
      ...input,
      opensAt: input.opensAt ? new Date(input.opensAt) : null,
      closesAt: input.closesAt ? new Date(input.closesAt) : null,
    };
    const existing = await db.one(
      "SELECT id FROM dbo.surveys WHERE id=@id",
      { id },
      tx,
    );
    if (existing) {
      await db.exec(
        "UPDATE dbo.surveys SET title=@title,description=@description,audience=@audience,group_id=@groupId,anonymous=@anonymous,access_mode=@accessMode,duplicate_policy=@duplicatePolicy,opens_at=@opensAt,closes_at=@closesAt,audience_size=@audienceSize,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
        params,
        tx,
      );
      await db.exec(
        "DELETE o FROM dbo.survey_options o JOIN dbo.survey_questions q ON q.id=o.question_id WHERE q.survey_id=@id;DELETE dbo.survey_questions WHERE survey_id=@id",
        { id },
        tx,
      );
    } else
      await db.exec(
        "INSERT dbo.surveys(id,owner_id,group_id,title,description,audience,anonymous,access_mode,duplicate_policy,public_slug,opens_at,closes_at,audience_size) VALUES(@id,@ownerId,@groupId,@title,@description,@audience,@anonymous,@accessMode,@duplicatePolicy,@slug,@opensAt,@closesAt,@audienceSize)",
        { ...params, slug: randomBytes(24).toString("base64url") },
        tx,
      );
    for (const q of questions) {
      await db.exec(
        "INSERT dbo.survey_questions(id,survey_id,position,prompt,description,type,required,min_value,max_value,condition_json) VALUES(@qid,@id,@position,@prompt,@description,@type,@required,@min,@max,@condition)",
        {
          id,
          qid: q.id,
          position: q.position,
          prompt: q.prompt,
          description: q.description,
          type: q.type,
          required: q.required,
          min: q.min,
          max: q.max,
          condition: q.condition ? JSON.stringify(q.condition) : null,
        },
        tx,
      );
      for (const [position, o] of q.options.entries())
        await db.exec(
          "INSERT dbo.survey_options(id,question_id,label,position) VALUES(@oid,@qid,@label,@position)",
          { oid: o.id ?? randomUUID(), qid: q.id, label: o.label, position },
          tx,
        );
    }
    await audit(
      db,
      tx,
      user.id,
      existing ? "survey.update" : "survey.create",
      "survey",
      id,
    );
    return id;
  });
}
export function normalizeAnswers(questions, answers) {
  const known = new Set(questions.map((q) => q.id.toLowerCase())),
    normalized = {};
  for (const key of Object.keys(answers))
    ensure(
      known.has(key.toLowerCase()),
      422,
      "ANSWER_QUESTION",
      "Câu trả lời chứa câu hỏi không thuộc khảo sát.",
    );
  for (const q of questions) {
    const visible =
      !q.condition ||
      JSON.stringify(normalized[q.condition.questionId]) ===
        JSON.stringify(q.condition.value) ||
      (Array.isArray(normalized[q.condition.questionId]) &&
        normalized[q.condition.questionId].includes(q.condition.value));
    if (!visible) continue;
    let value =
      answers[q.id] ??
      answers[q.id.toLowerCase()] ??
      answers[q.id.toUpperCase()];
    const empty =
      value === undefined ||
      value === null ||
      (typeof value === "string" && !value.trim()) ||
      (Array.isArray(value) && !value.length);
    ensure(
      !q.required || !empty,
      422,
      "ANSWER_REQUIRED",
      "Bạn cần trả lời đầy đủ các câu hỏi bắt buộc.",
    );
    if (empty) continue;
    if (q.type === "short" || q.type === "long") {
      ensure(
        typeof value === "string" &&
          value.trim().length <= (q.type === "short" ? 500 : 4000),
        422,
        "ANSWER_TEXT",
        "Nội dung trả lời không hợp lệ.",
      );
      value = value.trim();
    }
    if (q.type === "single") {
      ensure(
        typeof value === "string" &&
          q.options.some((o) => o.id.toLowerCase() === value.toLowerCase()),
        422,
        "ANSWER_OPTION",
        "Phương án trả lời không hợp lệ.",
      );
      value = value.toLowerCase();
    }
    if (q.type === "multiple") {
      ensure(
        Array.isArray(value) &&
          value.every(
            (v) =>
              typeof v === "string" &&
              q.options.some((o) => o.id.toLowerCase() === v.toLowerCase()),
          ) &&
          new Set(value.map((v) => v.toLowerCase())).size === value.length,
        422,
        "ANSWER_OPTIONS",
        "Các phương án trả lời không hợp lệ.",
      );
      value = value.map((v) => v.toLowerCase());
    }
    if (q.type === "rating")
      ensure(
        Number.isInteger(value) && value >= q.min && value <= q.max,
        422,
        "ANSWER_SCALE",
        "Giá trị đánh giá nằm ngoài thang cho phép.",
      );
    if (q.type === "yesno")
      ensure(
        typeof value === "boolean",
        422,
        "ANSWER_BOOLEAN",
        "Vui lòng chọn Có hoặc Không.",
      );
    if (q.type === "date") {
      ensure(
        typeof value === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(value) &&
          !Number.isNaN(Date.parse(value + "T00:00:00Z")) &&
          new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value,
        422,
        "ANSWER_DATE",
        "Ngày trả lời không hợp lệ.",
      );
    }
    normalized[q.id] = value;
  }
  return normalized;
}
export async function submitSurvey(
  db,
  config,
  survey,
  user,
  browserId,
  submissionId,
  answers,
) {
  return db.transaction(async (tx) => {
    const current = await db.one(
      "SELECT *,SYSUTCDATETIME() AS server_now FROM dbo.surveys WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
      { id: survey.id },
      tx,
    );
    ensure(
      current && current.status === "Open",
      410,
      "SURVEY_CLOSED",
      "Khảo sát đã đóng hoặc đang tạm dừng.",
    );
    ensure(
      (!current.opens_at || current.opens_at <= current.server_now) &&
        (!current.closes_at || current.closes_at > current.server_now),
      410,
      "SURVEY_EXPIRED",
      "Khảo sát chưa mở hoặc đã hết hạn.",
    );
    if (current.access_mode === "Authenticated")
      ensure(user, 401, "UNAUTHENTICATED", "Khảo sát này yêu cầu đăng nhập.");
    const normalized = normalizeAnswers(
      await questionsFor(db, current.id, tx),
      answers,
    );
    const subject =
      current.duplicate_policy === "Account"
        ? "account:" + user?.id
        : current.duplicate_policy === "Browser"
          ? "browser:" + browserId
          : "request:" + submissionId;
    const hmac = (value) =>
      createHmac("sha256", config.surveySecret).update(value).digest("hex");
    const key = hmac(current.id + ":" + subject),
      digest = hmac(JSON.stringify(normalized));
    const old = await db.one(
      "SELECT request_hash FROM dbo.survey_submission_keys WHERE survey_id=@id AND key_hash=@key",
      { id: current.id, key },
      tx,
    );
    if (old) {
      ensure(
        old.request_hash === digest,
        409,
        "ALREADY_SUBMITTED",
        "Bạn đã gửi phản hồi cho khảo sát này.",
      );
      return;
    }
    const responseId = randomUUID();
    await db.exec(
      "INSERT dbo.survey_submission_keys(survey_id,key_hash,request_hash) VALUES(@id,@key,@digest)",
      { id: current.id, key, digest },
      tx,
    );
    await db.exec(
      "INSERT dbo.survey_responses(id,survey_id,anonymous,respondent_id) VALUES(@responseId,@id,@anonymous,@userId)",
      {
        responseId,
        id: current.id,
        anonymous: current.anonymous,
        userId: current.anonymous ? null : (user?.id ?? null),
      },
      tx,
    );
    for (const [questionId, value] of Object.entries(normalized))
      await db.exec(
        "INSERT dbo.survey_answers(response_id,survey_id,question_id,value_json) VALUES(@responseId,@id,@questionId,@value)",
        {
          responseId,
          id: current.id,
          questionId,
          value: JSON.stringify({ value }),
        },
        tx,
      );
  });
}
