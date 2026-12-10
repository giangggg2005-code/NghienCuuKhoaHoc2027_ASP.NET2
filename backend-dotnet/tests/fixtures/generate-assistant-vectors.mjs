// Generates parity vectors for the local "AI" assistants (pure functions) from the Node.js sources
// so the C# ports (Collaboration/PollIntents, PollAssistant, ChecklistAssistant, ProgressAssistant)
// can be checked against them case by case.
// Run from the repository root:  node backend-dotnet/tests/fixtures/generate-assistant-vectors.mjs
// The output is deterministic (seeded generator, explicit dates): rerunning must not change the file
// unless the Node sources changed. Cases marked "local" depend on the machine time zone and carry
// the offset they were generated with.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { INTENT_CORPUS } from "../../../backend/src/collaboration/poll-intents.js";
import { classifyPollIntent, INTENT_MODEL } from "../../../backend/src/collaboration/poll-assistant.js";
import { suggestChecklist } from "../../../backend/src/collaboration/checklist-assistant.js";
import { analyzeProgress, PROGRESS_MODEL, PROGRESS_POLICY } from "../../../backend/src/collaboration/progress-assistant.js";

// ---------- helpers ----------
let seed = 20261204;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (n) => Math.floor(rnd() * n);
const pick = (list) => list[int(list.length)];
const view = new DataView(new ArrayBuffer(8));
const hex = (d) => {
  view.setFloat64(0, d);
  return view.getBigUint64(0).toString(16).padStart(16, "0");
};
const unhex = (h) => {
  view.setBigUint64(0, BigInt("0x" + h));
  return view.getFloat64(0);
};
/** Tagged encoding so undefined, dates, non-finite numbers and ill-formed strings survive JSON. */
function enc(v) {
  if (v === undefined) return { $u: 1 };
  if (v === null || typeof v === "boolean") return v;
  if (typeof v === "number")
    return Number.isFinite(v) && !Object.is(v, -0) ? v : { $n: Object.is(v, -0) ? "-0" : String(v) };
  if (typeof v === "string")
    return v.isWellFormed() ? v : { $s: [...Array(v.length).keys()].map((i) => v.charCodeAt(i)) };
  if (v instanceof Date) return { $d: v.getTime() };
  if (Array.isArray(v)) return v.map(enc);
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)]));
}
const strip = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D");
const uniq = (list) => [...new Map(list.map((x) => [JSON.stringify(enc(x)), x])).values()];

