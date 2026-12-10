// Generates parity vectors for the collaboration core services from the Node.js sources.
// Run from the repository root:  node backend-dotnet/tests/fixtures/generate-collaboration-vectors.mjs
// No database is used: SQL-backed functions run against an in-memory fake that only records calls.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as queries from "../../../backend/src/collaboration/task-queries.js";
import * as chat from "../../../backend/src/collaboration/chat-service.js";
import * as tasks from "../../../backend/src/collaboration/task-service.js";
import * as service from "../../../backend/src/collaboration/service.js";

const id = (n) => "3f2b8c1e-9a4d-4e6f-8b7a-" + String(n).padStart(12, "0");
const chars = (...codes) => String.fromCharCode(...codes);
const safe = (schema, input) => {
  const r = schema.safeParse(input);
  return { input, ok: r.success, data: r.success ? r.data : null };
};

// ---- endOfLocalDay -------------------------------------------------------------------------
const unitTestCases = [
  ["2026-11-19T12:00:00Z", "Asia/Ho_Chi_Minh"],
  ["2026-11-19T17:00:00Z", "Asia/Ho_Chi_Minh"],
  ["2026-03-08T05:00:00Z", "America/New_York"],
  ["2026-11-01T04:00:00Z", "America/New_York"],
  ["2026-11-19T12:00:00Z", "Asia/Kathmandu"],
  ["2026-09-05T15:00:00Z", "America/Santiago"],
];
// America/Havana is left out on purpose: .NET on Windows reads the registry zones, and the Windows data for
// Cuba (one daylight period spanning 2026-03 to 2027-11) disagrees with the IANA rules that Node uses.
const zones = [
  "Asia/Ho_Chi_Minh", "asia/ho_chi_minh", "Asia/Saigon", "Asia/Bangkok", "UTC", "GMT", "Etc/UTC", "Etc/GMT-7", "Etc/GMT+5",
  "+07:00", "-0800", "+01", "-03:30", "+05:45", "America/New_York", "US/Eastern", "America/Chicago", "America/Los_Angeles",
  "America/Phoenix", "America/Santiago", "America/Sao_Paulo", "America/St_Johns", "America/Mexico_City",
  "Europe/London", "Europe/Berlin", "Europe/Paris", "Europe/Moscow", "Europe/Istanbul", "Asia/Tokyo", "Asia/Seoul",
  "Asia/Shanghai", "Asia/Singapore", "Asia/Kolkata", "Asia/Kathmandu", "Asia/Dubai", "Asia/Tehran", "Asia/Jerusalem",
  "Australia/Sydney", "Australia/Adelaide", "Australia/Lord_Howe", "Australia/Perth", "Pacific/Auckland", "Pacific/Chatham",
  "Pacific/Honolulu", "Pacific/Kiritimati", "Africa/Cairo", "Africa/Johannesburg", "Africa/Lagos", "Atlantic/Azores",
];
const instants = [];
for (let day = 0; day < 430; day += 17)
  instants.push(new Date(Date.UTC(2026, 0, 1 + day, (day * 7) % 24, (day * 13) % 60, day % 60, (day * 37) % 1000)));
for (const iso of [
  "2026-03-07T12:00:00.000Z", "2026-03-08T06:59:59.999Z", "2026-03-28T23:30:00.000Z", "2026-03-29T00:59:59.999Z",
  "2026-04-04T13:00:00.000Z", "2026-04-05T02:00:00.000Z", "2026-09-05T03:59:59.999Z", "2026-09-05T15:00:00.000Z",
  "2026-10-03T14:00:00.000Z", "2026-10-24T22:00:00.000Z", "2026-10-25T00:30:00.000Z", "2026-10-31T16:59:59.999Z",
  "2026-10-31T17:00:00.000Z", "2026-11-01T04:00:00.000Z", "2026-12-31T16:59:59.999Z", "2026-12-31T17:00:00.000Z",
  "2027-01-01T00:00:00.000Z", "2024-02-28T17:00:00.000Z", "2024-02-29T16:59:59.999Z",
])
  instants.push(new Date(iso));
