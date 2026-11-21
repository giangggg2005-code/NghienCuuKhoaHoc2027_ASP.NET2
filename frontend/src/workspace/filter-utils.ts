export type FilterValues = Record<string, string>;
function validDate(value: string) {
  const d = new Date(value.includes("T") ? value : value + "T00:00:00");
  return (
    /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?)?$/.test(value) &&
    !Number.isNaN(d.getTime()) &&
    [
      String(d.getFullYear()).padStart(4, "0"),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-") === value.slice(0, 10)
  );
}
export function filterError(values: FilterValues) {
  const { from, to } = values;
  if (from && !validDate(from)) return "Ngày bắt đầu không hợp lệ.";
  if (to && !validDate(to)) return "Ngày kết thúc không hợp lệ.";
  if (from && to && Date.parse(from) > Date.parse(to))
    return "Ngày bắt đầu không được sau ngày kết thúc.";
  return "";
}
/** Các trường ngày của danh sách dùng local midnight, kết thúc exclusive ngày kế tiếp. */
export function listingQuery(values: FilterValues): FilterValues {
  const next = { ...values };
  for (const key of ["from", "to"]) {
    const value = values[key];
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !validDate(value))
      continue;
    const d = new Date(value + "T00:00:00");
    if (key === "to") d.setDate(d.getDate() + 1);
    next[key] = d.toISOString();
  }
  return next;
}
export function quickPeriod(kind: string, now = new Date()) {
  const key = (d: Date) =>
    [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-");
  let from = new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    to = new Date(from);
  if (kind === "week") {
    from.setDate(from.getDate() - ((from.getDay() + 6) % 7));
    to = new Date(from);
    to.setDate(to.getDate() + 6);
  }
  if (kind === "month") {
    from = new Date(now.getFullYear(), now.getMonth(), 1);
    to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  }
  return { from: key(from), to: key(to) };
}
