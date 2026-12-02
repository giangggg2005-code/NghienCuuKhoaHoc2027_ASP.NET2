import { useEffect, useId, useState } from "react";
import { Banner, Button, Icon } from "../ui";
import { Field } from "./shared";
import {
  comboActive,
  comboError,
  comboMode,
  comboSummary,
  filterError,
  pruneComboValues,
  quickPeriod,
  type ComboSpec,
  type FilterValues,
} from "./filter-utils";

export interface FilterField {
  key: string;
  label: string;
  type?: "search" | "select" | "date" | "datetime-local" | "number";
  options?: { value: string; label: string }[];
  defaultValue?: string;
  maxLength?: number;
  advanced?: boolean;
  min?: number;
  max?: number;
  step?: number;
  /**
   * Bộ lọc tích hợp: một trường điều khiển nhiều chế độ lọc
   * (Tất cả / Khoảng / Từ khóa). Chi tiết mở rộng nằm ở các khoá riêng.
   */
  combo?: ComboSpec;
}

export function FilterPanel({
  label = "Tìm kiếm & bộ lọc",
  fields,
  value,
  onApply,
  resultCount,
  dates = false,
  validate,
  initialOpen = false,
}: {
  label?: string;
  fields: FilterField[];
  value: FilterValues;
  onApply: (v: FilterValues) => void;
  resultCount?: number;
  dates?: boolean;
  validate?: (v: FilterValues) => string;
  initialOpen?: boolean;
}) {
  const defaults = Object.fromEntries(
    fields.map((f) => [f.key, f.defaultValue ?? ""]),
  );
  const [open, setOpen] = useState(initialOpen),
    [advanced, setAdvanced] = useState(false),
    [draft, setDraft] = useState<FilterValues>({ ...defaults, ...value }),
    [error, setError] = useState("");
  const id = useId(),
    signature = JSON.stringify(value);
  useEffect(() => {
    setDraft({ ...defaults, ...JSON.parse(signature) });
    setError("");
  }, [signature]);
  const active = fields.filter(
      (f) => !f.combo && value[f.key] && value[f.key] !== f.defaultValue,
    ),
    basic = fields.filter((f) => !f.advanced),
    extra = fields.filter((f) => f.advanced);
  const advancedCount = active.filter((f) => f.advanced).length,
    dateAdvanced = fields.some((f) => f.key === "from" && f.advanced);
  const apply = (next: FilterValues) => {
    const e =
      filterError(next) ||
      comboError(next, fields) ||
      validate?.(next) ||
      "";
    if (e) {
      setError(e);
      return;
    }
    setError("");
    onApply(
      pruneComboValues(
        Object.fromEntries(Object.entries(next).filter(([, v]) => v)),
        fields,
      ),
    );
  };
  const renderCombo = (f: FilterField) => {
    const combo = f.combo!,
      mode = comboMode(draft, f, combo),
      keywordKey = combo.keywordKey,
      minKey = combo.minKey,
      maxKey = combo.maxKey;
    return (
      <div className="pd-filter-combo" key={f.key}>
        <div className="pd-field">
          <span className="pd-label" id={id + "-" + f.key + "-label"}>
            {f.label}
          </span>
          <div
            className="pd-filter-combo__modes"
            role="group"
            aria-labelledby={id + "-" + f.key + "-label"}
          >
            {combo.modes.map((m) => (
              <button
                key={m.value}
                type="button"
                className="pd-filter-combo__mode"
                aria-pressed={mode === m.value}
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    [f.key]: m.value,
                  }))
                }
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        {mode === "keyword" && keywordKey && (
          <div className="pd-field">
            <label className="pd-label" htmlFor={id + "-" + keywordKey}>
              {combo.keywordLabel ?? "Từ khoá"}
            </label>
            <input
              id={id + "-" + keywordKey}
              aria-label={combo.keywordLabel ?? "Từ khoá"}
              type="search"
              maxLength={160}
              value={draft[keywordKey] ?? ""}
              onChange={(e) =>
                setDraft({ ...draft, [keywordKey]: e.target.value })
              }
            />
          </div>
        )}
        {mode === "range" && minKey && maxKey && (
          <div className="pd-filter-combo__range">
            <div className="pd-field">
              <label className="pd-label" htmlFor={id + "-" + minKey}>
                {combo.minLabel ?? "Từ"}
              </label>
              <input
                id={id + "-" + minKey}
                aria-label={combo.minLabel ?? "Từ"}
                type="number"
                min={combo.min}
                max={combo.max}
                step={combo.step}
                value={draft[minKey] ?? ""}
                onChange={(e) =>
                  setDraft({ ...draft, [minKey]: e.target.value })
                }
              />
            </div>
            <div className="pd-field">
              <label className="pd-label" htmlFor={id + "-" + maxKey}>
                {combo.maxLabel ?? "Đến"}
              </label>
              <input
                id={id + "-" + maxKey}
                aria-label={combo.maxLabel ?? "Đến"}
                type="number"
                min={combo.min}
                max={combo.max}
                step={combo.step}
                value={draft[maxKey] ?? ""}
                onChange={(e) =>
                  setDraft({ ...draft, [maxKey]: e.target.value })
                }
              />
            </div>
          </div>
        )}
        {mode !== "all" && (
          <span className="pd-filter-combo__summary" role="status">
            {comboSummary(draft, f)}
          </span>
        )}
      </div>
    );
  };
  const renderFields = (list: FilterField[]) => (
    <div className="filter-panel__grid">
      {list.map((f) =>
        f.combo ? (
          renderCombo(f)
        ) : (
          <Field label={f.label} key={f.key}>
            {f.type === "select" ? (
              <select
                aria-label={f.label}
                data-filter="true"
                value={draft[f.key] ?? ""}
                onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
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
                maxLength={f.type === "number" ? undefined : (f.maxLength ?? 160)}
                min={f.min}
                max={f.max}
                step={f.step}
                value={draft[f.key] ?? ""}
                onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
              />
            )}
          </Field>
        ),
      )}
    </div>
  );
  const quick = (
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
  );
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
          {fields
            .filter((f) => comboActive(value, f))
            .map((f) => (
              <button
                type="button"
                className="filter-chip"
                key={"combo-" + f.key}
                onClick={() =>
                  onApply(
                    pruneComboValues(
                      { ...value, [f.key]: f.defaultValue ?? "all" },
                      fields,
                    ),
                  )
                }
                aria-label={"Bỏ lọc " + f.label}
              >
                <span>
                  {f.label}: {comboSummary(value, f)}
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
          {dates && !dateAdvanced && quick}
          {renderFields(basic)}
          {extra.length > 0 && (
            <>
              <div>
                <Button
                  variant="ghost"
                  size="sm"
                  icon="sliders"
                  aria-expanded={advanced}
                  aria-controls={id + "-advanced"}
                  onClick={() => setAdvanced(!advanced)}
                >
                  {advanced ? "Ẩn lọc nâng cao" : "Lọc nâng cao"}
                  {advancedCount > 0 && (
                    <span className="filter-count">{advancedCount}</span>
                  )}
                </Button>
              </div>
              {advanced && (
                <div id={id + "-advanced"} className="filter-panel__advanced">
                  {dates && dateAdvanced && quick}
                  {renderFields(extra)}
                </div>
              )}
            </>
          )}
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