const endOfLocalDay = [
  ...unitTestCases.map(([now, zone]) => ({ now: new Date(now).toISOString(), zone, end: queries.endOfLocalDay(new Date(now), zone).toISOString(), unitTest: true })),
  ...zones.flatMap((zone) => instants.map((now) => ({ now: now.toISOString(), zone, end: queries.endOfLocalDay(now, zone).toISOString() }))),
];

// ---- schemas -------------------------------------------------------------------------------
const zoneNames = [
  "Asia/Ho_Chi_Minh", "asia/ho_chi_minh", "ASIA/HO_CHI_MINH", "Asia/Saigon", "UTC", "utc", "GMT", "Etc/UTC", "Etc/GMT-7", "Etc/GMT+5",
  "EST", "US/Eastern", "America/New_York", "Europe/London", "+07:00", "-0800", "+01", "+7", "+07:00:00", "+24:00", "+07:60", "-00:00",
  "+0700 ", " UTC", "SE Asia Standard Time", "Eastern Standard Time", "UTC+7", "GMT+7", "UTC+12", "Z", "", "invalid/zone", "Asia/Hanoi",
  "x".repeat(101), "Asia/Ho_Chi_Minh\n",
];
const start = "2026-11-15T17:00:00Z";
const calendarInputs = [
  {}, { start, end: start }, { start, end: "2026-11-14T17:00:00Z" }, { start, end: "2026-11-25T17:00:00Z" },
  { start, end: "2026-11-22T17:00:00" }, { start, end: "2026-11-22T17:00:00Z" }, { start, end: "2026-11-23T17:00:00Z" },
  { start, end: "2026-11-23T17:00:00.001Z" }, { start, end: "2026-11-24T00:00:00+07:00" }, { start, end: "2026-11-24T00:00:01+07:00" },
  { start: "2026-11-15T17:00:00.0001Z", end: "2026-11-15T17:00:00.0009Z" }, { start: "2026-11-15T17:00:00.0009Z", end: "2026-11-15T17:00:00.0010Z" },
  { start: "2026-11-15T17:00:00.9999Z", end: "2026-11-23T17:00:00.999Z" }, { start: "2026-11-15T17:00:00.9999Z", end: "2026-11-23T17:00:01Z" },
  { start: "0000-01-01T00:00:00Z", end: "0000-01-02T00:00:00Z" }, { start: "0099-12-31T23:00:00-05:30", end: "0100-01-03T00:00:00+14:00" },
  { start: "2024-02-28T12:00:00Z", end: "2024-03-07T12:00:00Z" }, { start: "2023-02-28T12:00:00Z", end: "2023-03-08T12:00:01Z" },
  { start: "9999-12-25T00:00:00Z", end: "9999-12-31T23:59:59.999Z" }, { start, end: "2026-11-16T17:00:00Z", extra: "1" },
  { start: 1, end: 2 }, { start, end: ["2026-11-16T17:00:00Z"] }, [], null,
];
const myTaskInputs = [
  {}, { status: "Completed" }, { filter: "anything" }, { status: ["Completed"] }, { timeZone: "invalid/zone" },
  { courseId: id(1), status: "InProgress", filter: "due-today", timeZone: "America/New_York", page: "2" },
  { courseId: "not-a-uuid" }, { status: "Draft" }, { filter: "completed", timeZone: "+07:00" }, { timeZone: "" },
  { timeZone: "x".repeat(101) }, { timeZone: "asia/ho_chi_minh" }, { filter: "incomplete", status: "Cancelled" }, { courseId: id(2).toUpperCase() },
];

