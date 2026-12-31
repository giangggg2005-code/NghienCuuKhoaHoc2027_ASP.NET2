import type {
  AnchorHTMLAttributes,
  ComponentPropsWithRef,
  ReactNode,
} from "react";
import { Link } from "react-router-dom";
import type { StatusMeta, Tone } from "../domain/status";
import { Icon, type IconName } from "./Icon";
import { CountUp } from "./Motion";
import { useSlidingPill } from "../hooks/useSlidingPill";
import { SecondaryNavigation, useHasSecondaryMenuProvider } from "./SecondaryMenu";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "danger"
  | "danger-solid"
  | "success"
  | "dark"
  | "soft"
  | "ghost"
  | "on-dark"
  | "outline-light";

interface ButtonOwnProps {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  icon?: IconName;
  block?: boolean;
  /** Nút bị khóa vì chưa có chính sách: hiển thị kiểu "chờ chốt" */
  pendingPolicy?: boolean;
}

function btnClass(
  { variant = "primary", size = "md", block, pendingPolicy }: ButtonOwnProps,
  extra?: string,
) {
  return [
    "pd-btn pd-btn-interactive",
    `pd-btn--${variant}`,
    size !== "md" ? `pd-btn--${size}` : "",
    block ? "pd-btn--block" : "",
    pendingPolicy ? "pd-btn--pending" : "",
    extra ?? "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** Nút hành động. Tên nút nói rõ việc sẽ xảy ra ("Gửi đăng ký", không phải "Submit"). */
export function Button({
  variant,
  size,
  icon,
  block,
  pendingPolicy,
  className,
  children,
  type = "button",
  ...rest
}: ButtonOwnProps & ComponentPropsWithRef<"button">) {
  return (
    <button
      type={type}
      className={btnClass({ variant, size, block, pendingPolicy }, className)}
      {...rest}
    >
      {icon && <Icon name={icon} size={18} strokeWidth={2.2} />}
      {children}
    </button>
  );
}

/** Liên kết trông như nút (điều hướng). */
export function LinkButton({
  to,
  variant,
  size,
  icon,
  block,
  children,
  ...rest
}: ButtonOwnProps & { to: string } & Omit<
    AnchorHTMLAttributes<HTMLAnchorElement>,
    "href"
  >) {
  return (
    <Link to={to} className={btnClass({ variant, size, block })} {...rest}>
      {icon && <Icon name={icon} size={18} strokeWidth={2.2} />}
      {children}
    </Link>
  );
}

/** Nhãn trạng thái: luôn có chữ, màu chỉ là tín hiệu phụ. */
export function Chip({
  tone = "neutral",
  icon,
  children,
}: {
  tone?: Tone;
  icon?: IconName;
  children: ReactNode;
}) {
  return (
    <span className={`pd-chip pd-tone-${tone}`}>
      {icon && <Icon name={icon} size={14} strokeWidth={2.4} />}
      {children}
    </span>
  );
}

export function StatusChip({
  meta,
  icon,
}: {
  meta: StatusMeta;
  icon?: IconName;
}) {
  return (
    <Chip tone={meta.tone} icon={icon}>
      {meta.label}
    </Chip>
  );
}

export function Card({
  title,
  titleId,
  icon,
  action,
  meta,
  variant,
  children,
  as: As = "section",
  className = "",
}: {
  title?: ReactNode;
  titleId?: string;
  icon?: IconName;
  action?: ReactNode;
  meta?: ReactNode;
  variant?: "flush" | "raised" | "selected" | "dashed";
  children?: ReactNode;
  as?: "section" | "div" | "aside" | "article";
  className?: string;
}) {
  return (
    <As
      className={`pd-card${variant ? ` pd-card--${variant}` : ""}${className ? " " + className : ""}`}
      aria-labelledby={title && titleId ? titleId : undefined}
    >
      {(title || action || meta) && (
        <div className="pd-card__head">
          {(title || meta) && (
            <div className="pd-card__heading">
              {title && (
                <h2
                  className={"pd-h2" + (icon ? " pd-card__title" : "")}
                  id={titleId}
                >
                  {icon && (
                    <span className="pd-card__title-icon" aria-hidden="true">
                      <Icon name={icon} size={18} />
                    </span>
                  )}
                  <span>{title}</span>
                </h2>
              )}
              {meta && <span className="pd-muted pd-small">{meta}</span>}
            </div>
          )}
          {action}
        </div>
      )}
      {children}
    </As>
  );
}

export interface PageCrumb {
  label: string;
  href?: string;
}

export function PageHeader({
  title,
  subtitle,
  actions,
  status,
  crumbs,
  kicker,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  status?: ReactNode;
  /** Breadcrumb của màn hình; chỉ trình bày, không đổi route hiện tại. */
  crumbs?: PageCrumb[];
  /** Cụm ngữ cảnh ngắn phía trên tiêu đề (phân hệ/vai trò). */
  kicker?: ReactNode;
}) {
  return (
    <div className="pd-page-head pd-page-head--screen">
      <div className="pd-page-head__text">
        {crumbs && crumbs.length > 0 && (
          <nav aria-label="Vị trí" className="pd-page-crumbs">
            <ol>
              {crumbs.map((crumb, index) => (
                <li key={crumb.label}>
                  {index > 0 && (
                    <span aria-hidden="true" className="pd-page-crumbs__sep">
                      /
                    </span>
                  )}
                  {crumb.href ? (
                    <Link to={crumb.href}>{crumb.label}</Link>
                  ) : (
                    <span aria-current="page">{crumb.label}</span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}
        {kicker && <span className="pd-page-head__kicker">{kicker}</span>}
        <div className="pd-row">
          <h1 className="pd-h1">{title}</h1>
          {status}
        </div>
        {subtitle && <p className="pd-lead">{subtitle}</p>}
      </div>
      {actions && <div className="pd-page-head__actions">{actions}</div>}
    </div>
  );
}

export function SectionHeading({
  kicker,
  title,
  description,
  action,
  accent = false,
}: {
  kicker?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  accent?: boolean;
}) {
  return (
    <div className={"section-heading" + (accent ? " section-heading--accent" : "")}>
      <div className="section-heading__content">
        {kicker && <span className="section-kicker">{kicker}</span>}
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="section-heading__action">{action}</div>}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  sub,
  subTone,
  icon,
  tone = "info",
  to,
  cta,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  subTone?: "danger" | "warning";
  icon: IconName;
  tone?: Tone;
  to?: string;
  /** Dòng gợi ý hành động ở đáy thẻ khi thẻ là liên kết. */
  cta?: string;
}) {
  const numeric = typeof value === "number";
  const body = (
    <>
      <span
        className={`pd-tile pd-tone-${tone}`}
        style={{ width: 44, height: 44 }}
        aria-hidden="true"
      >
        <Icon name={icon} size={22} />
      </span>
      <span className="pd-kpi__text">
        <span className="pd-kpi__label">{label}</span>
        <span className="pd-kpi__value">
          {numeric ? <CountUp value={value as number} /> : value}
        </span>
        {sub && (
          <span
            className={`pd-kpi__sub${subTone ? ` pd-kpi__sub--${subTone}` : ""}`}
          >
            {sub}
          </span>
        )}
        {cta && to && <span className="pd-kpi__cta">{cta}</span>}
      </span>
    </>
  );
  return to ? (
    <Link to={to} className="pd-kpi pd-hover-glow pd-tilt">
      {body}
    </Link>
  ) : (
    <div className="pd-kpi pd-hover-glow pd-tilt">{body}</div>
  );
}

/** Tab dạng đoạn. Dùng cho 2–4 lựa chọn ngang hàng. */
export function SegmentedTabs<T extends string>({
  label,
  value,
  options,
  onChange,
  navigation = false,
  menuOrder = 30,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; count?: number }[];
  onChange: (value: T) => void;
  navigation?: boolean;
  menuOrder?: number;
}) {
  const hosted = useHasSecondaryMenuProvider();
  const pill = useSlidingPill(navigation && hosted ? undefined : value);
  if (navigation && hosted) return <SecondaryNavigation label={label} activeId={value}
    items={options.map(option => ({ id: option.value, label: option.label, count: option.count }))}
    onSelect={id => onChange(id as T)} order={menuOrder} />;
  return (
    <div
      ref={pill}
      className="pd-segmented prism-tabs"
      role="tablist"
      aria-label={label}
      onKeyDown={(event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        const buttons = Array.from(
          event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
        );
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        if (index < 0 || !buttons.length) return;
        event.preventDefault();
        const next =
          event.key === "Home" ? 0 :
          event.key === "End" ? buttons.length - 1 :
          (index + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
        buttons[next].focus();
        buttons[next].click();
      }}
    >
      <span className="prism-tabs__pill" aria-hidden="true" />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          tabIndex={value === o.value ? 0 : -1}
          className="pd-segmented__btn"
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.count !== undefined && (
            <span className="pd-segmented__count">{o.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

/** Bộ lọc nhanh dạng nút bật/tắt. */
export function FilterChips<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; count?: number }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="pd-filters" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="pd-filter"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.count !== undefined && (
            <span className="pd-filter__count">{o.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}