// ---------- poll intent ----------
const corpus = Object.values(INTENT_CORPUS).flat();
const pollTexts = [
  // backend/test/poll-assistant.test.js
  "Bỏ phiếu xem ai làm trưởng nhóm chính thức", "Bầu người đứng đầu nhóm sinh viên", "Chúng mình cần chọn team leader",
  "Đề cử trưởng nhóm cho dự án học phần", "Ai sẽ nhận nhiệm vụ viết chương trình?", "Chọn thành viên phụ trách kiểm thử website",
  "Phân công bạn thực hiện bản báo cáo cuối tuần", "Bình chọn giao việc khảo sát cho ai", "Nhóm nên đăng ký đề tài nghiên cứu nào?",
  "Biểu quyết chọn chủ đề dự án học phần", "Bỏ phiếu chọn đề tài gửi giảng viên", "Which project topic should we select",
  "Thống nhất thời gian họp thứ sáu", "Logo của nhóm nên có màu gì", "Chọn địa điểm gặp nhóm chiều nay", "Nhóm trưởng muốn chọn giờ phỏng vấn",
  "Không bầu trưởng nhóm, chỉ chọn giờ họp", "Chọn nhóm trưởng và phân công nhiệm vụ", "Chọn đề tài và giao việc cho nhóm", "xyz qwerty 987", "???",
  "Phân công nhiệm vụ backend", "Phan cong nhiem vu backend",
  // training corpus in several spellings
  ...corpus, ...corpus.map(strip), ...corpus.map((s) => s.toUpperCase()), ...corpus.map((s) => s.normalize("NFD")),
  ...corpus.map((s, i) => (i % 2 ? "  " + s + "!!!  " : s.replace(/ /g, i % 3 ? ", " : "\t\n"))),
  ...corpus.map((s) => strip(s).toUpperCase().replace(/ /g, "-")),
  // edges: empty, whitespace, single tokens, digits, punctuation
  "", " ", "\t\n", "a", "A", "nhom", "nhóm", "NHÓM", "đ", "Đ", "đề", "ĐỀ TÀI", "de tai", "De Tai Du An", "0", "123", "2026 2027",
  "nhom2 truong3", "bau1 truong nhom", "!@#$%^&*()", "<script>alert('bầu trưởng nhóm')</script>", "a,b;c.d/e\\f|g", "đề_tài", "de-tai",
  "chọn  đề   tài", "Chọn đề tài", "Chọn đề tài dự　án", "Chọn﻿đề\u0085tài", "Chọn​đề‍tài­nào",
  "Chọn\u0000đề\u001ftài", "chon de tai\r\nphan cong",
  // Unicode: precomposed/decomposed, marks, case folding, other scripts, astral characters
  "Bầu trưởng nhóm", "Bầu trưởng nhóm", "bậ̀̃u trưởng nhóm", "Bầu trưởng nhóm ́̀⃝",
  "́", "́̂ ̃", "éa", "nhó́m truong", "ＢẦＵ ＴＲƯỞＮＧ ＮＨÓＭ", "KÅ K Å", "İstanbul ISTANBUL ıi", "straße ẞ ǅ ǆ",
  "ΟΔΟΣ ὈΔΥΣΣΕΎΣ", "Привет лидер leader", "选择 项目 主题 topic", "プロジェクト topic project", "مرحبا leader", "नमस्ते leader team", "한국어 팀 leader",
  "Chọn đề tài 😀 dự án", "😀", "👨‍👩‍👧 team leader", "a\u{1d165}b leader", "team\u{e0100}leader", "team️ leader ⃣", "𝐥𝐞𝐚𝐝𝐞𝐫 team", "\u{10400}\u{10428}",
  "leader\ud800", "\udc00leader team", "team\ud800 leader\udfff group", "a\ud800́b", "chon￾de tai", "￾", "￿�", "e￾́",
  "ａｂｃ １２３", "①②③ ⅣⅤ", "½ ² ³", "ﬁﬂ ﬃ", "ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúý", "ĂăĐđĨĩŨũƠơƯư", "ẠạẢảẤấẦầẨẩẪẫẬậẮắẰằẲẳẴẵẶặ", "ẸẹẺẻẼẽẾếỀềỂểỄễỆệ",
  "ỈỉỊịỌọỎỏỐốỒồỔổỖỗỘộỚớỜờỞởỠỡỢợ", "ỤụỦủỨứỪừỬửỮữỰựỲỳỴỵỶỷỸỹ",
  // negation window (.{0,28}) and word boundaries
  "khong bau", "không bầu", "đừng bầu trưởng nhóm", "chưa phân công", "not leader", "dont assign", "don't assign tasks", "do not assign tasks to team",
  "khongbau truong nhom", "khong baux", "bau khong", "leader not", "dung de tai", "đúng đề tài", "Dũng làm leader", "chua giao viec", "chùa giao việc",
  "khong " + "x".repeat(27) + " bau", "khong " + "x".repeat(26) + " bau", "khong " + "x".repeat(28) + " bau", "khong " + "x ".repeat(13) + "bau",
  "khong " + "x ".repeat(14) + "bau", "khong " + "y".repeat(40) + " leader", "khong chon gio hop nhung bau truong nhom", "khong\nbau truong nhom",
  "not sure but we must elect our team leader", "we have not yet decided the project topic so assign",
  // compound intents
  "truong nhom", "nhom truong", "team leader", "group leader", "phan cong", "giao viec", "giao nhiem vu", "assign tasks", "chon de tai",
  "dang ky de tai", "research topic", "project topic", "trưởng nhóm phân công", "nhóm trưởng giao việc", "team leader assign tasks",
  "group leader research topic", "giao nhiệm vụ đăng ký đề tài", "phân công chọn đề tài", "trưởng nhóm chọn đề tài phân công", "truong nhomx phan congx",
  "xtruong nhom xphan cong", "truongnhom phancong", "Trưởng nhóm và nhóm trưởng", "team leader group leader", "chon de tai project topic",
  // long inputs
  corpus.join(" "), corpus.map(strip).join(". "), INTENT_CORPUS.Leader.join(" "), INTENT_CORPUS.Work.join(" "), INTENT_CORPUS.Topic.join(" "),
  INTENT_CORPUS.General.join(" "), "Bầu trưởng nhóm ".repeat(125), "phân công nhiệm vụ ".repeat(100) + "chọn giờ họp",
  ("vote for task assignment " + INTENT_CORPUS.Work.join(" ") + " ").repeat(3), "x".repeat(2000), "nhóm ".repeat(400), "a ".repeat(1000),
];
const pollWords = uniq([
  ...corpus.flatMap((s) => s.split(" ")),
  ..."và của cho không đừng chưa not dont xyz 123 nhé ạ ơi team leader assign tasks project topic bầu chọn họp logo màu giờ ai nào backend frontend khảo sát".split(" "),
]);
for (let i = 0; i < 360; i++) {
  const count = 1 + int(i % 4 === 0 ? 3 : 12);
  let text = Array.from({ length: count }, () => pick(pollWords)).join(" ");
  const style = int(8);
  if (style === 1) text = strip(text);
  else if (style === 2) text = text.toUpperCase();
  else if (style === 3) text = text.normalize("NFD");
  else if (style === 4) text = strip(text).toLowerCase().replace(/ /g, pick([", ", "  ", " - ", "/", "\n"]));
  else if (style === 5) text = text + pick(["?", "!", "...", " :)", " 2026"]);
  pollTexts.push(text);
}
const poll = uniq(pollTexts).map((text) => ({ text: enc(text), json: JSON.stringify(classifyPollIntent(text)) }));

