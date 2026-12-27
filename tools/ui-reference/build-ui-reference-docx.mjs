/**
 * Sinh tài liệu Word tổng hợp toàn bộ mã nguồn giao diện của frontend.
 *
 * Chạy bằng CLI, không phải route HTTP:
 *   npm --prefix tools/ui-reference run build
 *
 * Tài liệu xuất ra ngoài dự án (mặc định ổ D:) vì đây là bản giao diện để
 * đối chiếu, không phải mã nguồn thuộc dự án. Chỉ định nơi lưu khác:
 *   npm --prefix tools/ui-reference run build --out D:\thu-muc
 *
 * Tài liệu chỉ chứa mã nguồn trong repo, không gửi đi nơi khác.
 */
import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { join, relative, sep, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";
import { FLOWS, SCREENS } from "./ui-reference-data.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const frontend = join(root, "frontend", "src");
const outputDir = resolve(process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : "D:/");
const outputFile = join(outputDir, "Giao_dien_toan_bo_ma_nguon.docx");

/* ------------------------------------------------------------------ */
/* Thu thập mã nguồn                                                    */
/* ------------------------------------------------------------------ */

/** Thứ tự ưu tiên khi duyệt thư mục: tên gọn trước, file giao diện sau. */
async function collect(dir, files = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name, "vi"));
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await collect(full, files);
    else if (/\.(tsx?|css)$/.test(entry.name)) files.push(full);
  }
  return files;
}

/** Nhóm file theo vai trò để người đọc dễ định vị. */
const GROUPS = [
  { key: "tokens", title: "1. Design token và nền tảng chuyển động", match: (p) => /styles[\\/](tokens|motion|motion-interactive)\.css$/.test(p) },
  { key: "ui-kit", title: "2. Bộ component giao diện dùng chung (ui/)", match: (p) => /[\\/]ui[\\/]/.test(p) },
  { key: "shell", title: "3. Khung ứng dụng, điều hướng và vai trò", match: (p) => /[\\/](ui[\\/]AppShell|navigation[\\/]|layouts|App)\.tsx?$/.test(p) || /styles[\\/](shell|workspace-header|workspace-layout)\.css$/.test(p) },
  { key: "styles", title: "4. Toàn bộ stylesheet giao diện", match: (p) => /styles[\\/].*\.css$/.test(p) },
  { key: "workspace", title: "5. Màn hình nghiệp vụ trong không gian làm việc (workspace/)", match: (p) => /[\\/]workspace[\\/].*\.tsx?$/.test(p) },
  { key: "features", title: "6. Tính năng theo vai trò (features/)", match: (p) => /[\\/]features[\\/].*\.tsx?$/.test(p) },
  { key: "screens", title: "7. Màn hình đăng ký và bảng điều khiển (screens/)", match: (p) => /[\\/]screens[\\/].*\.tsx?$/.test(p) },
  { key: "adapters", title: "8. Lớp giao tiếp API và kiểu dữ liệu (adapters/, domain/, contracts/)", match: (p) => /[\\/](adapters|domain|contracts)[\\/].*\.tsx?$/.test(p) },
  { key: "hooks", title: "9. Hook và tiện ích dùng chung (hooks/, ui/chart-utils, ui/motion-utils)", match: (p) => /[\\/]hooks[\\/].*\.tsx?$/.test(p) || /ui[\\/](chart-utils|motion-utils)\.ts$/.test(p) },
];

function groupOf(path) {
  const rel = relative(frontend, path).split(sep).join("/");
  for (const group of GROUPS) if (group.match(rel)) return group;
  return { key: "other", title: "10. Mã nguồn còn lại" };
}

/* ------------------------------------------------------------------ */
/* Dựng Open XML                                                       */
/* ------------------------------------------------------------------ */

const escapeXml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const CONTROL = new RegExp("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F]", "g");
const clean = (value) => String(value ?? "").replace(CONTROL, "");

function run(text, { size = 18, bold = false, mono = false, color = "1F2933" } = {}) {
  const font = mono
    ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>'
    : '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>';
  const props =
    `<w:rPr>${font}${bold ? "<w:b/>" : ""}` +
    `<w:color w:val="${color}"/><w:sz w:val="${size}"/></w:rPr>`;
  return `<w:r>${props}<w:t xml:space="preserve">${escapeXml(clean(text))}</w:t></w:r>`;
}

