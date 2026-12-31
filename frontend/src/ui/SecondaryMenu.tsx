import {
  createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Icon } from "./Icon";

export interface SecondaryMenuItem {
  id: string;
  label: string;
  count?: number;
  disabled?: boolean;
}
export interface SecondaryMenuRegistration {
  menuId: string;
  groupLabel: string;
  items: SecondaryMenuItem[];
  activeId: string;
  onSelect: (id: string) => void;
  order?: number;
}
interface RegisteredMenu extends SecondaryMenuRegistration { pathname: string; }
interface SecondaryMenuApi {
  menus: SecondaryMenuRegistration[];
  hasSecondaryMenu: boolean;
  register: (registration: RegisteredMenu) => void;
  unregister: (menuId: string) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  panelId: string;
  panel: HTMLElement | null;
  setPanel: (panel: HTMLElement | null) => void;
  noticeHost: HTMLDivElement | null;
  setNoticeHost: (host: HTMLDivElement | null) => void;
  noticeKey: string;
  setNoticeKey: (key: string) => void;
}
const SecondaryMenuContext = createContext<SecondaryMenuApi | null>(null);
const SecondaryMenuScopeContext = createContext(true);

/** Visited panels retain their drafts, while only the visible panel owns menu entries. */
export function SecondaryMenuScope({ active, children }: { active: boolean; children: ReactNode }) {
  const parent = useContext(SecondaryMenuScopeContext);
  return <SecondaryMenuScopeContext.Provider value={parent && active}>{children}</SecondaryMenuScopeContext.Provider>;
}
export function useHasSecondaryMenuProvider() {
  const api = useContext(SecondaryMenuContext);
  const active = useContext(SecondaryMenuScopeContext);
  return api !== null && active;
}
const signatureOf = (menu: SecondaryMenuRegistration) =>
  JSON.stringify([menu.menuId, menu.groupLabel, menu.items, menu.activeId, menu.order]);

/** One context column contains both page navigation and the active section's views. */
export function SecondaryMenuProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [entries, setEntries] = useState<RegisteredMenu[]>([]);
  const [requestedOpen, setOpen] = useState(false), panelId = useId();
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  const [noticeHost, setNoticeHost] = useState<HTMLDivElement | null>(null);
  const [noticeKey, setNoticeKey] = useState("");
  const previousScreen = useRef(""), previousNotice = useRef("");
  const register = useCallback((next: RegisteredMenu) => {
    setEntries(current => {
      const previous = current.find(menu => menu.menuId === next.menuId);
      if (previous?.pathname === next.pathname && signatureOf(previous) === signatureOf(next)) return current;
      return previous ? current.map(menu => menu.menuId === next.menuId ? next : menu) : [...current, next];
    });
  }, []);
  const unregister = useCallback((menuId: string) => {
    setEntries(current => current.some(menu => menu.menuId === menuId) ? current.filter(menu => menu.menuId !== menuId) : current);
  }, []);
  const menus = useMemo(() => entries.filter(menu => menu.pathname === pathname && menu.items.length > 0)
    .sort((a, b) => (a.order ?? 20) - (b.order ?? 20) || a.menuId.localeCompare(b.menuId)), [entries, pathname]);
  const hasSecondaryMenu = menus.length > 0, open = hasSecondaryMenu && requestedOpen;
  const screen = JSON.stringify([pathname, menus.map(menu => [menu.menuId, menu.activeId])]);
  useEffect(() => {
    if (menus.length && previousScreen.current !== screen) setOpen(true);
    previousScreen.current = menus.length ? screen : "";
  }, [screen, menus.length]);
  useEffect(() => {
    const previous = new Set(previousNotice.current.split("|"));
    if (hasSecondaryMenu && noticeKey && noticeKey.split("|").some(id => !previous.has(id))) setOpen(true);
    previousNotice.current = noticeKey;
  }, [noticeKey, hasSecondaryMenu]);
  const api = useMemo(() => ({ menus, hasSecondaryMenu, register, unregister, open, setOpen, panelId, panel, setPanel,
    noticeHost, setNoticeHost, noticeKey, setNoticeKey }),
    [menus, hasSecondaryMenu, register, unregister, open, panelId, panel, noticeHost, noticeKey]);
  return <SecondaryMenuContext.Provider value={api}>{children}</SecondaryMenuContext.Provider>;
}

export function useSecondaryPanel() { return useContext(SecondaryMenuContext); }

