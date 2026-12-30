import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button, type ButtonVariant } from "./Basics";

/**
 * Hộp xác nhận cho hành động quan trọng (chốt, từ chối, hủy, vô hiệu hóa, gửi bản không sửa được).
 * Focus vào nút an toàn trước, Esc để đóng, trả focus về chỗ cũ khi đóng.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = "Để sau",
  confirmVariant = "primary",
  busy = false,
  onConfirm,
  onCancel
}: {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  confirmVariant?: ButtonVariant;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const cancelAction = useRef(onCancel);
  const busyRef = useRef(busy);
  cancelAction.current = onCancel;
  busyRef.current = busy;

  useEffect(() => {
    if (!open || !dialogRef.current) return;
    const dialog = dialogRef.current;
    const opener = document.activeElement;
    if (!dialog.open) dialog.showModal();
    cancelRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [open]);

  const cancel = () => {
    if (!busyRef.current) cancelAction.current();
  };

  if (!open) return null;
  return (
    <dialog
      ref={dialogRef}
      className="pd-overlay"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-busy={busy}
      tabIndex={-1}
      style={{ width: "100%", maxWidth: "none", height: "100%", maxHeight: "none", border: 0, margin: 0, background: "transparent", color: "var(--pd-ink)" }}
      onKeyDown={(event) => {
        if (event.key !== "Tab" || event.ctrlKey || event.altKey || event.metaKey) return;
        const dialog = event.currentTarget;
        const focusables = Array.from(dialog.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [tabindex], [contenteditable="true"]'))
          .filter((element) => !element.matches(":disabled") && element.tabIndex >= 0 && element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden");
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!first || !last) {
          event.preventDefault();
          dialog.focus();
          return;
        }
        const active = document.activeElement;
        if (active === dialog || !dialog.contains(active) || (event.shiftKey ? active === first : active === last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }}
      onCancel={(event) => { event.preventDefault(); cancel(); }}
      onClick={(event) => { if (event.target === event.currentTarget) cancel(); }}
    >
      <style>{"dialog.pd-overlay::backdrop { background: var(--pd-overlay); }"}</style>
      <div className="pd-dialog">
        <header className="pd-dialog__head"><h2 className="pd-dialog__title" id={titleId}>{title}</h2></header>
        <div className="pd-dialog__body">{children}</div>
        <div className="pd-row pd-row--end pd-dialog__actions">
          <Button ref={cancelRef} variant="secondary" disabled={busy} onClick={cancel}>{cancelLabel}</Button>
          <Button variant={confirmVariant} disabled={busy} onClick={onConfirm}>{busy ? "Đang xử lý…" : confirmLabel}</Button>
        </div>
      </div>
    </dialog>
  );
}

/** Ô nhập lý do bắt buộc (từ chối, mở lại, báo bị chặn…). Lỗi gắn với đúng ô qua aria-describedby. */
export function ReasonField({
  label,
  value,
  onChange,
  error,
  placeholder,
  hint,
  rows = 3,
  maxLength
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  placeholder?: string;
  hint?: string;
  rows?: number;
  maxLength?: number;
}) {
  const id = useId();
  const msgId = `${id}-msg`;
  return (
    <div className="pd-field">
      <label className="pd-label" htmlFor={id}>
        {label}
      </label>
      <textarea
        id={id}
        className="pd-textarea"
        rows={rows}
        maxLength={maxLength}
        value={value}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? msgId : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {error ? (
        <span id={msgId} className="pd-field__error">
          {error}
        </span>
      ) : hint ? (
        <span id={msgId} className="pd-field__hint">
          {hint}
        </span>
      ) : null}
    </div>
  );
}
