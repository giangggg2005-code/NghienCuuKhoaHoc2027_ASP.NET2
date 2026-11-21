export function matchesText(
  search: string | undefined,
  ...values: (string | null | undefined)[]
) {
  const normalize = (v: string) =>
    v
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLocaleLowerCase("vi")
      .trim();
  const query = normalize(search ?? "");
  if (!query) return true;
  const text = normalize(values.filter(Boolean).join(" "));
  return query.split(/\s+/).every((word) => text.includes(word));
}
export function sortByName<T>(
  rows: T[],
  name: (row: T) => string,
  order = "name-asc",
) {
  return order === "name-asc" || order === "name-desc"
    ? [...rows].sort(
        (a, b) =>
          (order === "name-desc" ? -1 : 1) *
          name(a).localeCompare(name(b), "vi", { numeric: true }),
      )
    : rows;
}
