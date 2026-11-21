import { useEffect, useId, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "../ui";
export interface ModuleSection {
  id: string;
  label: string;
  description?: string;
  count?: number;
  content: ReactNode;
}
/** Lazy sections stay mounted after first visit so switching sections retains form drafts. */
export function ModuleSections({
  label,
  sections,
  initial,
  parameter = "section",
}: {
  label: string;
  sections: ModuleSection[];
  initial?: string;
  parameter?: string;
}) {
  const [params, setParams] = useSearchParams(),
    id = useId();
  const fallback =
    sections.find((s) => s.id === initial)?.id ?? sections[0]?.id;
  const active =
    sections.find((s) => s.id === params.get(parameter))?.id ?? fallback;
  const [visited, setVisited] = useState(() => new Set(active ? [active] : []));
  useEffect(() => {
    if (active)
      setVisited((old) => (old.has(active) ? old : new Set([...old, active])));
  }, [active]);
  if (!active) return null;
  return (
    <section className="module-sections" aria-label={label}>
      <nav className="module-sections__nav" aria-label={label}>
        {sections.map((s) => (
          <Button
            key={s.id}
            id={id + "-button-" + s.id}
            aria-pressed={active === s.id}
            aria-controls={id + "-panel-" + s.id}
            variant={active === s.id ? "primary" : "ghost"}
            onClick={() => {
              const next = new URLSearchParams(params);
              next.set(parameter, s.id);
              setParams(next);
            }}
          >
            {s.label}
            {s.count !== undefined && (
              <span className="module-sections__count">{s.count}</span>
            )}
          </Button>
        ))}
      </nav>
      {sections.map((s) => (
        <div
          key={s.id}
          id={id + "-panel-" + s.id}
          role="region"
          aria-labelledby={id + "-button-" + s.id}
          hidden={active !== s.id}
          className="module-sections__panel"
        >
          {(visited.has(s.id) || active === s.id) && (
            <>
              {s.description && <p className="section-note">{s.description}</p>}
              {s.content}
            </>
          )}
        </div>
      ))}
    </section>
  );
}
