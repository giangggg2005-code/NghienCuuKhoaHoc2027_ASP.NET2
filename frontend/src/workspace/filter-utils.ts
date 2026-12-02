export type FilterValues = Record<string, string>;

/**
 * Bộ lọc tích hợp dạng "combo": một trường điều khiển chế độ lọc
 * (Tất cả / Khoảng / Từ khóa). Chế độ hiện tại nằm ở `field.key`,
 * giá trị chi tiết nằm ở các khoá riêng (keywordKey / minKey / maxKey)
 * nên hợp đồng query với máy chủ không đổi.
 */
export interface ComboSpec {
  modes: { value: string; label: string }[];
  /** Khoá lưu từ khoá khi chế độ là "keyword". */
  keywordKey?: string;
  /** Khoá lưu cận dưới / cận trên khi chế độ là "range". */
  minKey?: string;
  maxKey?: string;
  keywordLabel?: string;
  minLabel?: string;
  maxLabel?: string;
  min?: number;
  max?: number;
  step?: number;
  /** Kiểu nhập của cặp cận dưới / cận trên (mặc định "number"). */
  inputType?: "number" | "date";
  /**
   * Tên tham số gửi lên máy chủ cho giá trị chế độ.
   * `null` = không gửi (chế độ chỉ điều khiển hiển thị ở frontend),
   * bỏ trống = dùng luôn `field.key`.
   */
  queryKey?: string | null;
}

/** Chế độ đang chọn của một trường combo. */
export function comboMode(
  values: FilterValues,
  field: { key: string; defaultValue?: string },
  combo: ComboSpec,
): string {
  const raw = values[field.key];
  if (raw && combo.modes.some((m) => m.value === raw)) return raw;
  const fallback = field.defaultValue ?? combo.modes[0]?.value ?? "all";
  return combo.modes.some((m) => m.value === fallback) ? fallback : "all";
}

/** Bỏ các giá trị không còn dùng của chế độ combo (tránh gửi tham số thừa). */
export function pruneComboValues(
  values: FilterValues,
  fields: { key: string; defaultValue?: string; combo?: ComboSpec }[],
): FilterValues {
  const next = { ...values };
  for (const field of fields) {
    const combo = field.combo;
    if (!combo) continue;
    const mode = comboMode(next, field, combo);
    if (combo.keywordKey && mode !== "keyword") delete next[combo.keywordKey];
    if (mode !== "range") {
      if (combo.minKey) delete next[combo.minKey];
      if (combo.maxKey) delete next[combo.maxKey];
    }
  }
  return next;
}

/**
 * Giá trị gửi lên máy chủ: bỏ khoá điều khiển chỉ dùng ở frontend
 * (`combo.queryKey === null`) và bỏ giá trị của chế độ không còn áp dụng.
 */
export function serverQueryValues(
  values: FilterValues,
  fields: { key: string; defaultValue?: string; combo?: ComboSpec }[],
): FilterValues {
  const next = pruneComboValues(values, fields);
  for (const field of fields)
    if (field.combo?.queryKey === null) delete next[field.key];
  return next;
}

/** Kiểm tra lỗi của các trường combo: số trong khoảng và cận dưới <= cận trên. */
export function comboError(
  values: FilterValues,
  fields: { key: string; defaultValue?: string; combo?: ComboSpec }[],
): string {
  for (const field of fields) {
    const combo = field.combo;
    if (!combo) continue;
    const mode = comboMode(values, field, combo);
    if (mode === "keyword" && combo.keywordKey) {
      const keyword = values[combo.keywordKey];
      if (keyword && keyword.length > 160)
        return "Từ khoá tìm kiếm không được dài quá 160 ký tự.";
    }
    if (mode !== "range") continue;
    const min = combo.minKey ? values[combo.minKey] : "";
    const max = combo.maxKey ? values[combo.maxKey] : "";
    for (const [value, label] of [
      [min, combo.minLabel ?? "Giá trị từ"],
      [max, combo.maxLabel ?? "Giá trị đến"],
    ] as const) {
      if (value && !/^-?\d+(\.\d+)?$/.test(value))
        return `${label} phải là số.`;
    }
    if (min && max && Number(min) > Number(max))
      return `${combo.minLabel ?? "Giá trị từ"} không được lớn hơn ${combo.maxLabel ?? "giá trị đến"}.`;
  }
  return "";
}

/** Mô tả ngắn của giá trị đang lọc để hiển thị trên chip. */
export function comboSummary(
  values: FilterValues,
  field: { key: string; defaultValue?: string; combo?: ComboSpec },
): string {
  const combo = field.combo;
  if (!combo) return "";
  const mode = comboMode(values, field, combo);
  if (mode === "keyword") {
    const keyword = combo.keywordKey ? values[combo.keywordKey] : "";
    return keyword ? keyword : "chưa nhập từ khoá";
  }
  if (mode === "range") {
    const min = combo.minKey ? values[combo.minKey] : "";
    const max = combo.maxKey ? values[combo.maxKey] : "";
    if (!min && !max) return "chưa có khoảng";
    if (min && max) return `${min} – ${max}`;
    return min ? `từ ${min}` : `đến ${max}`;
  }
  return "";
}

/** Có bộ lọc tích hợp nào đang có giá trị hay không. */
export function comboActive(
  values: FilterValues,
  field: { key: string; defaultValue?: string; combo?: ComboSpec },
): boolean {
  const combo = field.combo;
  if (!combo) return false;
  const mode = comboMode(values, field, combo);
  if (mode === "keyword")
    return Boolean(combo.keywordKey && values[combo.keywordKey]);
  if (mode === "range")
    return Boolean(
      (combo.minKey && values[combo.minKey]) ||
        (combo.maxKey && values[combo.maxKey]),
    );
  return false;
}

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
export function listingQuery(
  values: FilterValues,
  fields?: { key: string; defaultValue?: string; combo?: ComboSpec }[],
): FilterValues {
  const source = fields ? serverQueryValues(values, fields) : values;
  const next = { ...source };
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