// ---------- checklist ----------
const checklistSeeds = ["survey", "design", "development", "testing", "report", "research"];
const categoryText = [
  "thiết kế khảo sát người dùng", "thu thập dữ liệu bảng hỏi", "tổng hợp kết quả khảo sát", "phỏng vấn đối tượng khảo sát", "survey questionnaire responses",
  "thiết kế giao diện website", "vẽ wireframe prototype ứng dụng", "thiết kế bố cục màu sắc", "tạo mẫu figma màn hình", "design user interface prototype",
  "lập trình chức năng backend nodejs", "xây dựng frontend reactjs", "phát triển api cơ sở dữ liệu", "viết code xử lý chức năng", "implement software database api",
  "kiểm thử chức năng website", "test lỗi và sửa bug", "kiểm tra bảo mật phân quyền", "viết kịch bản kiểm thử hệ thống", "testing regression validation",
  "viết báo cáo kết quả dự án", "soạn tài liệu hướng dẫn", "chuẩn bị thuyết trình slide", "hoàn thiện báo cáo cuối kỳ", "write report presentation documentation",
  "nghiên cứu giải pháp đề tài", "phân tích yêu cầu dự án", "tìm tài liệu tham khảo", "đánh giá phương án công nghệ", "research requirements literature analysis",
];
const stepText = uniq(
  [...checklistSeeds, "general"].flatMap((kind) => {
    const word = { survey: "khảo sát", design: "thiết kế giao diện", development: "lập trình api", testing: "kiểm thử", report: "báo cáo", research: "nghiên cứu", general: "zz" }[kind];
    const s = suggestChecklist({ title: word + " " + word, description: word });
    return [s.label, ...s.items];
  }),
);
const tasks = [
  // backend/test/checklist-assistant.test.js
  ...["Viết báo cáo kết quả dự án", "Lập trình backend API cơ sở dữ liệu", "Kiểm thử chức năng website", "Tìm tài liệu nghiên cứu", "xyz 987"].map((title) => ({ title, description: "" })),
  ...categoryText.map((title) => ({ title, description: "" })),
  ...categoryText.map((description) => ({ title: "", description })),
  ...categoryText.map((title) => ({ title: strip(title).toUpperCase(), description: title.normalize("NFD") })),
  ...categoryText.map((title, i) => ({ title, description: categoryText[(i * 7 + 3) % categoryText.length] })),
  ...categoryText.map((title, i) => ({ title: title.split(" ")[0], description: categoryText[(i + 5) % categoryText.length].split(" ").slice(-1)[0] })),
  ...stepText.map((title) => ({ title, description: "" })),
  ...stepText.map((description, i) => ({ title: "Nhiệm vụ " + (i + 1), description })),
  // edges: missing/odd fields (string concatenation semantics), empty, single token, repeated tokens
  { title: "", description: "" }, { title: " ", description: " " }, { title: "khảo sát" }, { description: "khảo sát người dùng" }, {},
  { title: "khảo sát", description: null }, { title: null, description: "thiết kế giao diện" }, { title: undefined, description: undefined },
  { title: "kiểm thử", description: undefined }, { title: 42, description: 7.5 }, { title: true, description: false }, { title: "test", description: 0 },
  { title: ["test", "bug"], description: ["kiểm thử"] }, { title: { a: 1 }, description: "viết báo cáo" }, { title: "api", description: [] },
  { title: "null undefined", description: "true false" }, { title: "test", description: "" }, { title: "test test", description: "" },
  { title: "test test test test test", description: "test" }, { title: "api api api", description: "database database" },
  { title: "thiết kế", description: "" }, { title: "thiết", description: "kế" }, { title: "viết", description: "" }, { title: "viết viết", description: "" },
  { title: "kết quả", description: "" }, { title: "kết quả dự án", description: "" }, { title: "chức năng", description: "" }, { title: "website", description: "website" },
  { title: "dữ liệu", description: "kết quả" }, { title: "tài liệu", description: "" }, { title: "prototype", description: "api" }, { title: "dự án", description: "" },
  { title: "KHẢO SÁT NGƯỜI DÙNG", description: "" }, { title: "khao sat nguoi dung", description: "" }, { title: "Khảo sát người dùng", description: "" },
  { title: "Đánh giá đề tài", description: "ĐÁNH GIÁ ĐỀ TÀI" }, { title: "đ Đ d D", description: "" }, { title: "test-bug/fix_api.code", description: "a1b2 c3" },
  { title: "test2 2test api3", description: "3 2 1" }, { title: "viết báo cáo; kiểm thử, thiết kế!", description: "(nghiên cứu) [lập trình]" },
  { title: "Viết báo cáo kết﻿quả", description: "dự​án" }, { title: "ｖｉｅｔ ｂａｏ ｃａｏ", description: "K Å" },
  { title: "teśt bu\u{1d165}g", description: "a\u{e0100}pi co️de" }, { title: "😀 thiết kế 😀 giao diện", description: "👍" },
  { title: "test\ud800 bug", description: "\udc00api" }, { title: "viết￾báo cáo", description: "￾" }, { title: "İ ı ß ẞ Σ ς", description: "ΟΔΟΣ" },
  { title: "Проект тест test", description: "测试 testing" }, { title: "<b>thiết kế</b> &amp; kiểm thử", description: "{\"kind\":\"report\"}" },
  { title: categoryText.join(" "), description: "" }, { title: "", description: categoryText.join("\n") }, { title: "test ".repeat(600), description: "bug ".repeat(600) },
  { title: "viết báo cáo ".repeat(150), description: "kiểm thử ".repeat(40) }, { title: "khảo sát ".repeat(300), description: "thiết kế ".repeat(300) },
  { title: "x".repeat(5000), description: "y ".repeat(2500) }, { title: "api", description: ("database code " + "z ".repeat(50)).repeat(20) },
  { title: "kết quả ".repeat(700), description: "" }, { title: "survey ".repeat(1200), description: "" },
  ...checklistSeeds.map((kind) => ({ title: kind, description: kind })),
];
const checklistWords = uniq([...categoryText.flatMap((s) => s.split(" ")), ..."và của cho xyz 123 nhóm tuần họp gấp deadline abc react node sql".split(" ")]);
for (let i = 0; i < 330; i++) {
  const words = (n) => Array.from({ length: n }, () => pick(checklistWords)).join(" ");
  let title = words(1 + int(i % 5 === 0 ? 2 : 8)), description = i % 3 === 0 ? "" : words(int(14));
  const style = int(6);
  if (style === 1) title = strip(title);
  else if (style === 2) title = title.toUpperCase();
  else if (style === 3) description = description.normalize("NFD");
  else if (style === 4) title = title.replace(/ /g, pick([", ", "-", "  ", "/"]));
  tasks.push({ title, description });
}
const checklist = uniq(tasks).map((task) => ({ task: enc(task), json: JSON.stringify(suggestChecklist(task)) }));

