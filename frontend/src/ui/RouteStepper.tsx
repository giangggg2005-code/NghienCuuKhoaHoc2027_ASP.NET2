import { PROJECT_STAGES } from "../domain/status";
import { Icon } from "./Icon";

/**
 * Lộ trình 8 bước của một nhóm (yếu tố nhận diện chính của sản phẩm).
 * Dùng trên nền xanh của Hero. `current` là chỉ số bước hiện tại (0–7).
 */
export function RouteStepper({ current, steps = PROJECT_STAGES as readonly string[] }: { current: number; steps?: readonly string[] }) {
  return (
    <ol className="pd-route" aria-label="Lộ trình dự án của nhóm" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
      {steps.map((label, i) => {
        const done = i < current;
        const isCurrent = i === current;
        return (
          <li key={label} className="pd-route__step" aria-current={isCurrent ? "step" : undefined}>
            <div className="pd-route__rail">
              <span className={`pd-route__line${i === 0 ? " pd-route__line--none" : i <= current ? " pd-route__line--done" : ""}`} aria-hidden="true" />
              <span className={`pd-route__dot${done ? " pd-route__dot--done" : isCurrent ? " pd-route__dot--current" : ""}`} aria-hidden="true">
                {done ? <Icon name="check" size={16} strokeWidth={3} /> : i + 1}
              </span>
              <span className={`pd-route__line${i === steps.length - 1 ? " pd-route__line--none" : i < current ? " pd-route__line--done" : ""}`} aria-hidden="true" />
            </div>
            <span className={`pd-route__label${done ? " pd-route__label--done" : isCurrent ? " pd-route__label--current" : ""}`}>
              {label}
              <span className="pd-sr-only">{done ? ", đã xong" : isCurrent ? ", đang ở bước này" : ", chưa tới"}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
