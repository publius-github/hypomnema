import { useEffect, useRef, useState } from "react";
import { useDialogFocus } from "../hooks/useDialogFocus";

// In-app replacements for window.confirm/prompt: native dialogs clash
// with the app styling and window.prompt is unreliable in WebView2.

/** The open dialogs, oldest first: only the top one answers Escape, and
 *  each stands over the ones under it. */
const openDialogs: symbol[] = [];

/**
 * The shell of every desktop dialog: the dimmed backdrop (a mousedown
 * on it cancels), the panel (rounded-xl border bg-surface shadow-xl),
 * keyboard focus held inside (useDialogFocus) and Escape. Escape is
 * heard after the dialog's own fields have had it - a field that uses
 * it (a subtask edit cancelling) marks it handled and the dialog stays -
 * and only by the topmost dialog, so a task dialog over a list dialog,
 * or a confirmation over either, closes alone.
 */
export function Backdrop({
  label,
  onCancel,
  children,
  className = "max-h-full w-[400px] max-w-full gap-3 p-5",
  placement = "center",
}: {
  label: string;
  onCancel: () => void;
  children: React.ReactNode;
  /** the panel's size (width, max-width, max-height), padding, gap and overflow */
  className?: string;
  /** "top": under the top edge, where a palette or a quick add sits */
  placement?: "center" | "top";
}) {
  const dialogRef = useDialogFocus();
  // how many dialogs stand under this one, read once as it opens
  const [depth] = useState(() => openDialogs.length);
  const cancel = useRef(onCancel);
  cancel.current = onCancel;
  useEffect(() => {
    const id = Symbol(label);
    openDialogs.push(id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (openDialogs[openDialogs.length - 1] !== id) return;
      e.preventDefault();
      cancel.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      openDialogs.splice(openDialogs.indexOf(id), 1);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    // the backdrop is a mouse convenience; Escape is the keyboard's way out
    <div
      role="presentation"
      className={`fixed inset-0 flex justify-center bg-black/40 p-3 sm:p-6 ${
        placement === "top" ? "items-start pt-24 sm:pt-24" : "items-center"
      }`}
      style={{ zIndex: 30 + depth }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`flex flex-col rounded-xl border border-line bg-surface shadow-xl ${className}`}
      >
        {children}
      </div>
    </div>
  );
}

export function ConfirmModal({
  title,
  message,
  confirmLabel = "Delete",
  onConfirm,
  onCancel,
}: {
  title: string;
  message?: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const row = useRef<HTMLDivElement>(null);

  // Left/Right (and Up/Down) walk the two buttons, so the dialog can be
  // answered without reaching for the mouse or knowing that Tab is the
  // only way through. Focus stays visible on whichever button is armed;
  // Enter/Space then activate it the way a button always does.
  const onKeyDown = (e: React.KeyboardEvent) => {
    const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
    if (!keys.includes(e.key)) return;
    const buttons = Array.from(
      row.current?.querySelectorAll("button") ?? [],
    ) as HTMLButtonElement[];
    if (buttons.length === 0) return;
    e.preventDefault();
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const delta = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1;
    const next = current < 0 ? 0 : (current + delta + buttons.length) % buttons.length;
    buttons[next].focus();
  };

  return (
    <Backdrop label={title} onCancel={onCancel}>
      <span className="text-sm font-semibold">{title}</span>
      {message && <p className="text-sm text-content-muted">{message}</p>}
      <div
        ref={row}
        // the arrow keys walk the two buttons, as in a toolbar
        role="toolbar"
        className="flex justify-end gap-2 pt-1"
        onKeyDown={onKeyDown}
      >
        {/* focus lands on Cancel: Enter must never confirm a destructive
            action by accident */}
        <button
          className="btn-secondary focus:border-accent focus:outline-hidden focus-visible:border-accent"
          onClick={onCancel}
          autoFocus
        >
          Cancel
        </button>
        <button
          className="btn-danger px-3 py-1.5 text-sm focus:outline-hidden focus:ring-2 focus:ring-danger/50"
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </Backdrop>
  );
}

export function PromptModal({
  title,
  initial = "",
  placeholder,
  submitLabel = "OK",
  onSubmit,
  onCancel,
}: {
  title: string;
  initial?: string;
  placeholder?: string;
  submitLabel?: string;
  onSubmit: (value: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initial);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const submit = () => {
    if (value.trim()) onSubmit(value.trim());
  };

  return (
    <Backdrop label={title} onCancel={onCancel}>
      <span className="text-sm font-semibold">{title}</span>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          ref={inputRef}
          className="input w-full"
          placeholder={placeholder}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </form>
      <div className="flex justify-end gap-2 pt-1">
        <button
          className="btn-secondary"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          className="btn-primary px-3"
          onClick={submit}
        >
          {submitLabel}
        </button>
      </div>
    </Backdrop>
  );
}