// ---------- progress ----------
const D = (iso) => new Date(iso);
const start = D("2026-11-01T00:00:00Z"), due = D("2026-11-11T00:00:00Z"), mid = D("2026-11-06T00:00:00Z");
const base = { startsAt: start, dueAt: due, status: "InProgress", progress: 20, acceptedAt: start };
const span = due - start;
const at = (percent) => new Date(start.getTime() + Math.round((span * percent) / 100));
const progressCases = [];
const add = (task, now) => progressCases.push({ task, now });
// backend/test/progress-assistant.test.js
add(base, mid); add({ ...base, progress: 0 }, mid); add({ ...base, progress: 50 }, mid); add(base, due); add(base, start);
for (const x of [{ startsAt: null }, { dueAt: start }, { progress: 101 }, { progress: undefined }, { startsAt: "bad" }]) add({ ...base, ...x }, mid);
for (const status of ["Draft", "Completed", "PendingReview", "Cancelled"]) add({ ...base, status }, mid);
add({ ...base, submittedAt: mid }, mid); add({ ...base, progress: 0 }, D("2026-11-02T00:00:00Z"));
add({ ...base, progress: 30 }, mid); add({ ...base, progress: 30.01 }, mid); add({ ...base, dueAt: D("2026-12-01T00:00:00Z") }, mid);
// timeline × progress grid around the policy thresholds (elapsed >= 20, gap >= 20 / >= 40)
const moments = [
  D("2026-10-31T23:59:59.999Z"), start, new Date(start.getTime() + 1), at(5), at(10), at(19.99), new Date(at(20).getTime() - 1), at(20), new Date(at(20).getTime() + 1),
  at(25), at(100 / 3), at(40), new Date(at(40).getTime() + 1), at(45.55), at(50), at(60), at(200 / 3), at(80), at(99.9), new Date(due.getTime() - 1), due,
  new Date(due.getTime() + 1), D("2027-01-01T00:00:00Z"),
];
const levels = [0, 0.01, 5, 10, 19.99, 20, 20.01, 25.5, 29.99, 30, 30.01, 40, 45.55, 50, 59.99, 60, 60.01, 75, 99.99, 100];
for (const now of moments) for (const progress of levels) add({ ...base, progress, acceptedAt: progress % 2 ? null : start }, now);
// progress values of every JS type
for (const progress of [-0.01, -1, -0, 100.01, 101, 1e3, "30", " 30 ", "30.5", "0x1e", "1e1", "abc", "", " ", "30%", true, false, null, undefined, NaN, Infinity, -Infinity, [], [30], ["30"], [1, 2], {}, mid, 1e-7, 33.333333333333336, 0.1 + 0.2, 99.99999999999999])
  add({ ...base, progress }, mid);
