import { extname } from "node:path";
import readWorkbook from "read-excel-file/node";
import mammoth from "mammoth";
import { z } from "zod";
import { AppError } from "../lib/errors.js";

const MAX_CANDIDATES = 1000;
const emailInput = z.email();
const emailHeaders = new Set([
  "email",
  "e mail",
  "gmail",
  "thu dien tu",
  "dia chi email",
]);
const codeHeaders = new Set([
  "mssv",
  "ma sinh vien",
  "ma giang vien",
  "ma tai khoan",
  "account id",
]);
const accountHeaders = new Set(["tai khoan", "account", "username"]);

const clean = (value) =>
  String(value ?? "")
    .replace(/^\uFEFF/, "")
    .replace(/^["'`([{<]+|["'`\])}>.,:;]+$/g, "")
    .trim();

const key = (value) =>
  clean(value)
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");

const looksLikeCode = (value) => {
  const text = clean(value);
  return (
    text.length >= 4 &&
    text.length <= 30 &&
    /\d/.test(text) &&
    /^[\p{L}\d._-]+$/u.test(text)
  );
};

function addCandidate(items, raw, source, forcedKind) {
  const value = clean(raw);
  if (!value) return;
  const email = emailInput.safeParse(value.toLowerCase());
  if (email.success) {
    items.push({ kind: "email", value: email.data, source });
    return;
  }
  if (forcedKind === "email" || value.includes("@")) {
    items.push({ kind: "invalid", value, source });
    return;
  }
  if ((forcedKind === "code" || forcedKind === "account") && looksLikeCode(value))
    items.push({ kind: "code", value: value.toUpperCase(), source });
}

function candidatesFromRows(rows, sourceName, items) {
  const limited = rows.slice(0, 5000);
  let headerIndex = -1;
  let columns = [];
  for (let rowIndex = 0; rowIndex < Math.min(limited.length, 20); rowIndex++) {
    const found = limited[rowIndex]
      .map((cell, columnIndex) => {
        const header = key(cell);
        if (emailHeaders.has(header)) return { columnIndex, kind: "email" };
        if (codeHeaders.has(header)) return { columnIndex, kind: "code" };
        if (accountHeaders.has(header)) return { columnIndex, kind: "account" };
        return null;
      })
      .filter(Boolean);
    if (found.length) {
      headerIndex = rowIndex;
      columns = found;
      break;
    }
  }

  for (let rowIndex = 0; rowIndex < limited.length; rowIndex++) {
    const row = limited[rowIndex] ?? [];
    const source = `${sourceName} · dòng ${rowIndex + 1}`;
    if (headerIndex < 0)
      for (const cell of row) {
        const text = clean(cell);
        for (const token of text.match(/[^\s,;|]+@[^\s,;|]+/g) ?? [])
          addCandidate(items, token, source, "email");
      }
    if (headerIndex >= 0 && rowIndex > headerIndex) {
      for (const column of columns)
        addCandidate(items, row[column.columnIndex], source, column.kind);
    } else if (headerIndex < 0) {
      for (const cell of row)
        if (looksLikeCode(cell)) addCandidate(items, cell, source, "code");
    }
  }
}

const textRows = (buffer) =>
  buffer
    .toString("utf8")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.split(/\t|;|,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)/));

function validateContainer(file, extension) {
  if (!file?.buffer?.length)
    throw new AppError(422, "ROSTER_FILE_REQUIRED", "Hãy chọn tệp danh sách cần đối chiếu.");
  if ([".xlsx", ".docx"].includes(extension)) {
    const signature = file.buffer.subarray(0, 2).toString("ascii");
    if (signature !== "PK")
      throw new AppError(422, "ROSTER_FILE_INVALID", "Tệp Office không đúng định dạng ZIP Open XML.");
  } else if (file.buffer.includes(0)) {
    throw new AppError(422, "ROSTER_FILE_INVALID", "Tệp văn bản chứa dữ liệu nhị phân không hợp lệ.");
  }
}

export async function extractRosterCandidates(file) {
  const extension = extname(file?.originalname ?? "").toLowerCase();
  if (![".xlsx", ".docx", ".csv", ".txt"].includes(extension))
    throw new AppError(
      422,
      "ROSTER_FILE_TYPE",
      "Chỉ hỗ trợ XLSX, DOCX, CSV hoặc TXT. Hãy lưu tệp DOC/XLS cũ sang định dạng mới.",
    );
  validateContainer(file, extension);

  const items = [];
  const warnings = [];
  try {
    if (extension === ".xlsx") {
      const sheets = await readWorkbook(file.buffer);
      for (const sheet of sheets)
        candidatesFromRows(sheet.data, sheet.sheet || "Trang tính", items);
    } else if (extension === ".docx") {
      const result = await mammoth.extractRawText(
        { buffer: file.buffer },
        { externalFileAccess: false },
      );
      const lines = result.value.split(/\r?\n/);
      for (let index = 0; index < lines.length; index++) {
        const source = `Tài liệu Word · dòng ${index + 1}`;
        for (const token of lines[index].match(/[^\s,;|]+@[^\s,;|]+/g) ?? [])
          addCandidate(items, token, source, "email");
        const code = lines[index].match(
          /(?:mssv|mã\s+sinh\s+viên|ma\s+sinh\s+vien|mã\s+tài\s+khoản|ma\s+tai\s+khoan)\s*[:\-]?\s*([\p{L}\d._-]{4,30})/iu,
        );
        if (code) addCandidate(items, code[1], source, "code");
      }
      if (result.messages.length)
        warnings.push("Một số định dạng trình bày trong Word đã được bỏ qua khi đọc danh sách.");
    } else {
      candidatesFromRows(textRows(file.buffer), "Danh sách", items);
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(
      422,
      "ROSTER_FILE_PARSE",
      "Không đọc được tệp. Hãy kiểm tra tệp không bị hỏng và dùng đúng định dạng.",
    );
  }

  if (!items.length)
    throw new AppError(
      422,
      "ROSTER_EMPTY",
      "Không tìm thấy email hoặc mã tài khoản trong tệp.",
    );
  if (items.length > MAX_CANDIDATES)
    throw new AppError(
      422,
      "ROSTER_TOO_MANY",
      `Tệp có quá ${MAX_CANDIDATES} dòng tài khoản. Hãy chia thành nhiều lần nhập.`,
    );
  return {
    file: { name: file.originalname, size: file.size, format: extension.slice(1).toUpperCase() },
    candidates: items,
    warnings,
  };
}