const task = (over = {}) => ({ commandId: id(10), title: "  Viết báo cáo tuần 3  ", dueAt: "2026-12-20T10:00:00+07:00", ...over });
const taskInputs = [
  task(), task({ workload: 2.5 }), task({ workload: "0" }), task({ workload: "0.0001" }), task({ workload: "12345678901" }),
  task({ workload: "1.23456" }), task({ workload: null }), task({ workload: [3] }), task({ workload: true }), task({ workload: " 2" }),
  task({ workload: 1e21 }), task({ workload: "2\n" }), task({ title: "a" }), task({ title: " a " }), task({ title: "x".repeat(201) }),
  task({ description: "Mô tả · chi tiết – …", expectedOutput: "Bản nháp", milestoneId: id(11), priority: "Urgent", startsAt: "2026-12-01T00:00:00Z",
    assigneeIds: [id(22), id(21)], attachmentIds: [id(32), id(31)], asDraft: true, decisionId: id(40) }),
  task({ priority: "urgent" }), task({ dueAt: "2026-12-20T10:00:00" }), task({ dueAt: undefined }), task({ startsAt: null, milestoneId: null, decisionId: null }),
  task({ assigneeIds: Array.from({ length: 201 }, (_, i) => id(1000 + i)) }), task({ attachmentIds: Array.from({ length: 11 }, (_, i) => id(2000 + i)) }),
  task({ assigneeIds: [id(21), id(21)] }), task({ unknown: 1 }), task({ asDraft: "true" }), task({ commandId: "x" }), null, [], "text",
];

// ---- commandHash ---------------------------------------------------------------------------
const hashValues = [
  {}, [], "", "abc", 0, -0, 1.5, 1e21, 1e-7, 123456789012, 0.1 + 0.2, true, null, [1, "2", [3, null], { a: undefined, b: null }],
  { title: "Tiếng Việt có dấu · – …", note: "quote \" backslash \\ slash / tab\t newline\n" },
  { emoji: chars(0xd83d, 0xde00) + " ok", lone: "x" + chars(0xd800) + "y" + chars(0xdc00), bmp: chars(0xe000, 0xfffd, 0x3000) },
  { control: chars(0, 1, 8, 9, 10, 11, 12, 13, 0x1f, 0x7f, 0x80, 0x85, 0xa0, 0xad), separators: chars(0x2028, 0x2029, 0x200b, 0xfeff, 0x202f) },
  { html: "<script>&'+`</script>", key: { nested: [true, false, { deep: "x" }] } },
  { pollId: id(50), body: "Nội dung góp ý" },
  [{ commandId: id(60), title: "Kế hoạch", workload: "1", assigneeIds: [id(61)], asDraft: false, dueAt: "2026-12-20T03:00:00.000Z" }],
];
const commandHash = hashValues.map((value) => ({ json: JSON.stringify(value), hash: tasks.commandHash(value) }));

// ---- fake database -------------------------------------------------------------------------
const stop = new Error("stop");
function fakeDb(answer, capture) {
  const db = {
    async exec(sql, params = {}) {
      capture?.(sql, params);
      return { recordset: [], rowsAffected: [1] };
    },
    async rows(sql, params = {}) {
      const value = answer(sql, params);
      return value === undefined ? [] : Array.isArray(value) ? value : [value];
    },
    async one(sql, params = {}) {
      return (await db.rows(sql, params))[0];
    },
    async transaction(work) {
      return work({});
    },
  };
  return db;
}
const groupId = id(70), userId = id(71);
const user = { id: userId, roles: ["student"] };
const groupAnswers = (sql) => {
  if (/FROM dbo\.project_groups (WITH\(UPDLOCK,HOLDLOCK\) )?WHERE id=@id$/.test(sql) && /course_id AS courseId/.test(sql))
    return { id: groupId, courseId: id(72), status: "Active", name: "Nhóm 1" };
  if (/FROM dbo\.group_members WHERE group_id=@id AND user_id=@userId$/.test(sql)) return { isLeader: true, active: true, courseEndMember: false };
  if (/FROM dbo\.enrollments .*role='student'/.test(sql)) return { user_id: userId };
  if (/FROM dbo\.enrollments .*role='lecturer'/.test(sql)) return undefined;
  if (/^SELECT active,ends_at,deleted_at,SYSUTCDATETIME\(\) AS now FROM dbo\.courses/.test(sql))
    return { active: true, ends_at: null, deleted_at: null, now: new Date("2026-12-01T00:00:00Z") };
  return null;
};

