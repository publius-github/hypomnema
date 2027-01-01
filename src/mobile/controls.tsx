import { useEffect, useRef, useState, type ReactNode } from "react";
import { useBackStep } from "./back";

/**
 * A screen's top bar: one height on every phone screen (the Day header's
 * 44px buttons plus 6px either side), so its bottom hairline sits at the
 * same place whichever tab or screen is open, whatever the bar holds - a
 * back button, a search field, the Lists/Checklists tabs.
 */
export const BAR = "h-14 shrink-0 border-b border-line";

/**
 * The arrow of a way back or forward (the day header's ‹ ›, BackButton),
 * drawn rather than a glyph: a glyph's size is the system font's to
 * decide and came out tiny; strokes in currentColor take the button's
 * tint. Mirror: plugins/_sdk/kit.js CHEVRON.
 */
export function Chevron({ back }: { back?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={back ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} />
    </svg>
  );
}

/** The ✕ that closes a sheet or an overlay, drawn as Chevron is. */
export function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={22}
      height={22}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      aria-hidden
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

/**
 * The way back at the left of a screen's BAR: the chevron and where it
 * leads ("Back", "More", the list's group), 44px tall like the bar's
 * other icons, muted. The system back gesture does the same
 * (useBackStep). Mirror: plugins/_sdk/kit.js screen (.hk-back).
 */
export function BackButton({
  label = "Back",
  onClick,
}: {
  label?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      // "Back to Lists": the bare name would read as the tab of that name
      aria-label={label === "Back" ? "Back" : `Back to ${label}`}
      className="flex h-11 min-w-0 max-w-[45%] shrink-0 items-center pr-2 text-content-muted"
    >
      <Chevron back />
      <span className="truncate">{label}</span>
    </button>
  );
}

/**
 * The phone's one control size: every button and one-line field in a
 * screen's content stands 34px (Notes' + Note: a 20px line, 6px over and
 * under, a 1px border), so no screen has a bigger or a smaller one. A
 * list's rows stay 44px (ROW) - the whole row is the target - and so do
 * the bar's icons; a settings row (settings/rows.tsx) stands at least
 * 48px, the Android settings height.
 * plugins/_sdk/base.css mirrors these (.hk-add-*, .hk-set, .hk-primary,
 * .hk-secondary, .touch-controls).
 *
 * And one width: 88px (ACTION_WIDTH), which the short words (Add, Save,
 * Go to…, Cancel) share, so buttons near each other line up; only a longer
 * label makes a button wider.
 *
 * What a button does shows in its look: an outline or the accent fill is
 * pressed and acts; a tinted area with no outline (CHOICE) is the chosen
 * one of a few.
 */
export const ACTION_WIDTH = "min-w-22";
export const BUTTON =
  "min-w-22 rounded-lg border border-line px-3 py-1.5 text-sm leading-5 disabled:opacity-50";
export const BUTTON_PRIMARY =
  "min-w-22 rounded-lg border border-accent-fill bg-accent-fill px-3 py-1.5 text-sm font-medium leading-5 text-white disabled:opacity-50";
export const BUTTON_DANGER =
  "min-w-22 rounded-lg border border-danger/50 px-3 py-1.5 text-sm leading-5 text-danger disabled:opacity-50";
/**
 * A one-line field or a select at the same 34px; the 15px body type.
 * Focus shows as the accent border, as the desktop's .input and the
 * plugins' .hk-input: without it the WebView drew its own bright ring.
 */
export const FIELD =
  "rounded-lg border border-line px-3 py-1.5 text-[0.9375rem] leading-5 outline-hidden focus:border-accent";

/** A field and its Add button: AddBar's once it is open, a new subtask. */
export const ADD_FIELD = `min-w-0 flex-1 bg-surface-alt ${FIELD}`;
export const ADD_BUTTON = BUTTON_PRIMARY;

/**
 * The phone's body type: the Day rows' 15px on a 24px line. Task rows,
 * note and journal lists, settings, search results and the writing
 * surfaces all read in it, so no screen is a size up from the others.
 */
export const TEXT = "text-[0.9375rem] leading-6";

/**
 * A tappable row of a plain list (notes, journal entries, More, search
 * hits): 10px over and under a 24px line makes the 44px touch target and
 * no more - the rows used to stand 56px apart.
 */
export const ROW = `px-4 py-2.5 ${TEXT}`;

