#!/usr/bin/env node
/**
 * uef-pd-ui-mcp-server — nguồn chuẩn để AI sinh UI cho UEF Project Design Management System.
 * Chỉ đọc: trả về nguyên tắc, token, component, blueprint màn hình, quy tắc nghiệp vụ, mã kit; review mã; sinh khung màn.
 * stdio mặc định; `--http` (hoặc TRANSPORT=http) để chạy Streamable HTTP trên 127.0.0.1:PORT/mcp (PORT mặc định 3333).
 */
import { createMcpExpressApp } from "@modelcontextprotocol/express";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { completable, createMcpHandler, McpServer, ResourceNotFoundError, ResourceTemplate } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import * as z from "zod/v4";
import { BUSINESS_RULES, RULE_AREAS, rulesMarkdown } from "./content/business.js";
import { COMPONENTS, findComponent } from "./content/components.js";
import { GUIDELINE_TOPICS, guidelinesMarkdown, SERVER_INSTRUCTIONS } from "./content/guidelines.js";
import { findScreen, SCREENS, screenMarkdown } from "./content/screens.js";
import { listKitFiles, readKitFile, tokensAsJson } from "./kit.js";
import { reviewCode, reviewMarkdown } from "./review.js";
import { scaffoldScreen } from "./scaffold.js";

const NAME = "uef-pd-ui-mcp-server";
const VERSION = "0.1.0";
/** Giới hạn ký tự cho phản hồi gộp nhiều file. Một file đơn lẻ (vd ui.css ~30k) vẫn trả trọn. */
const CHARACTER_LIMIT = 60_000;

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

type ToolResult = { content: { type: "text"; text: string }[]; structuredContent?: Record<string, unknown> };

const text = (t: string): ToolResult => ({ content: [{ type: "text", text: t }] });
const json = (data: Record<string, unknown>): ToolResult => ({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }], structuredContent: data });

const fence = (path: string, code: string) => `\n### \`${path}\`\n\`\`\`${path.endsWith(".css") ? "css" : path.endsWith(".html") ? "html" : path.endsWith(".json") ? "json" : "tsx"}\n${code}\n\`\`\``;

const SCREEN_IDS = SCREENS.map((s) => s.id) as [string, ...string[]];
const ROLE_FILTER = ["all", "student", "lecturer", "evaluator", "admin", "public"] as const;
const CATEGORIES = ["layout", "action", "display", "chart", "feedback", "form", "data"] as const;

