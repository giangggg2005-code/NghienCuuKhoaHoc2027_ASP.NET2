/**
 * Ban do quy trinh tuong tac: hien thi thu tu cac buoc va trang thai tung buoc.
 * Chi hien thi du lieu duoc truyen vao; nhanh/gop y chi den tu `note`.
 */
import { Link } from "react-router-dom";

export type ProcessStepState = "done" | "current" | "upcoming" | "blocked";

export interface ProcessStep {
  key: string;
  label: string;
  state: ProcessStepState;
  href?: string;
  note?: string;
}

const STATE_TEXT: Record<ProcessStepState, string> = {
  done: "đã xong",
  current: "đang ở bước này",
  upcoming: "chưa tới",
  blocked: "bị chặn",
};

export function InteractiveProcessMap({
  steps,
  ariaLabel,
}: {
  steps: ProcessStep[];
  ariaLabel: string;
}) {
  if (!steps.length) return null;
  return (
    <ol className="pd-process-map" role="list" aria-label={ariaLabel}>
      {steps.map((step, index) => {
        const current = step.state === "current" ? "step" : undefined;
        const body = (
          <>
            <span className="pd-process-node__marker" aria-hidden="true">
              {index + 1}
            </span>
            <span className="pd-process-node__body">
              <span className="pd-process-node__label">{step.label}</span>
              {step.note ? (
                <span className="pd-process-node__note">{step.note}</span>
              ) : null}
            </span>
            <span className="pd-sr-only">, {STATE_TEXT[step.state]}</span>
          </>
        );
        return (
          <li
            key={step.key}
            role="listitem"
            className={`pd-process-node pd-process-node--${step.state}`}
          >
            {step.href ? (
              <Link
                className="pd-process-node__link"
                to={step.href}
                aria-current={current}
              >
                {body}
              </Link>
            ) : (
              <span
                className="pd-process-node__static"
                aria-current={current}
              >
                {body}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