function paragraph(text, opts = {}) {
  const { align, spacing, indent, shade, border, style, keepNext } = opts;
  const props = [];
  if (style) props.push(`<w:pStyle w:val="${style}"/>`);
  if (shade) props.push(`<w:shd w:val="clear" w:color="auto" w:fill="${shade}"/>`);
  if (border)
    props.push(
      '<w:pBdr><w:left w:val="single" w:sz="24" w:space="6" w:color="4C6EF5"/></w:pBdr>',
    );
  if (indent) props.push(`<w:ind w:left="${indent}"/>`);
  if (align) props.push(`<w:jc w:val="${align}"/>`);
  if (keepNext) props.push("<w:keepNext/>");
  props.push(
    `<w:spacing w:before="${spacing?.before ?? 0}" w:after="${spacing?.after ?? 0}" w:line="${spacing?.line ?? 240}" w:lineRule="auto"/>`,
  );
  return `<w:p><w:pPr>${props.join("")}</w:pPr>${run(text, opts)}</w:p>`;
}

function heading(text, level) {
  return paragraph(text, {
    style: `Heading${level}`,
    size: level === 1 ? 34 : level === 2 ? 26 : 22,
    bold: true,
    color: level === 1 ? "1B2A4A" : "23407A",
    spacing: { before: level === 1 ? 0 : 280, after: 140 },
    keepNext: true,
  });
}

/** Danh sách gạch đầu dòng. */
function bullets(items, opts = {}) {
  const { indent = 360 } = opts;
  return items
    .map(
      (item) =>
        `<w:p><w:pPr><w:ind w:left="${indent}" w:hanging="200"/>` +
        `<w:spacing w:before="0" w:after="40" w:line="240" w:lineRule="auto"/></w:pPr>` +
        run("• " + item, { size: 19, color: "24303F" }) +
        `</w:p>`,
    )
    .join("");
}

/** Danh sách đánh số. */
function numbered(items, opts = {}) {
  const { indent = 420 } = opts;
  return items
    .map(
      (item, index) =>
        `<w:p><w:pPr><w:ind w:left="${indent}" w:hanging="260"/>` +
        `<w:spacing w:before="0" w:after="40" w:line="240" w:lineRule="auto"/></w:pPr>` +
        run(`${index + 1}. ${item}`, { size: 19, color: "24303F" }) +
        `</w:p>`,
    )
    .join("");
}

/** Đoạn mã nguồn: nền xám, chữ đẳng khoảng, giữ nguyên khoảng trắng. */
function codeBlock(code, lang) {
  const lines = code.split("\n");
  const body = lines
    .map((line) => {
      const props =
        '<w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F4F6FA"/>' +
        '<w:spacing w:before="0" w:after="0" w:line="200" w:lineRule="auto"/>' +
        '<w:ind w:left="120"/></w:pPr>';
      const text = line.trim().length ? line : " ";
      return `<w:p>${props}${run(text, { size: 15, mono: true, color: "24303F" })}</w:p>`;
    })
    .join("");
  return (
    body +
    paragraph(`// ---- hết tệp ${lang} ----`, {
      size: 14,
      mono: true,
      color: "7A8794",
      shading: "F4F6FA",
      indent: 120,
      spacing: { after: 200 },
    })
  );
}

function table(rows, widths) {
  const grid = widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("");
  const body = rows
    .map(
      (row, r) =>
        `<w:tr>${row
          .map(
            (cell, c) =>
              `<w:tc><w:tcPr><w:tcW w:w="${widths[c]}" w:type="dxa"/>` +
              (r === 0
                ? '<w:shd w:val="clear" w:color="auto" w:fill="E8EDF7"/>'
                : "") +
              `<w:vAlign w:val="top"/></w:tcPr>` +
              paragraph(String(cell ?? ""), {
                size: 17,
                bold: r === 0,
                color: r === 0 ? "1B2A4A" : "24303F",
                spacing: { before: 40, after: 40 },
              }) +
              "</w:tc>",
          )
          .join("")}</w:tr>`,
    )
    .join("");
  return (
    `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/>` +
    `<w:tblBorders>` +
    ["top", "left", "bottom", "right", "insideH", "insideV"]
      .map(
        (side) =>
          `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="C6D0E3"/>`,
      )
      .join("") +
    `</w:tblBorders></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${body}</w:tbl>` +
    paragraph("", { spacing: { after: 160 } })
  );
}

