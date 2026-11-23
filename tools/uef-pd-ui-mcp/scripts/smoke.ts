/**
 * Tự kiểm tra: chạy server đã build qua stdio, gọi mọi tool/prompt/resource, thoát mã khác 0 nếu có lỗi.
 * Chạy: npm run build && npm run smoke
 */
import { strict as assert } from "node:assert";
import { Client } from "@modelcontextprotocol/client";
import {
  getDefaultEnvironment,
  StdioClientTransport,
} from "@modelcontextprotocol/client/stdio";

type TextResult = {
  isError?: boolean;
  content: { type: string; text?: string }[];
  structuredContent?: unknown;
};
const textOf = (r: TextResult) => r.content.map((c) => c.text ?? "").join("\n");

const client = new Client({ name: "uefui-smoke", version: "1.0.0" });
await client.connect(
  new StdioClientTransport({
    command: "node",
    args: ["dist/index.js"],
    env: getDefaultEnvironment(),
  }),
);

const call = async (name: string, args: Record<string, unknown>) =>
  (await client.callTool({ name, arguments: args })) as TextResult;
const ok = async (name: string, args: Record<string, unknown>) => {
  const r = await call(name, args);
  assert.ok(!r.isError, `${name} lỗi: ${textOf(r).slice(0, 400)}`);
  return r;
};

const { tools } = await client.listTools();
assert.deepEqual(tools.map((t) => t.name).sort(), [
  "uefui_get_business_rules",
  "uefui_get_component",
  "uefui_get_guidelines",
  "uefui_get_kit_file",
  "uefui_get_screen",
  "uefui_get_tokens",
  "uefui_list_components",
  "uefui_list_kit_files",
  "uefui_list_screens",
  "uefui_review_code",
  "uefui_scaffold_screen",
]);
assert.ok(
  tools.every((t) => t.annotations?.readOnlyHint === true),
  "mọi tool phải readOnly",
);

// Nguyên tắc & token
assert.match(
  textOf(await ok("uefui_get_guidelines", {})),
  /Quy trình sinh một màn hình/,
);
assert.match(
  textOf(await ok("uefui_get_guidelines", { topic: "charts" })),
  /StackedBar/,
);
assert.match(textOf(await ok("uefui_get_tokens", {})), /--pd-primary/);
const tokens = (await ok("uefui_get_tokens", { format: "json" }))
  .structuredContent as { tokens: Record<string, string> };
assert.ok(
  tokens.tokens["--pd-primary"] && tokens.tokens["--pd-chart-done"],
  "thiếu token chính",
);

// Component
const comps = (await ok("uefui_list_components", { response_format: "json" }))
  .structuredContent as { count: number };
assert.ok(comps.count >= 20, "danh mục component quá ít");
const comp = textOf(
  await ok("uefui_get_component", {
    names: ["KpiCard", "Banner", "NoSuchThing"],
  }),
);
assert.match(comp, /export function KpiCard/);
assert.match(comp, /Không tìm thấy: NoSuchThing/);

// Màn hình
const screens = (await ok("uefui_list_screens", { response_format: "json" }))
  .structuredContent as { count: number; screens: { id: string }[] };