/** Callback refs keep filters/context current without re-registering every render. */
export function useSecondaryMenuRegistration(registration: SecondaryMenuRegistration | null) {
  const api = useContext(SecondaryMenuContext);
  const active = useContext(SecondaryMenuScopeContext);
  const { pathname } = useLocation();
  const register = api?.register, unregister = api?.unregister;
  const signature = registration ? signatureOf(registration) : "";
  const onSelect = useRef(registration?.onSelect);
  onSelect.current = registration?.onSelect;
  useEffect(() => {
    if (!registration || !active || !register || !unregister) return;
    register({ ...registration, pathname, onSelect: id => onSelect.current?.(id) });
    const id = registration.menuId;
    return () => unregister(id);
    // Registration object identity is intentionally ignored; its signature covers visible state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [register, unregister, active, pathname, signature]);
}

export interface SecondaryNavigationItem extends SecondaryMenuItem { to?: string; }
/** Pages declare their navigation once; standalone/gallery views retain a usable inline fallback. */
export function SecondaryNavigation({
  label, items, activeId, onSelect, order = 20, className = "pd-segmented",
}: {
  label: string;
  items: SecondaryNavigationItem[];
  activeId: string;
  onSelect?: (id: string) => void;
  order?: number;
  className?: string;
}) {
  const id = useId(), navigate = useNavigate(), hosted = useHasSecondaryMenuProvider();
  const select = (itemId: string) => {
    const item = items.find(option => option.id === itemId);
    if (!item || item.disabled) return;
    if (item.to !== undefined) navigate(item.to);
    else onSelect?.(itemId);
  };
  useSecondaryMenuRegistration(hosted ? {
    menuId: id, groupLabel: label, items: items.map(({ id, label, count, disabled }) => ({ id, label, count, disabled })),
    activeId, onSelect: select, order,
  } : null);
  if (hosted || !items.length) return null;
  return <nav className={className} aria-label={label}>
    {items.map(item => item.to !== undefined && !item.disabled
      ? <Link key={item.id} className="pd-segmented__btn" to={item.to} aria-current={item.id === activeId ? "page" : undefined}>{item.label}</Link>
      : <button key={item.id} type="button" className="pd-segmented__btn" disabled={item.disabled}
          aria-pressed={item.id === activeId} onClick={() => select(item.id)}>{item.label}{item.count !== undefined && <span className="module-sections__count">{item.count}</span>}</button>)}
  </nav>;
}

/** Header trigger controls the in-flow column; it never renders a floating popup. */
export function SecondaryMenuButton() {
  const api = useSecondaryPanel(), focusFrame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(focusFrame.current), []);
  if (!api?.hasSecondaryMenu) return null;
  const focusFirst = () => {
    api.setOpen(true); cancelAnimationFrame(focusFrame.current);
    focusFrame.current = requestAnimationFrame(() => {
      const panel = document.getElementById(api.panelId);
      (panel?.querySelector<HTMLElement>('[role="menuitemradio"]:not([disabled])') ?? panel?.querySelector<HTMLElement>("button"))?.focus({ preventScroll: true });
    });
  };
  return <div className="pd-secondary-menu">
    <button type="button" className="pd-icon-btn pd-secondary-menu__button"
      aria-expanded={api.open} aria-controls={api.panelId} aria-label="Menu phụ của trang"
      title={api.open ? "Thu gọn cột phụ" : "Mở cột phụ"}
      onClick={() => api.setOpen(!api.open)}
      onKeyDown={event => { if (event.key === "ArrowDown") { event.preventDefault(); focusFirst(); } }}>
      <Icon name="moreVertical" size={20} strokeWidth={2.6} />
      {!!api.noticeKey && <span className="pd-icon-btn__dot" aria-hidden="true" />}
    </button>
  </div>;
}

/** A sticky, viewport-height grid column. The content and footer always retain their DOM/state. */
export function SecondaryPanelLayout({ children }: { children: ReactNode }) {
  const api = useSecondaryPanel(), itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const present = !!api?.hasSecondaryMenu, open = present && api.open;
  const close = () => { api?.setOpen(false); document.querySelector<HTMLButtonElement>(".pd-secondary-menu__button")?.focus(); };
  useEffect(() => {
    if (!open) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector('dialog[open],[aria-modal="true"]')) return;
      event.preventDefault(); close();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
    // close only uses the provider's stable setter and the current trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const focusItem = (start: number) => {
    const nodes = itemRefs.current.filter((node): node is HTMLButtonElement => !!node && node.isConnected && !node.disabled);
    if (nodes.length) nodes[((start % nodes.length) + nodes.length) % nodes.length]?.focus();
  };
  let itemIndex = 0;
  return <div className="pd-secondary-layout" data-open={open} data-has-secondary-menu={present}>
    <div className="pd-secondary-body">{children}</div>
    {api && present && <aside ref={api.setPanel} id={api.panelId} hidden={!open}
      className="pd-secondary-panel" aria-label="Cột menu phụ và trợ lý AI">
      <header className="pd-secondary-panel__head">
        <div><span className="pd-secondary-panel__eyebrow">KHÔNG GIAN LÀM VIỆC</span><strong>Menu ngữ cảnh</strong></div>
        <button type="button" className="pd-icon-btn" aria-label="Thu gọn cột menu phụ" onClick={close}><Icon name="x" size={18} /></button>
      </header>
      {api.menus.length > 0 && <nav role="menu" aria-label="Điều hướng màn hình" className="pd-secondary-menu__list"
        onKeyDown={event => {
          const nodes = itemRefs.current.filter((node): node is HTMLButtonElement => !!node && node.isConnected && !node.disabled);
          const current = nodes.indexOf(document.activeElement as HTMLButtonElement);
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault(); focusItem(current + (event.key === "ArrowUp" ? -1 : 1));
          } else if (event.key === "Home" || event.key === "End") {
            event.preventDefault(); focusItem(event.key === "Home" ? 0 : nodes.length - 1);
          }
        }}>
        {api.menus.map((menu, groupIndex) => <div key={menu.menuId} role="group" className="pd-secondary-menu__group"
          aria-labelledby={api.panelId + "-group-" + groupIndex}>
          <p id={api.panelId + "-group-" + groupIndex} className="pd-secondary-menu__title">{menu.groupLabel}</p>
          {menu.items.map(item => {
            const index = itemIndex++, selected = item.id === menu.activeId;
            return <button key={item.id} ref={node => { itemRefs.current[index] = node; }} type="button"
              role="menuitemradio" aria-checked={selected} disabled={item.disabled}
              className={"pd-secondary-menu__item" + (selected ? " is-active" : "")}
              onClick={() => { menu.onSelect(item.id); }}>
              <span className="pd-secondary-menu__item-main"><span className="pd-secondary-menu__marker" aria-hidden="true">{selected ? <Icon name="check" size={16} /> : <Icon name="chevronRight" size={14} />}</span><span>{item.label}</span></span>
              {item.count !== undefined && <span className="module-sections__count">{item.count}</span>}
            </button>;
          })}
        </div>)}
      </nav>}
      <div ref={api.setNoticeHost} className="pd-secondary-panel__notifications" hidden={!api.noticeKey} />
    </aside>}
  </div>;
}

