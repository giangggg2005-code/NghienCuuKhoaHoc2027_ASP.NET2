import type { HTMLInputTypeAttribute } from "react";
import { Field } from "./shared";
export function Input({
  name,
  label,
  type = "text",
  initial,
  required = true,
  step,
  min,
  max,
}: {
  name: string;
  label: string;
  type?: HTMLInputTypeAttribute;
  initial?: string | number | null;
  required?: boolean;
  step?: string;
  min?: number;
  max?: number;
}) {
  return (
    <Field label={label}>
      <input
        aria-label={label}
        name={name}
        type={type}
        defaultValue={initial ?? ""}
        required={required}
        step={step}
        min={min}
        max={max}
      />
    </Field>
  );
}
export function Area({
  name,
  label,
  initial,
  required = false,
  maxLength = 4000,
  hint,
}: {
  name: string;
  label: string;
  initial?: string;
  required?: boolean;
  maxLength?: number;
  hint?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      <textarea
        aria-label={label}
        name={name}
        defaultValue={initial ?? ""}
        required={required}
        maxLength={maxLength}
      />
    </Field>
  );
}
export const scoreDisplay = (value: string | number) => {
  const [a, b = ""] = (
    typeof value === "number" && /e/i.test(String(value))
      ? value.toFixed(9)
      : String(value)
  ).split(".");
  const hundred =
    BigInt(a) * 100n +
    BigInt(b.padEnd(3, "0").slice(0, 2)) +
    (Number(b.padEnd(3, "0")[2]) >= 5 ? 1n : 0n);
  return String(hundred / 100n) + "," + String(hundred % 100n).padStart(2, "0");
};
