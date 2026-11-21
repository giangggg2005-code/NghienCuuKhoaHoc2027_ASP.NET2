import { useEffect, useId, useState } from "react";
import { Banner, Button, Icon } from "../ui";
import { Field } from "./shared";
import { filterError, quickPeriod, type FilterValues } from "./filter-utils";
export interface FilterField {
  key: string;
  label: string;
  type?: "search" | "select" | "date" | "datetime-local";
  options?: { value: string; label: string }[];
  defaultValue?: string;
  maxLength?: number;
}
export function FilterPanel({
  label = "Tìm kiếm & bộ lọc",
  fields,
  value,
  onApply,
  resultCount,
  dates = false,
}: {
  label?: string;
  fields: FilterField[];
  value: FilterValues;
  onApply: (v: FilterValues) => void;
  resultCount?: number;
  dates?: boolean;
}) {
  const defaults = Object.fromEntries(
    fields.map((f) => [f.key, f.defaultValue ?? ""]),
  );
  const [open, setOpen] = useState(false),
    [draft, setDraft] = useState<FilterValues>({ ...defaults, ...value }),
    [error, setError] = useState("");
  const id = useId(),
    signature = JSON.stringify(value);
  useEffect(() => {
    setDraft({ ...defaults, ...JSON.parse(signature) });
    setError("");
  }, [signature]);
  const active = fields.filter(
    (f) => value[f.key] && value[f.key] !== f.defaultValue,
  );
  const apply = (next: FilterValues) => {
    const e = filterError(next);
    if (e) {
      setError(e);
      return;
    }
    setError("");
    onApply(Object.fromEntries(Object.entries(next).filter(([, v]) => v)));
  };
  return (
    <section className="filter-panel" aria-label={label}>
      <div className="filter-panel__toolbar">
        <Button
          variant={open ? "soft" : "secondary"}
          icon="sliders"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
        >
          {open ? "Ẩn bộ lọc" : label}
          {active.length > 0 && (
            <span className="filter-count">{active.length}</span>
          )}
        </Button>
        {resultCount !== undefined && (
          <span className="pd-small pd-muted" role="status">
            {resultCount} kết quả
          </span>
        )}
        {active.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            icon="refresh"
            onClick={() => {
              setDraft(defaults);
              setError("");
              onApply(defaults);
            }}
          >
            Đặt lại bộ lọc
          </Button>
        )}
      </div>
      {active.length > 0 && (
        <div className="filter-panel__chips" aria-label="Bộ lọc đang áp dụng">
          {active.map((f) => (
            <button
              type="button"
              className="filter-chip"
              key={f.key}
              onClick={() =>
                onApply({ ...value, [f.key]: f.defaultValue ?? "" })
              }
              aria-label={"Bỏ lọc " + f.label}
            >
              <span>
                {f.label}:{" "}
                {f.options?.find((o) => o.value === value[f.key])?.label ??
                  value[f.key]}
              </span>
              <Icon name="x" size={13} />
            </button>
          ))}
        </div>
      )}
      {open && (
        <form
          id={id}
          className="filter-panel__body"
          onSubmit={(e) => {
            e.preventDefault();
            apply(draft);
          }}
        >
          {dates && (
            <div className="filter-quick">
              <span className="pd-small pd-muted">Khoảng thời gian</span>
              {[
                { id: "today", name: "Hôm nay" },
                { id: "week", name: "Tuần này" },
                { id: "month", name: "Tháng này" },
              ].map((x) => (
                <Button
                  key={x.id}
                  size="sm"
                  variant="ghost"
                  onClick={() => setDraft({ ...draft, ...quickPeriod(x.id) })}
                >
                  {x.name}
                </Button>
              ))}
            </div>
          )}
          <div className="filter-panel__grid">
            {fields.map((f) => (
              <Field label={f.label} key={f.key}>
                {f.type === "select" ? (
                  <select
                    aria-label={f.label}
                    data-filter="true"
                    value={draft[f.key] ?? ""}
                    onChange={(e) =>
                      setDraft({ ...draft, [f.key]: e.target.value })
                    }
                  >
                    {f.options?.map((o) => (
                      <option value={o.value} key={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    aria-label={f.label}
                    type={f.type ?? "search"}
                    maxLength={f.maxLength ?? 160}
                    value={draft[f.key] ?? ""}
                    onChange={(e) =>
                      setDraft({ ...draft, [f.key]: e.target.value })
                    }
                  />
                )}
              </Field>
            ))}
          </div>
          {error && (
            <Banner tone="danger" title="Chưa áp dụng bộ lọc">
              {error}
            </Banner>
          )}
          <div className="filter-panel__actions">
            <Button type="submit" icon="search">
              Áp dụng bộ lọc
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setDraft({ ...defaults, ...value });
                setError("");
              }}
            >
              Khôi phục bộ lọc đã áp dụng
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