export interface SecondaryAiNotice {
  id: string; title: string; text: string; kind?: "info" | "warning" | "success";
  onDismiss: () => void; onOpen?: () => void; actionLabel?: string;
}
/** Uses the existing notices; a notification never creates a navigation column. */
export function SecondaryAiNotices({ items }: { items: SecondaryAiNotice[] }) {
  const api = useSecondaryPanel(), setNoticeKey = api?.setNoticeKey;
  const signature = items.map(item => item.id).join("|");
  useEffect(() => { setNoticeKey?.(signature); }, [setNoticeKey, signature]);
  useEffect(() => () => setNoticeKey?.(""), [setNoticeKey]);
  if (!items.length) return null;
  const content = <section className="pd-ai-notices" aria-label="Thông báo từ trợ lý AI">
    <header><Icon name="spark" size={17} /><strong>Đồng hành cùng bạn</strong><span>{items.length}</span></header>
    <div className="pd-ai-notices__list">{items.map(item => <article key={item.id} className="pd-ai-notice" data-kind={item.kind ?? "info"}>
      <div role="status" aria-live="polite"><strong>{item.title}</strong><p>{item.text}</p></div>
      <button type="button" className="pd-ai-notice__close" aria-label={"Đóng: " + item.title} onClick={item.onDismiss}><Icon name="x" size={15} /></button>
      {item.onOpen && <button type="button" className="pd-ai-notice__action" onClick={item.onOpen}>{item.actionLabel ?? "Xem cùng trợ lý"}<Icon name="arrowRight" size={14} /></button>}
    </article>)}</div>
  </section>;
  return api?.open && api.hasSecondaryMenu && api.noticeHost
    ? createPortal(content, api.noticeHost)
    : createPortal(<FloatingAiNotices count={items.length}>{content}</FloatingAiNotices>, document.body);
}