add({ startsAt: start, dueAt: due, status: "InProgress" }, mid); add({}, mid); add({ progress: 10 }, mid);
// status / submittedAt / acceptedAt variants
for (const status of ["Assigned", "Accepted", "InProgress", "Rejected", "draft", "DRAFT", "Draft ", "", null, undefined, 0, 5, true, ["Draft"], {}])
  add({ ...base, status, progress: 0 }, mid);
add({ startsAt: start, dueAt: due, progress: 0 }, mid);
for (const submittedAt of [mid, "2026-11-05T00:00:00Z", "x", "", 0, 1, -1, NaN, true, false, null, undefined, [], {}]) add({ ...base, progress: 0, submittedAt }, mid);
for (const acceptedAt of [mid, "2026-11-05T00:00:00Z", "", 0, 1, true, false, null, undefined, [], {}]) add({ ...base, progress: 0, acceptedAt }, mid);
for (const status of ["Draft", "PendingReview", "Completed", "Cancelled"]) { add({ ...base, status }, start); add({ ...base, status }, D("2027-01-01T00:00:00Z")); add({ ...base, status, progress: 500 }, mid); }
add({ ...base, submittedAt: mid }, D("2027-01-01T00:00:00Z")); add({ ...base, submittedAt: mid }, start);
// date fields of every JS type (new Date(value).getTime()) – offset-qualified or date-only strings only
const dateValues = [
  null, undefined, "", 0, false, NaN, "bad", "2026-11-01T00:00:00Z", "2026-11-01T00:00:00.000Z", "2026-11-01T07:00:00+07:00", "2026-10-31T19:00:00.5-05:00",
  "2026-11-01", "2026-11-01T00:00Z", "2026-11-01T00:00:00.123Z", start.getTime(), start.getTime() + 0.75, -1, 1, true, Infinity, -Infinity, 8.64e15, 8.64e15 + 1,
  {}, [], D("2026-10-01T12:34:56.789Z"), D("1969-12-31T23:59:59.999Z"), D("1970-01-01T00:00:00Z"), D("2000-02-29T12:00:00Z"), D("9999-12-31T23:59:59.999Z"), D("0001-01-01T00:00:00Z"),
];
for (const startsAt of dateValues) add({ ...base, startsAt, progress: 10 }, mid);
for (const dueAt of dateValues) add({ ...base, dueAt, progress: 10 }, mid);
for (const dueAt of ["2026-11-11T00:00:00Z", "2026-11-11", "2026-11-11T07:00:00+07:00", due.getTime(), D("2026-11-01T00:00:00.001Z"), D("2026-11-01T00:00:00.002Z"), D("2026-10-31T23:59:59.999Z")])
  add({ ...base, dueAt, progress: 0, startsAt: typeof dueAt === "string" ? "2026-11-01T00:00:00Z" : start }, typeof dueAt === "object" ? D("2026-11-01T00:00:00.001Z") : mid);
