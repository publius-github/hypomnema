/**
 * A screen's top bar: one height on every phone screen (the Day header's
 * 44px buttons plus 6px either side), so its bottom hairline sits at the
 * same place whichever tab or screen is open, whatever the bar holds - a
 * back button, a search field, the Lists/Checklists tabs.
 */
export const BAR = "h-14 shrink-0 border-b border-line";

/**
 * The field and Add button that end Day, a list and the Lists index: the
 * Day rows' 15px type on a 38px row, so the input reads as one more line
 * of the screen rather than the loudest thing on it.
 */
export const ADD_FIELD =
  "min-w-0 flex-1 rounded-lg border border-line bg-surface-alt px-3 py-1.5 text-[0.9375rem] leading-6";
export const ADD_BUTTON =
  "rounded-lg bg-accent-fill px-3 py-1.5 text-[0.9375rem] font-medium leading-6 text-white";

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