function contentTypes() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`;
}

function rootRels() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
}

function documentRels() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>`;
}

function styles() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="20"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:styleId="Normal" w:default="1"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="34"/><w:color w:val="1B2A4A"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/><w:color w:val="23407A"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:pPr><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="22"/><w:color w:val="23407A"/></w:rPr></w:style><w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="C6D0E3"/><w:left w:val="single" w:sz="4" w:space="0" w:color="C6D0E3"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="C6D0E3"/><w:right w:val="single" w:sz="4" w:space="0" w:color="C6D0E3"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="C6D0E3"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="C6D0E3"/></w:tblBorders></w:tblPr></w:style></w:styles>`;
}

function numbering() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
}

/* ------------------------------------------------------------------ */
/* Sinh tài liệu                                                        */
/* ------------------------------------------------------------------ */

const files = await collect(frontend);
const grouped = new Map();
for (const file of files) {
  const group = groupOf(file);
  if (!grouped.has(group.key)) grouped.set(group.key, { title: group.title, files: [] });
  grouped.get(group.key).files.push(file);
}

const body = [];
body.push(
  heading("Toàn bộ mã nguồn giao diện — Hệ thống Project Design UEF", 1),
  paragraph(
    "Tài liệu này gom nguyên văn mã nguồn giao diện (React + TypeScript + CSS) của dự án, được xuất tự động từ thư mục frontend/src tại thời điểm chạy script. Dùng làm tài liệu đối chiếu khi thiết kế lại hoặc bàn giao giao diện.",
    { spacing: { after: 160 } },
  ),
  paragraph(
    `Tổng số tệp: ${files.length}. Stack: React 19 + TypeScript + Vite, CSS thuần với design token --pd-*, không dùng thư viện giao diện ngoài, không dùng emoji.`,
    { spacing: { after: 120 } },
  ),
  paragraph(
    `Tài liệu gồm ba phần: Phần A mô tả ${FLOWS.length} luồng nghiệp vụ theo vai trò; Phần B liệt kê ${SCREENS.length} màn hình với chức năng giao diện, endpoint API và mã nguồn đầy đủ của từng màn hình; Phần C chứa các tệp giao diện còn lại.`,
    { spacing: { after: 240 } },
  ),
);

body.push(heading("Mục lục nhóm tệp", 2));
body.push(
  table(
    [
      ["Nhóm", "Số tệp", "Phạm vi"],
      ...GROUPS.map((group) => [
        group.title.replace(/^\d+\.\s*/, ""),
        String(grouped.get(group.key)?.files.length ?? 0),
        group.match.toString().length ? "xem mục tương ứng bên dưới" : "",
      ]),
    ],
    [3400, 900, 4000],
  ),
);

body.push(
  heading("Phần A. Luồng nghiệp vụ đầy đủ theo vai trò", 1),
  paragraph(
    "Mỗi luồng mô tả mục tiêu nghiệp vụ, các bước người dùng thực hiện, quy tắc ràng buộc và các màn hình liên quan. Danh sách màn hình ở Phần B tra cứu theo tên.",
    { spacing: { after: 200 } },
  ),
);

body.push(heading("A.0. Danh mục luồng nghiệp vụ", 2));
body.push(
  table(
    [
      ["Luồng", "Số bước", "Màn hình liên quan"],
      ...FLOWS.map((flow) => [
        flow.title.replace(/^\d+\.\s*/, ""),
        String(flow.steps.length),
        flow.screens.join("; "),
      ]),
    ],
    [2600, 800, 4900],
  ),
);

for (const flow of FLOWS) {
  body.push(heading(flow.title, 2));
  body.push(
    paragraph("Mục đích và phạm vi", {
      bold: true,
      size: 19,
      color: "1B2A4A",
      spacing: { before: 60, after: 60 },
    }),
  );
  body.push(
    paragraph(flow.detail, {
      size: 19,
      color: "24303F",
      spacing: { after: 140 },
      indent: 180,
    }),
  );
  body.push(
    paragraph("Các bước thực hiện", {
      bold: true,
      size: 19,
      color: "1B2A4A",
      spacing: { before: 100, after: 60 },
    }),
  );
  body.push(numbered(flow.steps));
  body.push(
    paragraph("Quy tắc và ràng buộc nghiệp vụ", {
      bold: true,
      size: 19,
      color: "1B2A4A",
      spacing: { before: 140, after: 60 },
    }),
  );
  body.push(bullets(flow.rules));
  body.push(
    paragraph(`Màn hình liên quan: ${flow.screens.join("; ")}`, {
      size: 17,
      color: "5A6B7C",
      shade: "F4F6FA",
      border: true,
      spacing: { before: 60, after: 220 },
    }),
  );
}

body.push(
  heading("Phần B. Danh mục màn hình và chức năng giao diện", 1),
  paragraph(
    "Mỗi màn hình gồm URL nội bộ và công khai, vai trò được phép, danh sách chức năng người dùng nhìn thấy trên giao diện, endpoint API thật được gọi, hộp thoại dùng trong màn hình và mã nguồn đầy đủ ngay dưới mô tả.",
    { spacing: { after: 200 } },
  ),
);

body.push(heading("B.0. Danh mục nhanh theo nhóm chức năng", 2));
const screenGroups = [...new Set(SCREENS.map((screen) => screen.group))];
body.push(
  table(
    [
      ["Nhóm", "Số màn hình", "Danh sách màn hình"],
      ...screenGroups.map((group) => [
        group,
        String(SCREENS.filter((screen) => screen.group === group).length),
        SCREENS.filter((screen) => screen.group === group)
          .map((screen) => screen.name)
          .join("; "),
      ]),
    ],
    [1900, 900, 5500],
  ),
);

for (const group of screenGroups) {
  body.push(heading(`B. ${group}`, 2));
  for (const screen of SCREENS.filter((item) => item.group === group)) {
    body.push(heading(`${screen.name} — ${screen.component}`, 3));
    body.push(
      table(
        [
          ["Thuộc tính", "Giá trị"],
          ["URL nội bộ", screen.internal],
          ["URL công khai", screen.public],
          ["Vai trò được phép", screen.roles],
          ["Tệp mã nguồn", `frontend/src/${screen.file}`],
          ["Hộp thoại và bảng điều khiển", screen.modals],
        ],
        [2600, 5700],
      ),
    );
    body.push(
      paragraph("Chức năng hiển thị trên giao diện", {
        bold: true,
        size: 19,
        color: "1B2A4A",
        spacing: { before: 120, after: 60 },
      }),
    );
    body.push(bullets(screen.features));
    body.push(
      paragraph("Dữ liệu gọi từ API", {
        bold: true,
        size: 19,
        color: "1B2A4A",
        spacing: { before: 140, after: 60 },
      }),
    );
    body.push(bullets(screen.api));

    for (const rel of screen.file.split(" và ")) {
      const target = join(frontend, rel.trim());
      const code = await readFile(target, "utf8");
      body.push(
        paragraph(`Mã nguồn: frontend/src/${rel.trim()}`, {
          size: 18,
          bold: true,
          color: "23407A",
          shade: "EDF1FA",
          spacing: { before: 200, after: 60 },
          keepNext: true,
        }),
      );
      body.push(
        paragraph(
          `${code.split("\n").length} dòng · ${(Buffer.byteLength(code, "utf8") / 1024).toFixed(1)} KB`,
          {
            size: 16,
            color: "7A8794",
            spacing: { after: 80 },
            keepNext: true,
          },
        ),
      );
      body.push(codeBlock(code, rel.trim()));
    }
  }
}

body.push(
  heading("Phần C. Quy tắc bắt buộc khi tái thiết kế", 2),
  paragraph(
    "1. Mọi màu, đổ bóng, kính mờ và gradient phải lấy từ token --pd-* trong styles/tokens.css và styles/ui.css; không khai báo hex hay gradient thô trong component.",
    { border: true, shade: "F4F6FA", spacing: { after: 80 } },
  ),
  paragraph(
    "2. Mọi chuyển động phải tắt hoàn toàn khi người dùng bật prefers-reduced-motion: reduce.",
    { border: true, shade: "F4F6FA", spacing: { after: 80 } },
  ),
  paragraph(
    "3. Không hiển thị phần trăm tiến độ thô; dùng số đếm dạng x/y.",
    { border: true, shade: "F4F6FA", spacing: { after: 80 } },
  ),
  paragraph(
    "4. Tiêu đề bảng dùng câu viết thường, không ép chữ hoa toàn bộ.",
    { border: true, shade: "F4F6FA", spacing: { after: 80 } },
  ),
  paragraph(
    "5. Giữ nguyên URL, quyền theo vai trò và hợp đồng API hiện hành khi thay đổi bố cục.",
    { border: true, shade: "F4F6FA", spacing: { after: 80 } },
  ),
  paragraph(
    "6. Không hiển thị banner dữ liệu mẫu hoặc chế độ xem thử trong không gian làm việc.",
    { border: true, shade: "F4F6FA", spacing: { after: 240 } },
  ),
);

const embeddedFiles = new Set(
  SCREENS.flatMap((screen) =>
    screen.file.split(" và ").map((rel) => join(frontend, rel.trim())),
  ),
);

for (const group of GROUPS) {
  const entry = grouped.get(group.key);
  if (!entry?.files.length) continue;
  const remaining = entry.files.filter((file) => !embeddedFiles.has(file));
  if (!remaining.length) continue;
  body.push(heading(`${group.title} (tệp chưa nêu ở Phần B)`, 2));
  for (const file of remaining) {
    const rel = relative(frontend, file).split(sep).join("/");
    const code = await readFile(file, "utf8");
    const lineCount = code.split("\n").length;
    body.push(
      paragraph(`Tệp: frontend/src/${rel}`, {
        style: "Heading3",
        size: 20,
        bold: true,
        color: "23407A",
        spacing: { before: 240, after: 60 },
        keepNext: true,
      }),
    );
    body.push(
      paragraph(`${lineCount} dòng · ${(Buffer.byteLength(code, "utf8") / 1024).toFixed(1)} KB`, {
        size: 16,
        color: "7A8794",
        spacing: { after: 100 },
        keepNext: true,
      }),
    );
    body.push(codeBlock(code, rel));
  }
}

body.push(
  heading("Ghi chú bàn giao", 2),
  paragraph(
    "Tài liệu được sinh bằng script scripts/build-ui-reference-docx.mjs trong backend. Chạy lại lệnh sau để cập nhật khi giao diện thay đổi (tài liệu xuất ra ổ D, ngoài dự án):",
    { spacing: { after: 80 } },
  ),
  codeBlock(
    "cd backend\nnpm --prefix tools/ui-reference run build",
    "terminal",
  ),
  paragraph(
    "Nội dung trong tài liệu là mã nguồn của dự án; người nhận tài liệu phải tự kiểm tra trước khi dùng.",
    { spacing: { after: 0 } },
  ),
);

const documentXml =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join(
    "",
  )}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/><w:cols w:num="1"/></w:sectPr></w:body></w:document>`;

const zip = new JSZip();
zip.file("[Content_Types].xml", contentTypes());
zip.file("_rels/.rels", rootRels());
zip.file("word/_rels/document.xml.rels", documentRels());
zip.file("word/document.xml", documentXml);
zip.file("word/styles.xml", styles());
zip.file("word/numbering.xml", numbering());

const buffer = await zip.generateAsync({
  type: "nodebuffer",
  compression: "DEFLATE",
});

try {
  await mkdir(outputDir, { recursive: true });
} catch (error) {
  // Ổ đĩa gốc đã tồn tại nên không cần tạo mới; bỏ qua lỗi quyền ghi.
  if (error.code !== "EPERM" && error.code !== "EEXIST") throw error;
}
await writeFile(outputFile, buffer);
console.log(
  `Đã tạo ${relative(root, outputFile)} (${files.length} tệp, ${(buffer.length / 1024 / 1024).toFixed(2)} MB).`,
);
