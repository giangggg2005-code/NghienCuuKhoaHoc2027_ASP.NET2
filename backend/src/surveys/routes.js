import { listingInput } from "../lib/list-query.js";
import { Router } from "express";
import { z } from "zod";
import { randomUUID, randomBytes } from "node:crypto";
import {
  surveyAccess,
  questionsFor,
  saveSurvey,
  surveyInput,
  submitSurvey,
} from "./service.js";
import { getUser, paging, like, audit } from "../lib/repository.js";
import { ensure } from "../lib/errors.js";
import { rateLimit } from "../auth/session.js";
const idSchema = z.uuid();
const csvCell = (value) => {
  const s = String(value ?? "");
  return (
    '"' + (/^[=+@\-\t\r]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"'
  );
};
const csv = (rows) =>
  "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
function period(query) {
  const parse = (value) => {
    if (!value) return null;
    const date = new Date(String(value));
    ensure(
      !Number.isNaN(date.getTime()),
      422,
      "DATE_FILTER",
      "Khoảng thời gian không hợp lệ.",
    );
    return date;
  };
  const from = parse(query.from),
    to = parse(query.to);
  ensure(
    !from || !to || from <= to,
    422,
    "DATE_FILTER",
    "Khoảng thời gian không hợp lệ.",
  );
  return {
    from,
    to,
    status: query.status === "Excluded" ? "Excluded" : "Received",
  };
}
const responseWhere =
  "r.survey_id=@id AND r.status=@status AND (@from IS NULL OR r.created_at>=@from) AND (@to IS NULL OR r.created_at<=@to)";
async function statistics(db, user, id, query) {
  return db.transaction(async (tx) => {
    const survey = await surveyAccess(db, user, id, false, tx),
      params = { id, ...period(query) };
    const totals = await db.one(
      "SELECT COUNT(*) AS count,COUNT(DISTINCT respondent_id) AS known,COUNT(CASE WHEN respondent_id IS NULL THEN 1 END) AS unknown FROM dbo.survey_responses r WHERE " +
        responseWhere,
      params,
      tx,
    );
    const questions = await questionsFor(db, id, tx),
      privacyMinimum = 5;
    const details = [];
    for (const q of questions) {
      const count = await db.one(
        "SELECT COUNT(*) AS count FROM dbo.survey_answers a JOIN dbo.survey_responses r ON r.id=a.response_id WHERE a.question_id=@qid AND " +
          responseWhere,
        { ...params, qid: q.id },
        tx,
      );
      let buckets = [];
      if (["single", "multiple", "rating", "yesno", "date"].includes(q.type)) {
        const select =
          q.type === "multiple"
            ? "SELECT j.value AS value,COUNT(*) AS count FROM dbo.survey_answers a JOIN dbo.survey_responses r ON r.id=a.response_id CROSS APPLY OPENJSON(a.value_json,'$.value') j WHERE a.question_id=@qid AND " +
              responseWhere +
              " GROUP BY j.value"
            : "SELECT JSON_VALUE(a.value_json,'$.value') AS value,COUNT(*) AS count FROM dbo.survey_answers a JOIN dbo.survey_responses r ON r.id=a.response_id WHERE a.question_id=@qid AND " +
              responseWhere +
              " GROUP BY JSON_VALUE(a.value_json,'$.value')";
        const values = await db.rows(select, { ...params, qid: q.id }, tx);
        const choices =
          q.type === "single" || q.type === "multiple"
            ? q.options.map((o) => ({ value: o.id, label: o.label }))
            : q.type === "rating"
              ? Array.from({ length: q.max - q.min + 1 }, (_, i) => ({
                  value: String(q.min + i),
                  label: String(q.min + i),
                }))
              : q.type === "yesno"
                ? [
                    { value: "true", label: "Có" },
                    { value: "false", label: "Không" },
                  ]
                : values.map((v) => ({ value: v.value, label: v.value }));
        buckets = choices.map((choice) => ({
          ...choice,
          count:
            values.find(
              (v) =>
                String(v.value).toLowerCase() ===
                String(choice.value).toLowerCase(),
            )?.count ?? 0,
        }));
      }
      const protectedData = Boolean(
        survey.anonymous &&
        (count.count < privacyMinimum ||
          buckets.some((b) => b.count > 0 && b.count < privacyMinimum)),
      );
      details.push({
        id: q.id,
        prompt: q.prompt,
        type: q.type,
        answered: protectedData ? null : count.count,
        protected: protectedData,
        buckets: protectedData ? [] : buckets,
      });
    }
    const daily = await db.rows(
      "SELECT CONVERT(varchar(10),r.created_at,23) AS date,COUNT(*) AS count FROM dbo.survey_responses r WHERE " +
        responseWhere +
        " GROUP BY CONVERT(varchar(10),r.created_at,23) ORDER BY date",
      params,
      tx,
    );
    const trendProtected = Boolean(
      survey.anonymous && daily.some((v) => v.count < privacyMinimum),
    );
    return {
      survey: {
        id: survey.id,
        title: survey.title,
        anonymous: survey.anonymous,
        status: survey.status,
      },
      responseCount: totals.count,
      participants: survey.anonymous || totals.unknown ? null : totals.known,
      responseRate:
        survey.accessMode === "Authenticated" &&
        survey.duplicatePolicy === "Account" &&
        survey.audienceSize
          ? totals.count / survey.audienceSize
          : null,
      privacyMinimum,
      questions: details,
      trend: trendProtected ? [] : daily,
      trendProtected,
    };
  });
}
export function surveyRoutes(db, config) {
  const r = Router();
  r.get("/surveys/overview", async (req, res) => {
    const row = await db.one(
      "SELECT COUNT(*) AS total,SUM(CASE WHEN status='Open' AND (closes_at IS NULL OR closes_at>SYSUTCDATETIME()) THEN 1 ELSE 0 END) AS active,SUM(CASE WHEN status='Closed' OR closes_at<=SYSUTCDATETIME() THEN 1 ELSE 0 END) AS completed FROM dbo.surveys WHERE owner_id=@userId AND deleted_at IS NULL",
      { userId: req.user.id },
    );
    const count = await db.one(
      "SELECT COUNT(*) AS count FROM dbo.survey_responses r JOIN dbo.surveys s ON s.id=r.survey_id WHERE s.owner_id=@userId AND s.deleted_at IS NULL AND r.status='Received'",
      { userId: req.user.id },
    );
    res.json({
      surveys: row.total,
      active: row.active ?? 0,
      completed: row.completed ?? 0,
      responses: count.count,
    });
  });
  r.get("/surveys", async (req, res) => {
    const q = listingInput({
      status: z.enum(["Draft", "Open", "Paused", "Closed"]).optional(),
      groupId: z.uuid().optional(),
      anonymity: z.enum(["anonymous", "identified"]).optional(),
      sort: z
        .enum(["newest", "oldest", "name-asc", "name-desc"])
        .default("newest"),
    }).parse(req.query);
    const p = paging(q),
      params = {
        userId: req.user.id,
        search: like(q.search),
        state: q.status || null,
        groupId: q.groupId || null,
        anonymous: q.anonymity ? q.anonymity === "anonymous" : null,
        from: q.from || null,
        to: q.to || null,
        ...p,
      };
    const where =
      " WHERE s.owner_id=@userId AND s.deleted_at IS NULL AND s.title LIKE @search AND (@state IS NULL OR s.status=@state) AND (@groupId IS NULL OR s.group_id=@groupId) AND (@anonymous IS NULL OR s.anonymous=@anonymous) AND (@from IS NULL OR s.created_at>=@from) AND (@to IS NULL OR s.created_at<@to)";
    const order = {
      newest: "s.created_at DESC,s.id",
      oldest: "s.created_at ASC,s.id",
      "name-asc": "s.title ASC,s.id",
      "name-desc": "s.title DESC,s.id",
    }[q.sort];
    const items = await db.rows(
      "SELECT s.id,s.title,s.status,s.anonymous,s.public_slug AS publicSlug,s.created_at AS createdAt,s.closes_at AS closesAt,(SELECT COUNT(*) FROM dbo.survey_responses r WHERE r.survey_id=s.id AND r.status='Received') AS responseCount FROM dbo.surveys s" +
        where +
        " ORDER BY " +
        order +
        " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
      params,
    );
    const count = await db.one(
      "SELECT COUNT(*) AS total FROM dbo.surveys s" + where,
      params,
    );
    res.json({ items, total: count.total, ...p });
  });
  r.post("/surveys", async (req, res) => {
    const id = await saveSurvey(
      db,
      req.user,
      null,
      surveyInput.parse(req.body),
    );
    res.status(201).json({ id });
  });
  r.get("/surveys/:id", async (req, res) => {
    const id = idSchema.parse(req.params.id),
      survey = await surveyAccess(db, req.user, id);
    res.json({ ...survey, questions: await questionsFor(db, id) });
  });
  r.patch("/surveys/:id", async (req, res) => {
    const id = idSchema.parse(req.params.id);
    await saveSurvey(db, req.user, id, surveyInput.parse(req.body));
    res.json({ id });
  });
  r.post("/surveys/:id/clone", async (req, res) => {
    const id = idSchema.parse(req.params.id),
      survey = await surveyAccess(db, req.user, id),
      questions = await questionsFor(db, id),
      mapping = new Map(questions.map((q) => [q.id, randomUUID()])),
      optionMapping = new Map(
        questions.flatMap((q) => q.options.map((o) => [o.id, randomUUID()])),
      );
    const input = surveyInput.parse({
      title: survey.title.slice(0, 190) + " (bản sao)",
      description: survey.description,
      audience: survey.audience,
      groupId: survey.groupId,
      anonymous: survey.anonymous,
      accessMode: survey.accessMode,
      duplicatePolicy: survey.duplicatePolicy,
      audienceSize: survey.audienceSize,
      questions: questions.map((q) => ({
        id: mapping.get(q.id),
        prompt: q.prompt,
        description: q.description,
        type: q.type,
        required: q.required,
        min: q.min,
        max: q.max,
        condition: q.condition
          ? {
              ...q.condition,
              questionId: mapping.get(q.condition.questionId),
              value: optionMapping.get(q.condition.value) ?? q.condition.value,
            }
          : null,
        options: q.options.map((o) => ({
          id: optionMapping.get(o.id),
          label: o.label,
        })),
      })),
    });
    const newId = await saveSurvey(db, req.user, null, input);
    res.status(201).json({ id: newId });
  });
  r.post("/surveys/:id/transition", async (req, res) => {
    const id = idSchema.parse(req.params.id),
      input = z
        .object({ action: z.enum(["publish", "pause", "resume", "close"]) })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const survey = await surveyAccess(db, req.user, id, true, tx);
      const state = {
        publish: "Open",
        pause: "Paused",
        resume: "Open",
        close: "Closed",
      }[input.action];
      const allowed = {
        publish: ["Draft"],
        pause: ["Open"],
        resume: ["Paused"],
        close: ["Open", "Paused"],
      }[input.action];
      ensure(
        allowed.includes(survey.status),
        409,
        "SURVEY_STATE",
        "Trạng thái khảo sát không cho phép thao tác này.",
      );
      if (input.action === "publish" || input.action === "resume") {
        const now = (await db.one("SELECT SYSUTCDATETIME() AS now", {}, tx))
          .now;
        ensure(
          survey.closesAt && survey.closesAt > now,
          422,
          "SURVEY_DEADLINE",
          "Cần thiết lập hạn kết thúc trong tương lai.",
        );
        ensure(
          (await questionsFor(db, id, tx)).length > 0,
          422,
          "SURVEY_QUESTIONS",
          "Cần ít nhất một câu hỏi để phát hành.",
        );
      }
      await db.exec(
        "UPDATE dbo.surveys SET status=@state,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
        { id, state },
        tx,
      );
      await audit(db, tx, req.user.id, "survey." + input.action, "survey", id);
    });
    res.json({ ok: true });
  });
  r.delete("/surveys/:id", async (req, res) => {
    const id = idSchema.parse(req.params.id);
    await db.transaction(async (tx) => {
      await surveyAccess(db, req.user, id, true, tx);
      await db.exec(
        "UPDATE dbo.surveys SET deleted_at=SYSUTCDATETIME(),status='Closed' WHERE id=@id",
        { id },
        tx,
      );
      await audit(db, tx, req.user.id, "survey.delete", "survey", id);
    });
    res.status(204).end();
  });
  r.get("/surveys/:id/statistics", async (req, res) =>
    res.json(
      await statistics(db, req.user, idSchema.parse(req.params.id), req.query),
    ),
  );
  r.get("/surveys/:id/responses", async (req, res) => {
    const id = idSchema.parse(req.params.id),
      survey = await surveyAccess(db, req.user, id);
    ensure(
      !survey.anonymous,
      403,
      "ANONYMOUS_AGGREGATE_ONLY",
      "Khảo sát ẩn danh chỉ cung cấp thống kê tổng hợp.",
    );
    const p = paging(req.query),
      params = {
        id,
        ...period(req.query),
        search: like(req.query.search),
        ...p,
      };
    const where =
      responseWhere +
      " AND EXISTS(SELECT 1 FROM dbo.survey_answers a WHERE a.response_id=r.id AND a.value_json LIKE @search)";
    const items = await db.rows(
      "SELECT r.id,r.created_at AS createdAt,r.status,u.display_name AS respondentName FROM dbo.survey_responses r LEFT JOIN dbo.users u ON u.id=r.respondent_id WHERE " +
        where +
        " ORDER BY r.created_at DESC OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
      params,
    );
    for (const item of items)
      item.answers = await db.rows(
        "SELECT a.question_id AS questionId,q.prompt,a.value_json AS valueJson FROM dbo.survey_answers a JOIN dbo.survey_questions q ON q.id=a.question_id WHERE a.response_id=@rid ORDER BY q.position",
        { rid: item.id },
      );
    const total = await db.one(
      "SELECT COUNT(*) AS count FROM dbo.survey_responses r WHERE " + where,
      params,
    );
    res.json({
      items: items.map((item) => ({
        ...item,
        answers: item.answers.map(({ valueJson, ...a }) => ({
          ...a,
          value: JSON.parse(valueJson).value,
        })),
      })),
      total: total.count,
      ...p,
    });
  });
  r.get("/surveys/:id/responses/:responseId", async (req, res) => {
    const id = idSchema.parse(req.params.id),
      responseId = idSchema.parse(req.params.responseId),
      survey = await surveyAccess(db, req.user, id);
    ensure(
      !survey.anonymous,
      403,
      "ANONYMOUS_AGGREGATE_ONLY",
      "Khảo sát ẩn danh chỉ cung cấp thống kê tổng hợp.",
    );
    const response = await db.one(
      "SELECT id,status,created_at AS createdAt FROM dbo.survey_responses WHERE id=@responseId AND survey_id=@id",
      { id, responseId },
    );
    ensure(response, 404, "NOT_FOUND", "Không tìm thấy phản hồi.");
    const answers = await db.rows(
      "SELECT a.question_id AS questionId,q.prompt,a.value_json AS valueJson FROM dbo.survey_answers a JOIN dbo.survey_questions q ON q.id=a.question_id WHERE a.response_id=@responseId ORDER BY q.position",
      { responseId },
    );
    res.json({
      ...response,
      answers: answers.map(({ valueJson, ...a }) => ({
        ...a,
        value: JSON.parse(valueJson).value,
      })),
    });
  });
  r.patch("/surveys/:id/responses/:responseId", async (req, res) => {
    const id = idSchema.parse(req.params.id),
      responseId = idSchema.parse(req.params.responseId),
      input = z
        .object({
          status: z.enum(["Received", "Excluded"]),
          reason: z.string().trim().min(3).max(1000),
        })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const survey = await surveyAccess(db, req.user, id, true, tx);
      ensure(
        !survey.anonymous,
        403,
        "ANONYMOUS_AGGREGATE_ONLY",
        "Không thao tác trên từng phản hồi ẩn danh.",
      );
      await db.exec(
        "UPDATE dbo.survey_responses SET status=@status WHERE id=@responseId AND survey_id=@id",
        { id, responseId, status: input.status },
        tx,
      );
      await audit(db, tx, req.user.id, "survey.response-status", "survey", id, {
        status: input.status,
        reason: input.reason,
      });
    });
    res.json({ ok: true });
  });
  r.get("/surveys/:id/export", async (req, res) => {
    const id = idSchema.parse(req.params.id),
      survey = await surveyAccess(db, req.user, id);
    let rows;
    if (req.query.mode === "responses") {
      ensure(
        !survey.anonymous,
        403,
        "ANONYMOUS_AGGREGATE_ONLY",
        "Khảo sát ẩn danh chỉ xuất thống kê tổng hợp.",
      );
      const answers = await db.rows(
        "SELECT r.id,r.created_at AS date,q.prompt,a.value_json AS valueJson FROM dbo.survey_responses r JOIN dbo.survey_answers a ON a.response_id=r.id JOIN dbo.survey_questions q ON q.id=a.question_id WHERE " +
          responseWhere +
          " ORDER BY r.created_at,q.position",
        { id, ...period(req.query) },
      );
      rows = [
        ["Phản hồi", "Thời điểm UTC", "Câu hỏi", "Trả lời"],
        ...answers.map((a) => [
          a.id,
          a.date.toISOString(),
          a.prompt,
          JSON.stringify(JSON.parse(a.valueJson).value),
        ]),
      ];
    } else {
      const report = await statistics(db, req.user, id, req.query);
      rows = [
        ["Khảo sát", survey.title],
        ["Tổng phản hồi", report.responseCount],
        ["Câu hỏi", "Phương án", "Số lượt chọn"],
      ];
      for (const q of report.questions) {
        if (q.protected)
          rows.push([q.prompt, "Dữ liệu chi tiết được bảo vệ", ""]);
        else if (!q.buckets.length)
          rows.push([q.prompt, "Số câu trả lời", q.answered]);
        else for (const b of q.buckets) rows.push([q.prompt, b.label, b.count]);
      }
    }
    res
      .set("Content-Type", "text/csv; charset=utf-8")
      .set(
        "Content-Disposition",
        'attachment; filename="survey-' + id + '.csv"',
      )
      .send(csv(rows));
  });
  return r;
}
export function publicSurveyRoutes(db, config) {
  const r = Router();
  const load = async (slug) => {
    const s = await db.one(
      "SELECT id,title,description,audience,anonymous,access_mode AS accessMode,status,opens_at AS opensAt,closes_at AS closesAt,duplicate_policy AS duplicatePolicy,SYSUTCDATETIME() AS now FROM dbo.surveys WHERE public_slug=@slug AND deleted_at IS NULL",
      { slug },
    );
    ensure(s, 404, "NOT_FOUND", "Không tìm thấy khảo sát.");
    ensure(
      s.status === "Open",
      410,
      "SURVEY_CLOSED",
      "Khảo sát đã đóng hoặc đang tạm dừng.",
    );
    ensure(
      (!s.opensAt || s.opensAt <= s.now) && (!s.closesAt || s.closesAt > s.now),
      410,
      "SURVEY_EXPIRED",
      "Khảo sát chưa mở hoặc đã hết hạn.",
    );
    return s;
  };
  r.use((req, res, next) => {
    const match = (req.headers.cookie ?? "").match(
      /(?:^|;\s*)pd.respondent=([A-Za-z0-9_-]{43})(?:;|$)/,
    );
    res.locals.browserId = match?.[1] ?? randomBytes(32).toString("base64url");
    if (!match)
      res.cookie("pd.respondent", res.locals.browserId, {
        httpOnly: true,
        secure: config.production,
        sameSite: "lax",
        path: "/api/v1/public-surveys",
        maxAge: 365 * 24 * 3600000,
      });
    res.set("Cache-Control", "no-store");
    next();
  });
  r.get("/:slug", async (req, res) => {
    const slug = z
        .string()
        .regex(/^[A-Za-z0-9_-]{32}$/)
        .parse(req.params.slug),
      survey = await load(slug);
    const user = req.session?.userId
      ? await getUser(db, req.session.userId)
      : null;
    if (survey.accessMode === "Authenticated")
      ensure(user, 401, "UNAUTHENTICATED", "Khảo sát này yêu cầu đăng nhập.");
    const { now, status, duplicatePolicy, ...visible } = survey;
    res.json({
      ...visible,
      duplicatePolicy,
      questions: await questionsFor(db, survey.id),
    });
  });
  r.post(
    "/:slug/responses",
    rateLimit({ limit: 200, windowMs: 60000 }),
    async (req, res) => {
      const origin = req.get("Origin");
      ensure(
        !origin || config.allowedOrigins?.includes(origin),
        403,
        "ORIGIN",
        "Nguồn gửi phản hồi không hợp lệ.",
      );
      const slug = z
          .string()
          .regex(/^[A-Za-z0-9_-]{32}$/)
          .parse(req.params.slug),
        survey = await load(slug);
      const input = z
        .object({
          submissionId: z.uuid(),
          answers: z.record(
            z.string(),
            z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]),
          ),
          consent: z.literal(true),
        })
        .strict()
        .parse(req.body);
      const user = req.session?.userId
        ? await getUser(db, req.session.userId)
        : null;
      await submitSurvey(
        db,
        config,
        survey,
        user,
        res.locals.browserId,
        input.submissionId,
        input.answers,
      );
      res
        .status(201)
        .json({ accepted: true, message: "Đã ghi nhận phản hồi." });
    },
  );
  return r;
}