/** Event-driven positioning, independent of the mascot physics and the chat's fixed root. */
function FloatingAiNotices({ children, count }: { children: ReactNode; count: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false), [expanded, setExpanded] = useState(false);
  const returnFocus = useRef(false);
  const id = useId();
  const collapse = () => { returnFocus.current = true; setExpanded(false); };
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    let raf = 0, panel: HTMLElement | null = null;
    const resize = new ResizeObserver(schedule);
    function position() {
      raf = 0;
      if (document.hidden) return;
      const vv = visualViewport, x = vv?.offsetLeft ?? 0, y = vv?.offsetTop ?? 0;
      const width = vv?.width ?? innerWidth, height = vv?.height ?? innerHeight;
      const top = Math.max(y + 12, document.querySelector('.pd-topbar')?.getBoundingClientRect().bottom ?? y + 12) + 8;
      const next = document.querySelector<HTMLElement>('.ai-assistant--open:not(.ai-assistant--embedded) .ai-assistant__panel');
      if (next !== panel) { if (panel) resize.unobserve(panel); panel = next; if (panel) resize.observe(panel); }
      const box = panel?.getBoundingClientRect();
      let w = Math.min(320, width - 24), tight = false;
      let right = x + width - 12, bottom = y + height - (width <= 600 ? 94 : 104);
      if (box && box.height > 0) {
        const above = box.top - (width <= 600 ? 76 : 84);
        if (above - top >= 104) bottom = above;
        else if (box.left - x >= w + 28) { right = box.left - 12; bottom = Math.min(box.bottom, y + height - 12); }
        else { tight = true; bottom = box.top - 8; w = Math.min(240, width - 100); }
      }
      setCompact(tight);
      if (!tight) setExpanded(false);
      if (tight && expanded) { bottom = y + height - 12; w = Math.min(320, width - 24); }
      const maxHeight = tight && !expanded ? 44 : Math.max(60, Math.min(280, bottom - top));
      node!.style.left = `${Math.max(x + 12, right - w)}px`;
      node!.style.bottom = `${Math.max(12, innerHeight - bottom)}px`;
      node!.style.width = `${w}px`; node!.style.maxHeight = `${maxHeight}px`;
    }
    function schedule() { if (!raf) raf = requestAnimationFrame(position); }
    const mutation = new MutationObserver(schedule);
    resize.observe(document.documentElement); mutation.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', schedule); window.addEventListener('scroll', schedule, true);
    visualViewport?.addEventListener('resize', schedule); visualViewport?.addEventListener('scroll', schedule);
    document.addEventListener('visibilitychange', schedule); document.addEventListener('animationend', schedule, true);
    position();
    return () => { cancelAnimationFrame(raf); resize.disconnect(); mutation.disconnect();
      window.removeEventListener('resize', schedule); window.removeEventListener('scroll', schedule, true);
      visualViewport?.removeEventListener('resize', schedule); visualViewport?.removeEventListener('scroll', schedule);
      document.removeEventListener('visibilitychange', schedule); document.removeEventListener('animationend', schedule, true);
    };
  }, [expanded]);
  useLayoutEffect(() => {
    if (!expanded && returnFocus.current) { returnFocus.current = false; ref.current?.querySelector<HTMLButtonElement>('.pd-ai-notices-toggle')?.focus({ preventScroll: true }); }
  }, [expanded]);
  return <div ref={ref} className="pd-ai-notices-floating" data-notice-location="floating" data-compact={compact}
    onKeyDown={event => { if (compact && expanded && event.key === 'Escape') { event.stopPropagation(); event.preventDefault(); collapse(); } }}>
    {compact && !expanded
      ? <button type="button" className="pd-ai-notices-toggle" aria-label={`Xem ${count} thông báo từ trợ lý AI`} aria-expanded={false} onClick={() => setExpanded(true)}>
          <Icon name="spark" size={17} /><span>{count} thông báo AI</span><Icon name="chevronDown" size={16} />
        </button>
      : <>{compact && <button type="button" className="pd-ai-notices-toggle pd-ai-notices-toggle--collapse"
          aria-expanded={true} aria-controls={id} onClick={collapse}>Thu gọn thông báo AI<Icon name="chevronDown" size={16} /></button>}
        <div id={id} className="pd-ai-notices-floating__content">{children}</div></>}
  </div>;
}
