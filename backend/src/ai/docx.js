/**
 * Tạo tài liệu Word (.docx) từ nội dung hội thoại AI.
 *
 * Tự dựng gói Open XML bằng JSZip nên không cần thư viện ngoài lạ và không
 * gọi dịch vụ bên ngoài. Nội dung chỉ chứa dữ liệu người dùng đã nhập.
 */
import JSZip from "jszip";

const escapeXml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

/** Bỏ ký tự điều khiển không hợp lệ trong XML. */
const CONTROL_CHARS = new RegExp(
  "[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F]",
  "g",
);
const clean = (value) => String(value ?? "").replace(CONTROL_CHARS, "");

function paragraph(text, style = "") {
  const properties = style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : "";
  return `<w:p>${properties}<w:r><w:t xml:space="preserve">${escapeXml(
    clean(text),
  )}</w:t></w:r></w:p>`;
}

function heading(text, level = 1) {
  return paragraph(text, `Heading${level}`);
}

/**
 * @param {{title: string, sections?: {title?: string, paragraphs: string[]}[], tables?: {headings: string[], rows: string[][]}[]}} document
 * @returns {Promise<Buffer>}
 */
export async function buildDocx(document) {
  const zip = new JSZip();
  const body = [];
  body.push(heading(document.title ?? "Tài liệu tổng hợp", 1));
  for (const section of document.sections ?? []) {
    if (section.title) body.push(heading(section.title, 2));
    for (const line of section.paragraphs ?? [])
      if (line && String(line).trim()) body.push(paragraph(line));
  }
  for (const table of document.tables ?? []) {
    const rows = [table.headings, ...table.rows]
      .map(
        (row) =>
          `<w:tr>${row
            .map(
              (cell) =>
                `<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr>${paragraph(
                  cell,
                )}</w:tc>`,
            )
            .join("")}</w:tr>`,
      )
      .join("");
    body.push(
      `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/></w:tblPr>${rows}</w:tbl>`,
    );
  }
  body.push(
    paragraph(
      "Tài liệu do Trợ lý AI tổng hợp từ nội dung trong hệ thống. Người dùng chịu trách nhiệm kiểm tra nội dung trước khi sử dụng.",
    ),
  );
  const documentXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join(
      "",
    )}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`;
  zip.file("[Content_Types].xml", contentTypes());
  zip.file("_rels/.rels", rootRels());
  zip.file(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  );
  zip.file("word/document.xml", documentXml);
  zip.file("word/styles.xml", styles());
  return zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
  });
}

function contentTypes() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;
}

function rootRels() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
}

function styles() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style></w:styles>`;
}
