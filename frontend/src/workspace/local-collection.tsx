import { useState, type ReactNode } from "react";
import { Empty, Pager } from "./shared";
import { FilterPanel, type FilterField } from "./filters";
import type { FilterValues } from "./filter-utils";
/** Only use with a complete, already authorized API array. Server-paged lists use API filters instead. */
export function LocalCollection<T>({
  items,
  fields,
  select,
  children,
  label = "Tìm kiếm & bộ lọc",
  empty = "Không có dữ liệu phù hợp. Đặt lại bộ lọc hoặc thay điều kiện.",
  pageSize = 20,
}: {
  items: T[];
  fields: FilterField[];
  select: (rows: T[], filter: FilterValues) => T[];
  children: (rows: T[]) => ReactNode;
  label?: string;
  empty?: string;
  pageSize?: number;
}) {
  const [filter, setFilter] = useState<FilterValues>({}),
    [page, setPage] = useState(1);
  const defaults = Object.fromEntries(
      fields.map((f) => [f.key, f.defaultValue ?? ""]),
    ),
    value = Object.fromEntries(
      fields.map((f) => [f.key, filter[f.key] ?? defaults[f.key]]),
    ),
    rows = select(items, value);
  const last = Math.max(1, Math.ceil(rows.length / pageSize)),
    shownPage = Math.min(page, last),
    slice = rows.slice((shownPage - 1) * pageSize, shownPage * pageSize);
  return (
    <div className="local-collection">
      <FilterPanel
        label={label}
        fields={fields}
        value={value}
        resultCount={rows.length}
        onApply={(next) => {
          setFilter(next);
          setPage(1);
        }}
      />
      {slice.length ? children(slice) : <Empty>{empty}</Empty>}
      {rows.length > pageSize && (
        <Pager
          page={shownPage}
          total={rows.length}
          pageSize={pageSize}
          onChange={setPage}
        />
      )}
    </div>
  );
}
