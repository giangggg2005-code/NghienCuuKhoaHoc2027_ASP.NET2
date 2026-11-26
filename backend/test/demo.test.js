import { isDemoEmail } from "../src/lib/demo-identity.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDemoData, demoId } from "../demo/data.js";
import { assertDemoTarget } from "../demo/seed.js";
import { demoPdf } from "../demo/files.js";
import { normalizeAnswers } from "../src/surveys/service.js";
const data = () => buildDemoData(new Date("2026-11-20T05:00:00Z"));
test("demo target requires explicit Dev/Test, Dev opt-in, and rejects production", () => {
  assertDemoTarget({
    requested: "ProjectDesign2027_Test",
    actual: "ProjectDesign2027_Test",
  });
  assertDemoTarget({
    requested: "ProjectDesign2027_Dev",
    actual: "ProjectDesign2027_Dev",
    allowDev: true,
  });
  for (const input of [
    { requested: "master", actual: "master", allowDev: true },
    { requested: "ProjectDesign2027_Test", actual: "ProjectDesign2027_Dev" },
    { requested: "ProjectDesign2027_Dev", actual: "ProjectDesign2027_Dev" },
    {
      requested: "ProjectDesign2027_Test",
      actual: "ProjectDesign2027_Test",
      production: true,
    },
  ])
    assert.throws(() => assertDemoTarget(input));
});
test("demo identities are reproducible and isolated; leader remains a contextual permission", () => {
  const a = data();
  assert.deepEqual(a, data());
  assert.equal(new Set(a.users.map((u) => u.id)).size, a.users.length);
  assert.notEqual(demoId("student", "a"), demoId("student", "b"));
  assert.ok(a.users.every((u) => u.email.endsWith(".invalid")));
  assert.deepEqual(a.users.find((u) => u.key === "leader").roles, ["student"]);
  for (const status of ["Draft", "Active", "Archived"])
    assert.ok(
      a.records.some(
        (r) => r.table === "project_groups" && r.record.status === status,
      ),
    );
});
test("demo membership and course/task dates preserve core constraints", () => {
  const d = data(),
    rows = (t) => d.records.filter((r) => r.table === t).map((r) => r.record),
    members = rows("group_members"),
    seen = new Set();
  for (const m of members) {
    const key = m.course_id + ":" + m.user_id;
    assert.equal(seen.has(key), false);
    seen.add(key);
  }
  for (const g of rows("project_groups")) {
    const roster = members.filter((m) => m.group_id === g.id);
    assert.equal(roster.filter((m) => m.is_leader).length, 1);
    if (g.status === "Active")
      assert.ok(
        roster.length >= 3 &&
          roster.length <= 5 &&
          g.elected_at &&
          g.approved_at,
      );
  }
  for (const c of rows("courses")) {
    assert.ok(c.starts_at < c.ends_at);
    assert.ok(
      c.selection_opens_at >= c.starts_at && c.selection_closes_at <= c.ends_at,
    );
  }
  for (const t of rows("tasks")) assert.ok(t.starts_at <= t.due_at);
});
test("sample responses pass actual survey validation without anonymous identity links", () => {
  const d = data(),
    rows = (t) => d.records.filter((r) => r.table === t).map((r) => r.record);
  for (const s of rows("surveys")) {
    const qs = rows("survey_questions")
      .filter((q) => q.survey_id === s.id)
      .map((q) => ({
        ...q,
        min: q.min_value,
        max: q.max_value,
        condition: q.condition_json ? JSON.parse(q.condition_json) : null,
        options: rows("survey_options").filter((o) => o.question_id === q.id),
      }));
    for (const r of rows("survey_responses").filter(
      (r) => r.survey_id === s.id,
    )) {
      if (r.anonymous) assert.equal(r.respondent_id, null);
      const answers = Object.fromEntries(
        rows("survey_answers")
          .filter((a) => a.response_id === r.id)
          .map((a) => [a.question_id, JSON.parse(a.value_json).value]),
      );
      assert.deepEqual(normalizeAnswers(qs, answers), answers);
    }
  }
});
test("sample PDF has valid xref offsets and is explicitly marked as sample content", () => {
  const text = demoPdf().toString("ascii");
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.match(text, /DU LIEU MAU/);
  const offset = Number(text.match(/startxref\n(\d+)/)[1]);
  assert.equal(text.slice(offset, offset + 4), "xref");
  assert.ok(text.endsWith("%%EOF\n"));
});

test("demo identity only recognizes reserved demo addresses", () => {
  assert.equal(isDemoEmail("sinhvien@pd-demo.invalid"), true);
  assert.equal(isDemoEmail("student@pd-demo-ab12cd34.invalid"), true);
  for (const value of [
    "real@example.com",
    "fake@pd-demo.invalid.example.com",
    "student@pd-demo-xx.invalid",
    null,
  ])
    assert.equal(isDemoEmail(value), false);
});
test("independent demo namespaces avoid unique course/category collisions", () => {
  const a = buildDemoData(new Date(), "a"),
    b = buildDemoData(new Date(), "b");
  for (const [table, key] of [
    ["courses", "code"],
    ["expertise_categories", "name"],
  ]) {
    const values = new Set(
      a.records.filter((r) => r.table === table).map((r) => r.record[key]),
    );
    assert.ok(
      b.records
        .filter((r) => r.table === table)
        .every((r) => !values.has(r.record[key])),
    );
  }
});
test("public survey demo links satisfy the live 32-character slug contract", () => {
  for (const r of data().records.filter((r) => r.table === "surveys"))
    assert.match(r.record.public_slug, /^[A-Za-z0-9_-]{32}$/);
});

test("business labels use realistic names without changing reserved identity or group provenance", () => {
  const d = data();
  assert.equal(d.users.find((u) => u.key === "leader").name, "Nguyễn Minh Anh");
  assert.ok(d.users.every((u) => u.email.endsWith(".invalid")));
  for (const entry of d.records) {
    const r = entry.record;
    if (entry.table === "courses") assert.match(r.code, /^PD[123]-/);
    if (entry.table === "project_groups") {
      assert.equal(
        r.leader_state,
        r.status === "Draft" ? "Temporary" : "Official",
      );
      assert.equal(
        r.approval_state,
        r.status === "Draft" ? "Forming" : "Approved",
      );
    }
    for (const key of ["name", "title", "description"])
      if (typeof r[key] === "string")
        assert.doesNotMatch(r[key], /Mẫu ·|dữ liệu mẫu|bộ dữ liệu xem thử/i);
  }
});

test("seeded leadership elections follow formation approval and drafts only gather members", () => {
  const d = data(),
    groups = d.records
      .filter((x) => x.table === "project_groups")
      .map((x) => x.record);
  for (const p of d.records
    .filter((x) => x.table === "polls" && x.record.kind === "Leader")
    .map((x) => x.record)) {
    const g = groups.find((g) => g.id === p.group_id);
    assert.notEqual(g.status, "Draft");
    assert.ok(g.approved_at <= p.opens_at);
  }
});