add({ ...base, startsAt: D("2026-11-01T00:00:00.000Z"), dueAt: D("2026-11-01T00:00:00.003Z"), progress: 0 }, D("2026-11-01T00:00:00.001Z"));
add({ ...base, startsAt: D("2026-11-01T00:00:00.000Z"), dueAt: D("2026-11-01T00:00:00.003Z"), progress: 0 }, D("2026-11-01T00:00:00.002Z"));
// "now" of every JS type (Date.parse(now) unless it is a Date)
for (const now of ["2026-11-06T00:00:00Z", "2026-11-06T00:00:00.000Z", "2026-11-06T07:00:00+07:00", "2026-11-06", "2026-11-06T00:00Z", "2026-11-06T00:00:00.4567Z", "bad", "", null, NaN, true, {}, []])
  add({ ...base, progress: 0 }, now);
for (const now of [D("1970-01-01T00:00:00Z"), D("1969-07-20T20:17:40.123Z"), D("2026-11-06T12:34:56.789Z"), D("9999-12-31T23:59:59.999Z"), D("0001-01-01T00:00:00.000Z")]) {
  add({ ...base, progress: 0 }, now); add({}, now);
}
// seeded sweep: irregular durations so expected/gap/remainingHours need rounding and formatting
const durations = [1, 2, 3, 7, 999, 1000, 60000, 3600000, 5400000, 86400000, 7 * 86400000, 3 * 86400000, 13 * 86400000 + 1234567, 90 * 86400000, 365 * 86400000];
for (let i = 0; i < 520; i++) {
  const s = Date.UTC(2026, 8, 1) + int(120 * 86400000), length = i % 3 === 0 ? pick(durations) : 1 + int(40 * 86400000);
  const fraction = i % 11 === 0 ? pick([0, 1, 0.2, 0.4, 0.5]) : rnd() * 1.15 - 0.05;
  const now = new Date(s + Math.round(length * fraction));
  const progress = pick([0, 0, int(101), int(101), Math.round(rnd() * 10000) / 100, rnd() * 100, String(int(101)), int(60) + 0.5]);
  const task = { startsAt: new Date(s), dueAt: new Date(s + length), status: pick(["Assigned", "Accepted", "InProgress", "Rejected"]), progress };
  if (i % 2) task.acceptedAt = new Date(s);
  if (i % 37 === 0) task.submittedAt = now;
  if (i % 41 === 0) task.status = pick(["Draft", "PendingReview", "Completed", "Cancelled"]);
  add(task, now);
}
const progress = uniq(progressCases).map(({ task, now }) => ({ task: enc(task), now: enc(now), json: JSON.stringify(analyzeProgress(task, now)) }));
// date-time strings without an offset are local time: valid only where the reader uses the same zone
const localStrings = ["2026-11-06T00:00:00", "2026-11-06T00:00", "2026-11-06T12:30:15.250", "2026-03-29T02:30:00", "2026-07-01T00:00:00"];
const progressLocal = localStrings.flatMap((text) => [
  { task: enc({ ...base, progress: 0 }), now: text, offsetMinutes: -new Date(text).getTimezoneOffset(), json: JSON.stringify(analyzeProgress({ ...base, progress: 0 }, text)) },
  { task: enc({ ...base, progress: 0, startsAt: "2026-11-01T00:00:00", dueAt: "2026-11-11T00:00:00" }), now: text, offsetMinutes: -new Date(text).getTimezoneOffset(),
    json: JSON.stringify(analyzeProgress({ ...base, progress: 0, startsAt: "2026-11-01T00:00:00", dueAt: "2026-11-11T00:00:00" }, text)) },
]);