assert.equal(screens.count, 13);
for (const s of screens.screens) {
  const t = textOf(await ok("uefui_get_screen", { screen: s.id }));
  assert.match(t, /## Wireframe/, `${s.id} thiếu wireframe`);
  assert.match(t, /export function/, `${s.id} thiếu mã`);
}
const scaffold = textOf(
  await ok("uefui_scaffold_screen", {
    component_name: "TopicCatalog",
    title: "Danh mục đề tài",
    role: "lecturer",
    kind: "list-detail",
    route: "/giang-vien/de-tai",
    adapter_method: "getReviewQueue",
  }),
);
assert.match(scaffold, /export function TopicCatalog/);

// Nghiệp vụ
assert.match(
  textOf(await ok("uefui_get_business_rules", { area: "task" })),
  /PendingReview/,
);
assert.match(
  textOf(
    await ok("uefui_get_business_rules", {
      area: "result",
      include_source: true,
    }),
  ),
  /peerGrades/,
);

// Kit
const files = (await ok("uefui_list_kit_files", {})).structuredContent as {
  files: { path: string }[];
};
assert.ok(files.files.some((f) => f.path === "src/ui/Charts.tsx"));
assert.match(
  textOf(await ok("uefui_get_kit_file", { path: "src/domain/rules.ts" })),
  /GROUP_SIZE/,
);
const escape = await call("uefui_get_kit_file", { path: "../package.json" });
assert.equal(escape.isError, true, "phải chặn đọc ngoài kit");

// Review: mẫu sai phải bị bắt
const bad = `export function Bad({ survey, respondent }) {
  const score = 8.5;
  console.log(respondent.email);
  return (
    <div onClick={() => fetch("/api/x")} style={{ color: "#ff0000", textTransform: "uppercase" }}>
      <select value={status} onChange={(e) => setStatus(e.target.value)}><option>Done</option></select>
      <button><Icon name="x" /></button>
      <p>Khảo sát ẩn danh của {respondent.name} 🎉 — tiến độ {pct}%</p>
      <Button onClick={() => alert("ok")}>Submit</Button>
    </div>
  );
}`;
const review = (
  await ok("uefui_review_code", {
    code: bad,
    filename: "src/screens/Bad.tsx",
    response_format: "json",
  })
).structuredContent as { errors: number; findings: { rule: string }[] };
const hit = new Set(review.findings.map((f) => f.rule));
for (const rule of [
  "raw-color",
  "clickable-non-interactive",
  "status-dropdown",
  "icon-button-label",
  "hardcoded-score",
  "console-log",
  "survey-identity",
  "emoji",
  "native-dialog",
  "direct-fetch",
  "generic-button-text",
  "percent-progress",
  "uppercase",
]) {
  assert.ok(hit.has(rule), `review_code không bắt được ${rule}`);
}

// Tiến độ tự cập nhật và mốc thời gian tham chiếu là hai đại lượng có tên, không là điểm/đóng góp.
const scheduleProgress = (
  await ok("uefui_review_code", {
    code: "<p>Tiến độ: {insight.actual}% / mốc kế hoạch: {insight.expected}%</p>",
    filename: "src/workspace/Progress.tsx",
    response_format: "json",
  })
).structuredContent as { findings: { rule: string }[] };
assert.ok(
  !scheduleProgress.findings.some((f) => f.rule === "percent-progress"),
);
// Bộ lọc và điều kiện khóa field không phải hành động chuyển trạng thái.
const safeSelect = (
  await ok("uefui_review_code", {
    code: '<select aria-label="Lọc trạng thái" data-filter="true" value={status} onChange={(e)=>setStatus(e.target.value)} /><select aria-label="Lĩnh vực" value={categoryId} disabled={request.status==="Closed"} />',
    filename: "src/screens/Filters.tsx",
    response_format: "json",
  })
).structuredContent as { findings: { rule: string }[] };
assert.ok(!safeSelect.findings.some((f) => f.rule === "status-dropdown"));
const serverAverage = (
  await ok("uefui_review_code", {
    code: "const view = <span>{formatScore(data.usefulness.average)}</span>;",
    filename: "src/screens/ExpertStats.tsx",
    response_format: "json",
  })
).structuredContent as { findings: { rule: string }[] };
assert.ok(!serverAverage.findings.some((f) => f.rule === "averaged-result"));
const clientAverage = (
  await ok("uefui_review_code", {
    code: "const averageScore = individualScores.reduce((a,b)=>a+b)/individualScores.length;",
    filename: "src/screens/BadScore.tsx",
    response_format: "json",
  })
).structuredContent as { findings: { rule: string }[] };
assert.ok(clientAverage.findings.some((f) => f.rule === "averaged-result"));
// Đầu vào sai phải trả lỗi đọc được
const invalid = await call("uefui_get_screen", { screen: "khong-co" });
assert.equal(invalid.isError, true, "id màn sai phải bị từ chối");
const invalidScaffold = await call("uefui_scaffold_screen", {
  component_name: "bad name",
  title: "x",
  role: "student",
  kind: "form",
  route: "/x",
  adapter_method: "getX",
});
assert.equal(
  invalidScaffold.isError,
  true,
  "tên component sai phải bị từ chối",
);

// Prompts & resources
const { prompts } = await client.listPrompts();
assert.deepEqual(prompts.map((p) => p.name).sort(), [
  "uefui_build_screen",
  "uefui_review_ui",
]);
const prompt = await client.getPrompt({
  name: "uefui_build_screen",
  arguments: {
    request: "Trang xem báo cáo tuần",
    base_screen: "report-evidence",
  },
});
assert.match(JSON.stringify(prompt.messages), /report-evidence/);
const { resources } = await client.listResources();
assert.ok(resources.some((r) => r.uri === "uefui://guidelines"));
assert.ok(resources.some((r) => r.uri === "uefui://kit/src/ui/Basics.tsx"));
const res = await client.readResource({ uri: "uefui://kit/src/ui/Basics.tsx" });
assert.match(JSON.stringify(res.contents), /export function Button/);

await client.close();
console.error(
  `Smoke test đạt: ${tools.length} tool, ${prompts.length} prompt, ${resources.length} resource.`,
);
