import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "../ui";
import { useSlidingPill } from "../hooks/useSlidingPill";
import {
  useHasSecondaryMenuProvider,
  useSecondaryMenuRegistration,
  SecondaryMenuScope,
} from "../ui/SecondaryMenu";

export interface ModuleSection {
  id: string;
  label: string;
  description?: string;
  count?: number;
  content: ReactNode;
}

/**
 * Các mục con của một trang được gom vào nút ⋮ trên header trong AppShell.
 * Nhiều nhóm điều hướng có thể cùng đăng ký; panel ẩn không đưa mục lên menu.
 * Ngoài AppShell (gallery) giữ thanh tab
 * cũ tại chỗ làm phương án dự phòng. Lazy sections stay mounted after
 * first visit so switching sections retains form drafts.
 */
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
  const hasHeaderMenu = useHasSecondaryMenuProvider();
  const fallback =
    sections.find((s) => s.id === initial)?.id ?? sections[0]?.id;
  const active =
    sections.find((s) => s.id === params.get(parameter))?.id ?? fallback;
  const [visited, setVisited] = useState(() => new Set(active ? [active] : []));
  useEffect(() => {
    if (active)
      setVisited((old) => (old.has(active) ? old : new Set([...old, active])));
  }, [active]);
  const pill = useSlidingPill(hasHeaderMenu ? undefined : active);

  const select = (sectionId: string) => {
    const next = new URLSearchParams(params);
    next.set(parameter, sectionId);
    setParams(next);
  };

  const registration = useMemo(
    () =>
      hasHeaderMenu && active
        ? {
            menuId: id,
            groupLabel: label,
            items: sections.map((s) => ({
              id: s.id,
              label: s.label,
              count: s.count,
            })),
            activeId: active,
            onSelect: select,
          }
        : null,
    // select đóng gói params hiện tại; items/active/parameter đổi là đủ để đăng ký lại.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasHeaderMenu, id, label, parameter, active, sections],
  );
  useSecondaryMenuRegistration(registration);

  if (!active) return null;
  return (
    <section className="module-sections" aria-label={label}>
      {!hasHeaderMenu && (
        <nav ref={pill} className="module-sections__nav prism-tabs" aria-label={label}>
          <span className="prism-tabs__pill" aria-hidden="true" />
          {sections.map((s) => (
            <Button
              key={s.id}
              id={id + "-button-" + s.id}
              aria-pressed={active === s.id}
              aria-controls={id + "-panel-" + s.id}
              variant={active === s.id ? "primary" : "ghost"}
              onClick={() => select(s.id)}
            >
              {s.label}
              {s.count !== undefined && (
                <span className="module-sections__count">{s.count}</span>
              )}
            </Button>
          ))}
        </nav>
      )}
      {sections.map((s) => (
        <div
          key={s.id}
          id={id + "-panel-" + s.id}
          role="region"
          aria-label={label + ": " + s.label}
          hidden={active !== s.id}
          className="module-sections__panel"
        >
          {(visited.has(s.id) || active === s.id) && (
            <>
              {s.description && <p className="section-note">{s.description}</p>}
              <SecondaryMenuScope active={active === s.id}>{s.content}</SecondaryMenuScope>
            </>
          )}
        </div>
      ))}
    </section>
  );
}