// insertTask: capture the idempotency digest and the INSERT parameters.
const digestInputs = [
  { input: tasks.taskInput.parse(task({ assigneeIds: [id(22), id(21), id(23)], attachmentIds: [id(32), id(31)], description: chars(0xd83d, 0xde00) + " emoji" })), decisionId: null },
  { input: tasks.taskInput.parse(task({ assigneeIds: [id(21)], decisionId: id(40), startsAt: "2026-12-01T08:30:00.1239+07:00", workload: 2.5 })), decisionId: null },
  { input: tasks.taskInput.parse(task({ assigneeIds: [id(21)], decisionId: id(40), milestoneId: id(11) })), decisionId: id(41) },
  { input: tasks.taskInput.parse(task({ asDraft: true })), decisionId: undefined },
  { input: JSON.parse(JSON.stringify(tasks.taskInput.parse(task({ assigneeIds: [id(29), id(21)], asDraft: false })))), decisionId: id(42) },
];
const insertTask = [];
for (const { input, decisionId } of digestInputs) {
  let captured = null;
  const db = fakeDb(
    (sql) => {
      const group = groupAnswers(sql);
      if (group !== null) return group;
      if (/^SELECT c\.starts_at,c\.ends_at FROM dbo\.courses c JOIN/.test(sql)) return { starts_at: null, ends_at: null };
      if (/FROM dbo\.group_milestones/.test(sql)) return { id: id(11), starts_at: new Date(0), due_at: new Date("2099-01-01T00:00:00Z") };
      if (/FROM dbo\.tasks WITH\(UPDLOCK,HOLDLOCK\) WHERE group_id=@groupId AND command_id=@commandId/.test(sql)) return undefined;
      if (/^SELECT user_id FROM dbo\.group_members WHERE group_id=@groupId AND user_id=@userId AND active=1/.test(sql)) return { user_id: userId };
      if (/FROM dbo\.group_decisions/.test(sql)) return { id: id(40) };
      throw new Error("Unexpected query: " + sql);
    },
    (sql, params) => {
      if (!sql.startsWith("INSERT dbo.tasks(")) return;
      captured = params;
      throw stop;
    },
  );
  try {
    await tasks.insertTask(db, {}, user, groupId, input, decisionId);
  } catch (error) {
    if (error !== stop) throw error;
  }
  insertTask.push({
    input,
    decisionId: decisionId ?? null,
    digest: captured.digest,
    linked: captured.decisionId ?? null,
    status: captured.status,
    startsAt: captured.startsAt ? captured.startsAt.toISOString() : null,
    dueAt: captured.dueAt.toISOString(),
  });
}

// closePoll: capture the stored snapshot for different tallies.
const tallies = [
  { ballots: 0, votes: [0, 0, 0] }, { ballots: 3, votes: [1, 2, 0] }, { ballots: 3, votes: [1, 1, 1] }, { ballots: 7, votes: [3, 3, 5, 0] },
  { ballots: 6, votes: [2, 2] }, { ballots: 1, votes: [1] }, { ballots: 9, votes: [] }, { ballots: 3, votes: [0, 0] },
];
const closePoll = [];
for (const [index, tally] of tallies.entries()) {
  const pollId = id(80 + index);
  const now = new Date(Date.UTC(2026, 11, 4, 3, 5, 9, 7 + index));
  const options = tally.votes.map((votes, i) => ({ id: id(900 + index * 10 + i), label: "Phương án " + (i + 1) + (i ? "" : " \"A\" · " + chars(0xd83d, 0xde00)), position: i, votes }));
  let stored = null;
  const db = fakeDb(
    (sql) => {
      if (sql === "SELECT group_id FROM dbo.polls WHERE id=@id") return { group_id: groupId };
      if (/^SELECT id FROM dbo\.project_groups WITH\(UPDLOCK,HOLDLOCK\) WHERE id=@groupId/.test(sql)) return { id: groupId };
      if (/^SELECT \*,SYSUTCDATETIME\(\) AS now FROM dbo\.polls/.test(sql))
        return { id: pollId, group_id: groupId, kind: "General", status: "Open", closes_at: new Date(now.getTime() - 1000), now };
      if (/^SELECT o\.id,o\.label,o\.position,COUNT\(v\.ballot_id\) AS votes/.test(sql)) return options;
      if (/^SELECT COUNT\(\*\) AS count FROM dbo\.poll_ballots/.test(sql)) return { count: tally.ballots };
      if (/^SELECT candidate_id,topic_id FROM dbo\.poll_options/.test(sql)) return { candidate_id: null, topic_id: null };
      throw new Error("Unexpected query: " + sql);
    },
    (sql, params) => {
      if (sql.startsWith("UPDATE dbo.polls SET status='Closed'")) stored = params;
    },
  );
  const result = await service.closePoll(db, pollId);
  closePoll.push({ now: now.toISOString(), ballots: tally.ballots, options, snapshot: stored.snapshot, result: JSON.stringify(result), reason: stored.reason });
}

