import type { FilterValues } from "./filter-utils";
export type CatalogPhase = "upcoming" | "ongoing" | "ended" | "unconfigured";
export const PHASE_LABELS: Record<CatalogPhase, string> = {
  upcoming: "Sắp diễn ra",
  ongoing: "Đang diễn ra",
  ended: "Đã kết thúc",
  unconfigured: "Chưa cấu hình",
};
export function displayDateTime(value?: string | null) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return (
    [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-") +
    "T" +
    String(d.getHours()).padStart(2, "0") +
    ":" +
    String(d.getMinutes()).padStart(2, "0")
  );
}
export function formDateTime(
  value: string,
  ...preserve: (string | null | undefined)[]
) {
  const d = new Date(value);
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ||
    Number.isNaN(d.getTime()) ||
    displayDateTime(d.toISOString()) !== value
  )
    throw Error("Vui lòng nhập ngày và giờ hợp lệ.");
  for (const p of preserve) if (p && value === displayDateTime(p)) return p;
  return d.toISOString();
}
export function weightText(value?: number | string | null) {
  if (value === undefined || value === null) return "";
  return typeof value === "number"
    ? value.toFixed(9).replace(/\.?0+$/, "")
    : value;
}
export function weightError(a: string, b: string) {
  const parse = (v: string) => {
    if (!/^\d+(?:\.\d{1,9})?$/.test(v)) return null;
    const [i, f = ""] = v.split(".");
    return BigInt(i) * 1000000000n + BigInt(f.padEnd(9, "0"));
  };
  const x = parse(a),
    y = parse(b);
  return x === null || y === null
    ? "Tỷ trọng phải là số không âm, tối đa 9 số thập phân."
    : x + y !== 1000000000n
      ? "Tổng hai tỷ trọng phải đúng bằng 1."
      : "";
}
export function periodError(start: string, end: string) {
  return !Number.isFinite(Date.parse(start)) ||
    !Number.isFinite(Date.parse(end))
    ? "Nhập đủ ngày bắt đầu và kết thúc."
    : Date.parse(start) >= Date.parse(end)
      ? "Ngày kết thúc phải sau ngày bắt đầu."
      : "";
}
export function courseDatesError(
  p: {
    startsAt: string;
    endsAt: string;
    selectionOpensAt: string;
    selectionClosesAt: string;
    finalDueAt: string;
  },
  s: { startsAt: string; endsAt: string },
) {
  const e = periodError(p.startsAt, p.endsAt);
  if (e) return e;
  const start = Date.parse(p.startsAt),
    end = Date.parse(p.endsAt),
    opens = Date.parse(p.selectionOpensAt),
    closes = Date.parse(p.selectionClosesAt),
    due = Date.parse(p.finalDueAt);
  if (start < Date.parse(s.startsAt) || end > Date.parse(s.endsAt))
    return "Thời gian lớp học phần phải nằm trong học kỳ đã chọn.";
  if (
    !Number.isFinite(opens) ||
    !Number.isFinite(closes) ||
    opens < start ||
    closes <= opens ||
    closes > end
  )
    return "Mốc chọn đề tài phải nằm trong lớp học phần và mở trước khi đóng.";
  if (!Number.isFinite(due) || due < closes || due > end)
    return "Hạn cuối phải từ lúc đóng chọn đề tài đến cuối lớp học phần.";
  return "";
}
export function catalogFilterError(
  v: FilterValues,
  entity: "semesters" | "courses",
) {
  const a = entity === "semesters" ? "minCourses" : "minStudents",
    b = entity === "semesters" ? "maxCourses" : "maxStudents";
  for (const k of [a, b])
    if (v[k] && (!/^\d+$/.test(v[k]) || Number(v[k]) > 100000))
      return "Số lượng phải là số nguyên từ 0 đến 100.000.";
  return v[a] && v[b] && Number(v[a]) > Number(v[b])
    ? "Số lượng từ không được lớn hơn số lượng đến."
    : "";
}
export function listPage(raw: string | null) {
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= 1 && n <= 1000000 ? n : 1;
}