// ---------- V8 Math.log / Math.exp / Math.round bit patterns ----------
const logInputs = [1, 0.25, 0.5, 2, 10, Math.E, 1e-300, 5e-324, 2.2250738585072014e-308, 1.7976931348623157e308, 0.9999999999999999, 1.0000000000000002, 1 + 2 ** -20, 1 - 2 ** -21, 0, -0, -1, Infinity, -Infinity, NaN];
for (let c = 1; c <= 24; c++) for (const t of [97, 250, 431, 606, 777, 1013]) logInputs.push(c / t);
for (let i = 0; i < 700; i++) logInputs.push((1 + int(40)) / (40 + int(3000)));
for (let i = 0; i < 300; i++) logInputs.push(Math.exp((rnd() - 0.5) * 1400));
const expInputs = [0, -0, 1, -1, 0.5, -0.5, 1e-10, -1e-10, 2 ** -28, 2 ** -29, 0.34657359027997264, 0.3465735902799727, 1.0397207708399179, 1.039720770839918, 709.782712893384, 709.7827128933841, 710, -745.1332191019411, -745.1332191019412, -708.3964185322641, -708.5, -740, -750, 1e300, -1e300, Infinity, -Infinity, NaN];
for (let i = 0; i < 1100; i++) expInputs.push(-rnd() * 60);
for (let i = 0; i < 500; i++) expInputs.push((rnd() - 0.5) * 1500);
for (let i = 0; i < 200; i++) expInputs.push((rnd() - 0.5) * 4);
const roundInputs = [0, -0, 0.5, -0.5, 1.5, -1.5, 2.5, -2.5, 0.49999999999999994, -0.49999999999999994, 0.5000000000000001, 1e15 + 0.5, 4503599627370495.5, 4503599627370497, 9007199254740991, -9007199254740991, 1e300, -1e300, 5e-324, -5e-324, 122.5, 123.49999999999999, 16.666666666666668, 99.5, 49.5, -0.2, NaN, Infinity, -Infinity];
for (let i = 0; i < 150; i++) roundInputs.push(i % 2 ? int(2000) / 2 - 500 : (rnd() - 0.5) * 2000);
const math = {
  log: logInputs.map((x) => hex(x) + hex(Math.log(x))),
  exp: expInputs.map((x) => hex(x) + hex(Math.exp(x))),
  round: roundInputs.map((x) => hex(x) + hex(Math.round(x))),
};
if (!Object.is(unhex(hex(-0)), -0)) throw new Error("hex round trip failed");