// enrichMessages: bigint ids arrive as strings from the driver.
const messageRows = [
  { id: "101", groupId, senderId: userId, body: "Xin chào", replyToId: null, version: 1 },
  { id: "102", groupId, senderId: userId, body: "Trả lời", replyToId: "101", version: 2 },
  { id: "9007199254740993", groupId, senderId: userId, body: "Lớn", replyToId: "9007199254740992", version: 1 },
];
const reactionRows = [
  { messageId: "101", reaction: "like", count: 2, mine: 1 }, { messageId: "101", reaction: "heart", count: 1, mine: 0 },
  { messageId: "102", reaction: "like", count: 1, mine: 0 }, { messageId: "999", reaction: "like", count: 5, mine: 1 },
];
const mentionRows = [{ messageId: "102", userId: id(21) }, { messageId: "102", userId: id(22) }, { messageId: "101", userId: id(23) }];
const enrichCalls = [];
const enrichDb = fakeDb((sql, params) => {
  enrichCalls.push({ sql, params });
  return sql.includes("dbo.chat_reactions") ? reactionRows : mentionRows;
});
const enriched = await chat.enrichMessages(enrichDb, userId, messageRows, {});

const out = {
  generatedFrom: "backend/src/collaboration/{task-queries,chat-service,task-service,service}.js on Node " + process.version + " (ICU " + process.versions.icu + ", tz " + process.versions.tz + ")",
  endOfLocalDay,
  timeZones: zoneNames.map((value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return { value, ok: true };
    } catch {
      return { value, ok: false };
    }
  }),
  calendarQuery: calendarInputs.map((input) => ({ input: input ?? null, ok: queries.calendarQuery.safeParse(input).success })),
  myTaskQuery: myTaskInputs.map((input) => safe(queries.myTaskQuery, input)),
  taskInput: taskInputs.map((input) => {
    const r = safe(tasks.taskInput, input);
    return { input: JSON.stringify(input) ?? null, ok: r.ok, data: r.ok ? JSON.stringify(r.data) : null };
  }),
  messageId: ["1", "0", "-1", "1.5", "abc", "", " 12 ", "9007199254740991", "9007199254740992", "1e3", null, true, 7].map((value) => safe(chat.messageId, value)),
  commandHash,
  insertTask,
  closePoll,
  enrichMessages: {
    rows: messageRows, reactions: reactionRows, mentions: mentionRows, result: JSON.stringify(enriched),
    sql: enrichCalls.map((c) => c.sql), parameterNames: Object.keys(enrichCalls[0].params),
  },
  constants: {
    messageSelect: chat.messageSelect,
    clearedFilter: chat.clearedFilter,
    myTaskScope: queries.myTaskScope,
    myTaskCourseScope: queries.myTaskCourseScope,
    myTaskFrom: queries.myTaskFrom,
    myTaskSelect: queries.myTaskSelect,
  },
};
const target = fileURLToPath(new URL("../ProjectDesign.Api.Tests/Fixtures/collaboration-vectors.json", import.meta.url));
writeFileSync(target, JSON.stringify(out, null, 1) + "\n");
console.log("Wrote " + target + " (" + endOfLocalDay.length + " endOfLocalDay cases)");
