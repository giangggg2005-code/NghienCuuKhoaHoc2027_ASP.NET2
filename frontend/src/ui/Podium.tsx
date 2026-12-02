/**
 * Xep hang dang buc (podium) - lay y tuong bang xep hang Top-3 cua du an
 * Quan Ly Rap Chieu Phim: ba noi dung dau tien duoc day len theo thu tu,
 * con lai giu nguyen thu tu. Chi hien thi so lieu da co that tu nguon du lieu.
 */
import { Link } from "react-router-dom";

export interface PodiumItem {
  label: string;
  value: number;
  /** Don vi ghi kem so lieu (vd: "nhom", "luot"). */
  unit?: string;
  href?: string;
  meta?: string;
}

export function Podium({
  items,
  ariaLabel,
  limit = 3,
}: {
  items: PodiumItem[];
  ariaLabel: string;
  limit?: number;
}) {
  const ranked = [...items]
    .filter((i) => Number.isFinite(i.value))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
  if (!ranked.length) return null;
  const top = ranked[0].value || 1;
  return (
    <ol className="pd-podium" aria-label={ariaLabel}>
      {ranked.map((item, index) => (
        <li
          key={item.label}
          className={`pd-podium-item pd-podium-item--${index + 1}`}
          style={{ ["--pd-podium-share" as string]: String(item.value / top) }}
        >
          <span className="pd-podium-item__rank" aria-hidden="true">
            {index + 1}
          </span>
          <span className="pd-podium-item__text">
            {item.href ? (
              <Link to={item.href}>{item.label}</Link>
            ) : (
              <strong>{item.label}</strong>
            )}
            {item.meta && <small>{item.meta}</small>}
          </span>
          <span className="pd-podium-item__value">
            {item.value.toLocaleString("vi-VN")}
            {item.unit && <small>{item.unit}</small>}
          </span>
          <span
            className="pd-podium-item__bar"
            aria-hidden="true"
            role="presentation"
          />
        </li>
      ))}
    </ol>
  );
}