// ---------- every Unicode code point through both tokenizers ----------
// One probe per code point; outputs are stored once and referenced by run-length encoded indexes.
function sweep(probe) {
  const outputs = [], index = new Map(), runs = [];
  let last = -1, count = 0;
  for (let cp = 0; cp <= 0x10ffff; cp++) {
    const ch = cp >= 0xd800 && cp <= 0xdfff ? String.fromCharCode(cp) : String.fromCodePoint(cp);
    const json = JSON.stringify(probe(ch));
    let id = index.get(json);
    if (id === undefined) { id = outputs.length; outputs.push(json); index.set(json, id); }
    if (id === last) count++;
    else { if (count) runs.push(last + "x" + count); last = id; count = 1; }
  }
  runs.push(last + "x" + count);
  return { outputs, runs: runs.join(" ") };
}
const sweepPoll = { prefix: "phan", suffix: "cong nhiem vu", ...sweep((ch) => classifyPollIntent("phan" + ch + "cong nhiem vu")) };
const sweepChecklist = { prefix: "khao", suffix: "sat nguoi dung", ...sweep((ch) => suggestChecklist({ title: "khao" + ch + "sat nguoi dung", description: "" })) };

// ---------- write ----------
const lines = (list) => "[\n" + list.map((x) => JSON.stringify(x)).join(",\n") + "\n]";
const body = [
  ["generatedFrom", JSON.stringify("backend/src/collaboration/{poll-intents,poll-assistant,checklist-assistant,progress-assistant}.js")],
  ["intentCorpus", JSON.stringify(JSON.stringify(INTENT_CORPUS))],
  ["intentModel", JSON.stringify(INTENT_MODEL)],
  ["progressModel", JSON.stringify(PROGRESS_MODEL)],
  ["progressPolicy", JSON.stringify(JSON.stringify(PROGRESS_POLICY))],
  ["poll", lines(poll)],
  ["checklist", lines(checklist)],
  ["progress", lines(progress)],
  ["progressLocal", lines(progressLocal)],
  ["mathLog", lines(math.log)],
  ["mathExp", lines(math.exp)],
  ["mathRound", lines(math.round)],
  ["sweepPoll", JSON.stringify(sweepPoll)],
  ["sweepChecklist", JSON.stringify(sweepChecklist)],
];
const target = fileURLToPath(new URL("../ProjectDesign.Api.Tests/Fixtures/assistant-vectors.json", import.meta.url));
writeFileSync(target, "{\n" + body.map(([k, v]) => JSON.stringify(k) + ": " + v).join(",\n") + "\n}\n");
console.log(`Wrote ${target}: poll ${poll.length}, checklist ${checklist.length}, progress ${progress.length} (+${progressLocal.length} local), ` +
  `math ${math.log.length}/${math.exp.length}/${math.round.length}, sweep outputs ${sweepPoll.outputs.length}/${sweepChecklist.outputs.length}`);