/**
 * A switch, where the desktop uses a checkbox. On a touch screen the
 * switch is the convention for "this setting is on": it reads its state
 * at a glance and offers a target the width of a fingertip.
 */
export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="shrink-0"
    >
      <SwitchKnob checked={checked} />
    </button>
  );
}

/** The switch's look alone, for a row that is itself the switch. */
export function SwitchKnob({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={`relative block h-7 w-12 shrink-0 rounded-full transition-colors ${
        checked ? "bg-accent" : "bg-line"
      }`}
    >
      <span
        className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-5" : ""
        }`}
      />
    </span>
  );
}

/**
 * The look of one choice among a few, the same on every switch of the
 * phone: the chosen one tinted in the accent (bg-accent/15 text-accent),
 * the others muted, rounded-lg, no outline. TabSwitch, the Tracker's
 * period switch (PeriodBar) and the plugin kit (.hk-segmented, and .seg on
 * the phone) all wear it.
 */
// no padding of its own: py-2 in a screen's bar (TabSwitch, as Lists), CHOICE_BUTTON
// in the content
export const CHOICE = "rounded-lg text-sm font-medium";
export const choiceTone = (selected: boolean) =>
  selected ? "bg-accent/15 text-accent" : "text-content-muted";
/**
 * A choice in a screen's content (PeriodBar, the task
 * editor's Status, the folder picker's shortcuts), at the one 34px of every
 * content control, the choices of one switch equally wide; with aria-pressed on the chosen one. Mirror:
 * plugins/_sdk/base.css .hk-segmented and, on the phone, .seg.
 */
export const CHOICE_BUTTON = `min-h-[2.125rem] px-3 py-1.5 leading-5 ${CHOICE}`;

/**
 * The tabs at the top of a screen that has a few views (Lists/Checklists,
 * Upcoming's Scheduled/Birthdays/Recurring, a plugin's sections): equal
 * buttons in the screen's BAR. Mirror: plugins/_sdk/base.css .hk-segmented.
 */
export function TabSwitch<T extends string>({
  label,
  tabs,
  current,
  onSelect,
}: {
  label: string;
  tabs: readonly { id: T; label: string }[];
  current: T;
  onSelect: (id: T) => void;
}) {
  return (
    <div role="tablist" aria-label={label} className={`flex items-center gap-1 px-2 ${BAR}`}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={current === tab.id}
          onClick={() => onSelect(tab.id)}
          className={`min-w-0 flex-1 truncate py-2 ${CHOICE} ${choiceTone(current === tab.id)}`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

/** One thing an AddBar makes: its button reads "+ label". */
export type AddKind<T extends string> = {
  id: T;
  label: string;
  placeholder: string;
};

/**
 * The foot of every screen that makes things by name (the Day, the
 * calendar, a list, a group, the Lists index, Notes): one row, at rest a
 * "+ Task" button per kind and an optional action at the right (Go to…).
 * A button turns the row into the field, focused so the keyboard comes up,
 * with Add. Back, or leaving the field empty, brings the buttons back.
 *
 * `onAdd` gets the trimmed text; answering false (refused) gives the text
 * back unless something new was typed. `keepOpen` holds the field open
 * after an add, for things entered several in a row (tasks). `openNow`
 * opens the first kind from outside (a widget's +); `onOpened` clears it.
 * `renderField` draws a field of its own (a note's name with its .md).
 * Mirror: plugins/_sdk/kit.js addBar and addRow (.hk-add-bar).
 */
export function AddBar<T extends string>({
  kinds,
  onAdd,
  keepOpen = false,
  action,
  openNow = false,
  onOpened,
  renderField,
}: {
  kinds: readonly AddKind<T>[];
  onAdd: (text: string, kind: T) => void | Promise<boolean | void>;
  keepOpen?: boolean;
  action?: ReactNode;
  openNow?: boolean;
  onOpened?: () => void;
  renderField?: (field: {
    kind: T;
    value: string;
    onChange: (value: string) => void;
    onEnter: () => void;
    placeholder: string;
  }) => ReactNode;
}) {
  const [open, setOpen] = useState<T | null>(null);
  const [text, setText] = useState("");
  const row = useRef<HTMLDivElement>(null);
  const first = kinds[0].id;
  const current = kinds.find((entry) => entry.id === open);

  useBackStep(open !== null, () => setOpen(null));
  useEffect(() => {
    if (open !== null) row.current?.querySelector("input")?.focus();
  }, [open]);
  useEffect(() => {
    if (!openNow) return;
    setOpen(first);
    // already open: the effect above does not run again
    row.current?.querySelector("input")?.focus();
    onOpened?.();
  }, [openNow, first, onOpened]);

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed || open === null) return;
    const kind = open;
    setText("");
    if (!keepOpen) setOpen(null);
    void Promise.resolve(onAdd(trimmed, kind)).then((ok) => {
      if (ok !== false) return;
      setText((now) => now || trimmed);
      setOpen((now) => now ?? kind);
    });
  };

  if (!current) {
    return (
      <div className="flex shrink-0 items-center gap-2 border-t border-line p-2">
        {kinds.map((entry) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => setOpen(entry.id)}
            className={`${BUTTON} text-accent`}
          >
            + {entry.label}
          </button>
        ))}
        {action && <div className="ml-auto flex">{action}</div>}
      </div>
    );
  }
  const field = {
    value: text,
    onChange: setText,
    onEnter: submit,
    placeholder: current.placeholder,
  };
  return (
    <div
      ref={row}
      onBlur={(e) => {
        if (!text.trim() && !e.currentTarget.contains(e.relatedTarget)) {
          setOpen(null);
        }
      }}
      className="flex shrink-0 gap-2 border-t border-line p-2"
    >
      {renderField ? (
        renderField({ kind: current.id, ...field })
      ) : (
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder={current.placeholder}
          className={ADD_FIELD}
        />
      )}
      <button
        type="button"
        // the focus stays in the field, so the keyboard does not drop
        // between one task and the next
        onMouseDown={(e) => e.preventDefault()}
        onClick={submit}
        className={ADD_BUTTON}
      >
        Add
      </button>
    </div>
  );
}

/**
 * A strip across a screen under its bar: something went wrong (`danger`:
 * an error, a file that would not load) or wants a look (`warn`: a
 * folder that is not there, a permission missing). The tone at 10%
 * behind text in the tone, the body type's small size, and at its right
 * an optional action at the one 34px (BUTTON, or BUTTON_PRIMARY when it
 * is the way out).
 */
export function Banner({
  tone,
  children,
  action,
}: {
  tone: "danger" | "warn";
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      className={`flex shrink-0 items-center gap-3 border-b px-4 py-2 text-sm ${
        tone === "danger"
          ? "border-danger/40 bg-danger/10 text-danger"
          : "border-warn/40 bg-warn/10 text-warn"
      }`}
    >
      <div className="min-w-0 flex-1 wrap-break-word">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/**
 * What a list or a screen says when it has nothing (and while it loads):
 * centered, muted, the same size and room on every screen. An `li` in a
 * list, `as="p"` anywhere else; `className` adds layout (flex-1 to hold
 * the add row at the bottom, a button under the words).
 */
export function Empty({
  children,
  as: Tag = "li",
  className = "",
}: {
  children: ReactNode;
  as?: "li" | "p";
  className?: string;
}) {
  return (
    <Tag className={`px-4 py-8 text-center text-sm text-content-muted ${className}`}>
      {children}
    </Tag>
  );
}

/**
 * The last line of an editor that opens under its row (Upcoming,
 * Reminders): Save at the start, Delete at the end, so nothing is deleted
 * by a tap on the closed row.
 */
export function EditActions({
  valid,
  onSave,
  onDelete,
}: {
  valid: boolean;
  onSave: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <button disabled={!valid} onClick={onSave} className={BUTTON_PRIMARY}>
        Save
      </button>
      <span className="flex-1" />
      <button onClick={onDelete} className={BUTTON_DANGER}>
        Delete
      </button>
    </div>
  );
}

/**
 * The add form of a phone list of rules (Upcoming, Reminders), folded away
 * until asked for, at the top of its list:
 * open, it would push the list down; at the bottom it would sit under
 * a long list's worth of scrolling.
 */
export function AddBox({
  children,
  onAdd,
}: {
  children: ReactNode;
  onAdd: () => void;
}) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className={`${BUTTON_PRIMARY} m-2 self-start`}
      >
        + Add
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-2 border-b border-line p-2">
      {children}
      <div className="flex gap-2">
        <button
          onClick={onAdd}
          className={BUTTON_PRIMARY}
        >
          Add
        </button>
        <button
          onClick={() => setOpen(false)}
          className={BUTTON}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