function createServer(): McpServer {
  const server = new McpServer({ name: NAME, version: VERSION }, { instructions: SERVER_INSTRUCTIONS });

  // ---------- Nguyên tắc & token ----------

  server.registerTool(
    "uefui_get_guidelines",
    {
      title: "Nguyên tắc sinh UI",
      description: `Trả về nguyên tắc sinh UI chuẩn của UEF Project Design (Markdown, tiếng Việt).
Gọi một lần ở đầu phiên với topic="all" trước khi viết bất kỳ màn hình nào.
Topics: workflow (quy trình dùng MCP), setup (cài kit vào dự án), visual, layout, copy (chữ trên UI), accessibility, data_honesty (không điểm giả, demo, bảo mật), charts, states (tải/trống/lỗi), roles.`,
      inputSchema: z.strictObject({
        topic: z.enum(["all", ...GUIDELINE_TOPICS]).default("all").describe("Mục cần đọc; 'all' để lấy toàn bộ")
      }),
      annotations: READ_ONLY
    },
    async ({ topic }) => text(guidelinesMarkdown(topic))
  );

  server.registerTool(
    "uefui_get_tokens",
    {
      title: "Design token",
      description: `Trả về design token (biến CSS --pd-*): màu nền/chữ/thương hiệu, tông trạng thái, màu biểu đồ đã kiểm tra mù màu, font, cỡ chữ, bo góc, khoảng cách, bóng.
format="css" trả nguyên file tokens.css để chép vào dự án; format="json" trả bảng { "--pd-primary": "#2a5bd7", ... } để tra cứu.
Trong mã luôn dùng var(--pd-…), không dùng mã màu rời.`,
      inputSchema: z.strictObject({
        format: z.enum(["css", "json"]).default("css").describe("'css' để chép file, 'json' để tra cứu")
      }),
      annotations: READ_ONLY
    },
    async ({ format }) => (format === "json" ? json({ tokens: tokensAsJson() }) : text(fence("src/styles/tokens.css", readKitFile("src/styles/tokens.css"))))
  );

  // ---------- Component ----------

  server.registerTool(
    "uefui_list_components",
    {
      title: "Danh mục component",
      description: `Liệt kê component React có sẵn trong kit (tên, file, công dụng, props, khi nào dùng/không dùng).
Dùng để chọn component trước khi viết UI; sau đó gọi uefui_get_component để lấy mã nguồn và ví dụ.`,
      inputSchema: z.strictObject({
        category: z.enum(["all", ...CATEGORIES]).default("all").describe("Lọc theo nhóm: layout, action, display, chart, feedback, form, data"),
        response_format: z.enum(["markdown", "json"]).default("markdown").describe("'markdown' để đọc, 'json' để xử lý")
      }),
      annotations: READ_ONLY
    },
    async ({ category, response_format }) => {
      const items = COMPONENTS.filter((c) => category === "all" || c.category === category);
      if (response_format === "json") return json({ count: items.length, components: items.map(({ example: _e, ...rest }) => rest) });
      return text(
        [`# Component (${items.length})`, ...items.map((c) => `- **${c.name}** (${c.category}, \`${c.file}\`): ${c.purpose}\n  - Props: ${c.props}\n  - Dùng khi: ${c.useWhen}${c.avoid ? `\n  - Tránh: ${c.avoid}` : ""}`)].join("\n")
      );
    }
  );

  server.registerTool(
    "uefui_get_component",
    {
      title: "Chi tiết component",
      description: `Lấy hướng dẫn + ví dụ + mã nguồn đầy đủ của 1–6 component trong kit.
names: tên trong uefui_list_components, vd ["KpiCard", "StackedBar", "ConfirmDialog"]. Tên ghép như "Banner / Toast" có thể gọi bằng "Banner".
include_source=false nếu chỉ cần props + ví dụ (nhanh hơn).`,
      inputSchema: z.strictObject({
        names: z.array(z.string().min(2).max(60)).min(1).max(6).describe('Tên component, vd ["KpiCard", "ConfirmDialog"]'),
        include_source: z.boolean().default(true).describe("Kèm mã nguồn file chứa component")
      }),
      annotations: READ_ONLY
    },
    async ({ names, include_source }) => {
      const found = names.map((n) => ({ n, doc: findComponent(n) }));
      const missing = found.filter((f) => !f.doc).map((f) => f.n);
      const docs = [...new Map(found.filter((f) => f.doc).map((f) => [f.doc!.name, f.doc!])).values()];
      if (!docs.length) throw new Error(`Không có component: ${missing.join(", ")}. Gọi uefui_list_components để xem tên hợp lệ (vd "KpiCard", "StackedBar").`);
      const parts = docs.map((c) => `## ${c.name}\n- File: \`${c.file}\`\n- Công dụng: ${c.purpose}\n- Props: ${c.props}\n- Dùng khi: ${c.useWhen}${c.avoid ? `\n- Tránh: ${c.avoid}` : ""}\n\n\`\`\`tsx\n${c.example}\n\`\`\``);
      if (missing.length) parts.unshift(`> Không tìm thấy: ${missing.join(", ")}. Gọi uefui_list_components để xem tên hợp lệ.`);
      if (include_source) {
        const omitted: string[] = [];
        let size = parts.join("\n").length;
        for (const file of [...new Set(docs.map((d) => d.file))]) {
          const block = fence(file, readKitFile(file));
          if (size + block.length > CHARACTER_LIMIT) omitted.push(file);
          else {
            parts.push(block);
            size += block.length;
          }
        }
        if (omitted.length) parts.push(`\n> Chưa kèm mã của ${omitted.map((f) => `\`${f}\``).join(", ")} để giữ phản hồi gọn; gọi uefui_get_kit_file với từng đường dẫn.`);
      }
      return text(parts.join("\n\n"));
    }
  );

  // ---------- Màn hình ----------

  server.registerTool(
    "uefui_list_screens",
    {
      title: "Danh sách màn hình chuẩn",
      description: `Liệt kê 13 màn hình mẫu (id, vai trò, route, file, mục đích). Dùng để tìm màn gần nhất với yêu cầu rồi gọi uefui_get_screen.
Ví dụ: cần "trang duyệt báo cáo" → bắt đầu từ registration-review (danh sách + chi tiết + quyết định có lý do).`,
      inputSchema: z.strictObject({
        role: z.enum(ROLE_FILTER).default("all").describe("Lọc theo vai trò"),
        response_format: z.enum(["markdown", "json"]).default("markdown")
      }),
      annotations: READ_ONLY
    },
    async ({ role, response_format }) => {
      const items = SCREENS.filter((s) => role === "all" || s.role.startsWith(role));
      if (response_format === "json") return json({ count: items.length, screens: items.map((s) => ({ id: s.id, title: s.title, role: s.role, route: s.route, file: s.file, purpose: s.purpose })) });
      return text([`# Màn hình (${items.length})`, ...items.map((s) => `- \`${s.id}\` — **${s.title}** · ${s.role} · \`${s.route}\`: ${s.purpose}`)].join("\n"));
    }
  );

  server.registerTool(
    "uefui_get_screen",
    {
      title: "Blueprint màn hình",
      description: `Lấy blueprint một màn hình chuẩn: wireframe ASCII, khối, component, quy tắc nghiệp vụ, trạng thái bắt buộc, chính sách chưa chốt, và (mặc định) mã React tham chiếu đầy đủ.
Dùng mã tham chiếu làm khuôn khi sinh màn tương tự; giữ nguyên cách dùng adapter, Resource, shell, nhãn trạng thái.`,
      inputSchema: z.strictObject({
        screen: z.enum(SCREEN_IDS).describe(`Id màn hình: ${SCREEN_IDS.join(", ")}`),
        include_code: z.boolean().default(true).describe("Kèm mã .tsx tham chiếu")
      }),
      annotations: READ_ONLY
    },
    async ({ screen, include_code }) => {
      const s = findScreen(screen);
      if (!s) throw new Error(`Không có màn "${screen}". Gọi uefui_list_screens.`);
      return text(screenMarkdown(s) + (include_code ? `\n\n## Mã tham chiếu${fence(s.file, readKitFile(s.file))}` : ""));
    }
  );

  server.registerTool(
    "uefui_scaffold_screen",
    {
      title: "Sinh khung màn hình mới",
      description: `Sinh file .tsx khung cho một màn MỚI theo chuẩn: shell đúng vai trò, PageHeader, <Resource> (tải/lỗi), trạng thái trống, ConfirmDialog/ReasonField, thông báo phân biệt bản thử (mock). Không chứa dữ liệu giả — các hàm TODO cần ánh xạ từ adapter.
kind: "dashboard" (KPI + 2 biểu đồ + việc cần làm), "list-detail" (danh sách + chi tiết + duyệt/từ chối có lý do), "form" (form + xác nhận gửi + xử lý 409).
Trả về mã + các bước đăng ký route/menu/adapter. Nếu màn giống một màn có sẵn, dùng uefui_get_screen thay vì tool này.`,
      inputSchema: z.strictObject({
        component_name: z.string().regex(/^[A-Z][A-Za-z0-9]{2,40}$/, "PascalCase, vd TopicCatalog").describe("Tên component PascalCase, vd \"TopicCatalog\""),
        title: z.string().min(2).max(80).describe("Tiêu đề trang tiếng Việt, vd \"Danh mục đề tài\""),
        subtitle: z.string().max(120).optional().describe("Một dòng phụ (tùy chọn)"),
        role: z.enum(["student", "lecturer", "evaluator", "admin"]).describe("Vai trò sở hữu màn"),
        kind: z.enum(["dashboard", "list-detail", "form"]).describe("Dạng màn"),
        route: z.string().regex(/^\/[a-z0-9\-/]*$/, "Đường dẫn chữ thường không dấu, vd /giang-vien/de-tai").describe("Route, vd \"/giang-vien/de-tai\""),
        adapter_method: z.string().regex(/^[a-z][A-Za-z0-9]{2,60}$/, "camelCase, vd getTopics").describe("Method đọc dữ liệu của DataAdapter, vd \"getReviewQueue\" (có sẵn) hoặc tên mới cần thêm")
      }),
      annotations: READ_ONLY
    },
    async (input) => {
      const r = scaffoldScreen(input);
      return text([`# Khung \`${r.filePath}\``, "## Các bước", ...r.steps.map((s, i) => `${i + 1}. ${s}`), fence(r.filePath, r.code)].join("\n"));
    }
  );

  // ---------- Nghiệp vụ ----------

  server.registerTool(
    "uefui_get_business_rules",
    {
      title: "Quy tắc nghiệp vụ",
      description: `Trả về quy tắc nghiệp vụ UI phải tuân theo cho một khu vực: concepts (phân biệt khái niệm), group (3–5 người), registration, topic_change, plan, task (chuyển trạng thái bằng hành động có tên), report_evidence (minh chứng riêng tư, quét), survey (ẩn danh), evaluation (rubric), result (chốt/mở lại), permissions, errors (400–500), pending_policies (điểm chưa chốt → "Chưa cấu hình").
include_source=true kèm mã domain (status.ts/rules.ts/…) để dùng đúng nhãn và hàm.`,
      inputSchema: z.strictObject({
        area: z.enum(["all", ...RULE_AREAS]).describe("Khu vực nghiệp vụ"),
        include_source: z.boolean().default(false).describe("Kèm mã nguồn domain liên quan")
      }),
      annotations: READ_ONLY
    },
    async ({ area, include_source }) => {
      const areas = area === "all" ? [...RULE_AREAS] : [area];
      const parts = areas.map((a) => rulesMarkdown(a));
      if (include_source) {
        const files = [...new Set(areas.flatMap((a) => BUSINESS_RULES[a].sources))];
        let size = parts.join("\n").length;
        const omitted: string[] = [];
        for (const f of files) {
          const block = fence(f, readKitFile(f));
          if (size + block.length > CHARACTER_LIMIT) omitted.push(f);
          else {
            parts.push(block);
            size += block.length;
          }
        }
        if (omitted.length) parts.push(`> Chưa kèm ${omitted.map((f) => `\`${f}\``).join(", ")}; gọi uefui_get_kit_file.`);
      }
      return text(parts.join("\n\n"));
    }
  );

  // ---------- Kit ----------

  server.registerTool(
    "uefui_list_kit_files",
    {
      title: "Danh sách file kit",
      description: `Liệt kê file trong UI kit React + Vite + TypeScript (đường dẫn tương đối, kích thước byte).
Dùng khi dựng dự án mới: lấy từng file bằng uefui_get_kit_file và ghi đúng đường dẫn. prefix để lọc, vd "src/ui/".`,
      inputSchema: z.strictObject({
        prefix: z.string().max(120).default("").describe('Lọc theo tiền tố đường dẫn, vd "src/screens/"')
      }),
      annotations: READ_ONLY
    },
    async ({ prefix }) => {
      const files = listKitFiles().filter((f) => f.path.startsWith(prefix.replace(/^\/+/, "")));
      if (!files.length) throw new Error(`Không có file nào bắt đầu bằng "${prefix}". Thử prefix "" hoặc "src/".`);
      return json({ count: files.length, total_bytes: files.reduce((a, f) => a + f.bytes, 0), files });
    }
  );

  server.registerTool(
    "uefui_get_kit_file",
    {
      title: "Đọc file kit",
      description: `Đọc nguyên văn một file trong kit, vd "src/ui/Charts.tsx", "src/styles/ui.css", "package.json". Đường dẫn lấy từ uefui_list_kit_files.`,
      inputSchema: z.strictObject({
        path: z.string().min(3).max(200).describe('Đường dẫn tương đối trong kit, vd "src/domain/status.ts"')
      }),
      annotations: READ_ONLY
    },
    async ({ path }) => text(fence(path.replace(/^\/+/, ""), readKitFile(path)))
  );

  // ---------- Review ----------

  server.registerTool(
    "uefui_review_code",
    {
      title: "Review mã UI",
      description: `Kiểm tra tự động mã UI (TSX/JSX/CSS) theo chuẩn: màu rời ngoài token, emoji, chữ IN HOA, onClick trên div, nút icon thiếu aria-label, ô nhập thiếu nhãn, đổi trạng thái bằng dropdown/kéo-thả, điểm/trọng số gán cứng, tính trung bình kết quả, % tiến độ, secret/storage key, console.log, stack trace, lộ danh tính khảo sát ẩn danh, alert/confirm, fetch trực tiếp, import mock, sĩ số cứng, nhãn nút chung chung, hành động quan trọng thiếu ConfirmDialog, thông báo không phân biệt mock.
Gọi sau khi viết xong mỗi file; sửa hết "error". Đây là kiểm tra theo mẫu, không thay review của người.`,
      inputSchema: z.strictObject({
        code: z.string().min(1).max(300_000).describe("Nội dung file cần kiểm tra"),
        filename: z.string().max(200).default("Component.tsx").describe('Tên/đường dẫn file, vd "src/screens/TopicCatalog.tsx" (ảnh hưởng luật cho css/adapters)'),
        response_format: z.enum(["markdown", "json"]).default("markdown")
      }),
      annotations: READ_ONLY
    },
    async ({ code, filename, response_format }) => {
      const r = reviewCode(code, filename);
      return response_format === "json" ? json({ ...r }) : text(reviewMarkdown(r));
    }
  );

  // ---------- Resources ----------

  server.registerResource(
    "uefui-guidelines",
    "uefui://guidelines",
    { title: "Nguyên tắc sinh UI", description: "Toàn bộ nguyên tắc (Markdown)", mimeType: "text/markdown" },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: "text/markdown", text: guidelinesMarkdown("all") }] })
  );

  server.registerResource(
    "uefui-tokens",
    "uefui://tokens.css",
    { title: "tokens.css", description: "Design token --pd-*", mimeType: "text/css" },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: "text/css", text: readKitFile("src/styles/tokens.css") }] })
  );

  server.registerResource(
    "uefui-kit-file",
    new ResourceTemplate("uefui://kit/{+path}", {
      list: async () => ({
        resources: listKitFiles().map((f) => ({ uri: `uefui://kit/${f.path}`, name: f.path, mimeType: f.path.endsWith(".css") ? "text/css" : "text/plain" }))
      })
    }),
    { title: "File trong kit", description: "Mã nguồn kit theo đường dẫn" },
    async (uri, { path }) => {
      const p = Array.isArray(path) ? path.join("/") : String(path);
      try {
        return { contents: [{ uri: uri.href, mimeType: p.endsWith(".css") ? "text/css" : "text/plain", text: readKitFile(p) }] };
      } catch {
        throw new ResourceNotFoundError(uri.href);
      }
    }
  );

  // ---------- Prompts ----------

  server.registerPrompt(
    "uefui_build_screen",
    {
      title: "Sinh màn hình chuẩn",
      description: "Quy trình sinh một màn hình theo chuẩn UEF Project Design",
      argsSchema: z.object({
        request: z.string().describe("Mô tả màn cần làm, vd \"Trang giảng viên xem danh sách báo cáo tuần\""),
        base_screen: completable(z.string().optional().describe("Màn mẫu gần nhất (tùy chọn)"), (value) => SCREEN_IDS.filter((id) => id.startsWith(value ?? "")))
      })
    },
    async ({ request, base_screen }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Sinh màn hình React cho UEF Project Design: ${request}

Làm theo thứ tự:
1. uefui_get_guidelines (topic="all").
2. ${base_screen ? `uefui_get_screen screen="${base_screen}"` : "uefui_list_screens, chọn màn gần nhất, rồi uefui_get_screen"} — giữ cách dùng shell, adapter, <Resource>, nhãn trạng thái.
3. uefui_get_business_rules cho khu vực liên quan.
4. Nếu là màn mới không giống màn nào: uefui_scaffold_screen để có khung.
5. Chỉ dùng component trong kit (uefui_get_component khi cần props). Màu chỉ qua var(--pd-*). Không dữ liệu giả, không điểm/công thức tự đặt.
6. Viết xong gọi uefui_review_code, sửa hết lỗi, rồi báo lại file đã tạo + các điểm "Chưa chốt".`
          }
        }
      ]
    })
  );

  server.registerPrompt(
    "uefui_review_ui",
    {
      title: "Review UI theo chuẩn",
      description: "Review một file UI theo chuẩn UEF Project Design",
      argsSchema: z.object({
        path: z.string().describe("Đường dẫn file cần review, vd src/screens/TopicCatalog.tsx")
      })
    },
    async ({ path }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Review file ${path} theo chuẩn UEF Project Design:
1. Đọc file, gọi uefui_review_code (filename="${path}") với nội dung file.
2. Đối chiếu thủ công thêm: có đủ trạng thái tải/trống/lỗi/thành công? Hành động quan trọng có ConfirmDialog? Nhãn trạng thái lấy từ status.ts? Có chỗ nào tự quyết chính sách chưa chốt (uefui_get_business_rules area="pending_policies")?
3. Liệt kê vấn đề theo mức độ, rồi sửa trực tiếp.`
          }
        }
      ]
    })
  );

  return server;
}

// ---------- Transport ----------

if (process.env.TRANSPORT === "http" || process.argv.includes("--http")) {
  const handler = createMcpHandler(createServer);
  const app = createMcpExpressApp();
  const nodeHandler = toNodeHandler(handler);
  app.all("/mcp", (req, res) => void nodeHandler(req, res, req.body));
  const port = Number(process.env.PORT ?? 3333);
  app.listen(port, "127.0.0.1", () => console.error(`${NAME} đang chạy tại http://127.0.0.1:${port}/mcp`));
} else {
  serveStdio(createServer);
  console.error(`${NAME} đang chạy qua stdio`);
}
