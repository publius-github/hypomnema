/**
 * A screen's top bar: one height on every phone screen (the Day header's
 * 44px buttons plus 6px either side), so its bottom hairline sits at the
 * same place whichever tab or screen is open, whatever the bar holds - a
 * back button, a search field, the Lists/Checklists tabs.
 */
export const BAR = "h-14 shrink-0 border-b border-line";

/**
 * The phone's one control size: every button and one-line field in a
 * screen's content stands 34px (Notes' + Note: a 20px line, 6px over and
 * under, a 1px border), so no screen has a bigger or a smaller one. Rows
 * stay 44px - the whole row is the target - and so do the bar's icons.
 * plugins/_sdk/base.css mirrors these (.hk-add-*, .hk-set, .hk-primary,
 * .hk-secondary, .touch-controls).
 */
export const BUTTON =
  "rounded-lg border border-line px-3 py-1.5 text-sm leading-5 disabled:opacity-50";
export const BUTTON_PRIMARY =
  "rounded-lg border border-accent-fill bg-accent-fill px-3 py-1.5 text-sm font-medium leading-5 text-white disabled:opacity-50";
export const BUTTON_DANGER =
  "rounded-lg border border-danger/50 px-3 py-1.5 text-sm leading-5 text-danger disabled:opacity-50";
/**
 * A one-line field or a select at the same 34px; the 15px body type.
 * Focus shows as the accent border, as the desktop's .input and the
 * plugins' .hk-input: without it the WebView drew its own bright ring.
 */
export const FIELD =
  "rounded-lg border border-line px-3 py-1.5 text-[0.9375rem] leading-5 outline-hidden focus:border-accent";

/** The field and Add button that end Day, a list and the Lists index. */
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
