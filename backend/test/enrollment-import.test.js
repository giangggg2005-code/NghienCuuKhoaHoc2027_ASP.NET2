import assert from "node:assert/strict";
import test from "node:test";
import JSZip from "jszip";
import { extractRosterCandidates } from "../src/academics/enrollment-import.js";

const upload = (name, buffer) => ({
  originalname: name,
  buffer,
  size: buffer.length,
});

async function xlsxBuffer() {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  );
  zip.file(
    "xl/workbook.xml",
    `<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Danh sách lớp" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  );
  zip.file(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
  );
  zip.file(
    "xl/worksheets/sheet1.xml",
    `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Email</t></is></c><c r="B1" t="inlineStr"><is><t>MSSV</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>student@uef.edu.vn</t></is></c><c r="B2" t="inlineStr"><is><t>23501234</t></is></c></row></sheetData></worksheet>`,
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

async function docxBuffer() {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Email: lecturer@uef.edu.vn</w:t></w:r></w:p><w:p><w:r><w:t>MSSV: 23505678</w:t></w:r></w:p></w:body></w:document>`,
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

test("roster parser reads email and account codes from CSV and rejects legacy formats", async () => {
  const csv = Buffer.from("Email;MSSV\nstudent@uef.edu.vn;23501234\nbad@email;23504321");
  const result = await extractRosterCandidates(upload("roster.csv", csv));
  assert.deepEqual(
    result.candidates.map((x) => [x.kind, x.value]),
    [
      ["email", "student@uef.edu.vn"],
      ["code", "23501234"],
      ["invalid", "bad@email"],
      ["code", "23504321"],
    ],
  );
  await assert.rejects(
    extractRosterCandidates(upload("legacy.xls", Buffer.from("legacy"))),
    (error) => error.code === "ROSTER_FILE_TYPE",
  );
});

test("roster parser reads all worksheets from XLSX without executing formulas", async () => {
  const result = await extractRosterCandidates(upload("roster.xlsx", await xlsxBuffer()));
  assert.ok(result.candidates.some((x) => x.value === "student@uef.edu.vn"));
  assert.ok(result.candidates.some((x) => x.value === "23501234"));
  assert.equal(result.file.format, "XLSX");
});

test("roster parser extracts plain identity text from DOCX without external access", async () => {
  const result = await extractRosterCandidates(upload("roster.docx", await docxBuffer()));
  assert.ok(result.candidates.some((x) => x.value === "lecturer@uef.edu.vn"));
  assert.ok(result.candidates.some((x) => x.value === "23505678"));
  assert.equal(result.file.format, "DOCX");
});
