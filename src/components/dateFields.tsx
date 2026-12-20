// One masked date input for every date-typing spot (Scheduled,
// Birthdays): digits only, hyphens appear on their own the moment a
// segment is complete, same font and colors everywhere.

/**
 * Formats digits into groups joined by hyphens. With `eager` a trailing
 * hyphen is appended as soon as a group completes ("2026" -> "2026-"),
 * so the next digit always lands in the next segment; while deleting,
 * the trailing hyphen is dropped so backspace never fights the mask.
 */
export function maskDigits(
  digits: string,
  groups: number[],
  eager: boolean,
): string {
  const parts: string[] = [];
  let rest = digits;
  for (const size of groups) {
    if (rest.length === 0) break;
    parts.push(rest.slice(0, size));
    rest = rest.slice(size);
  }
  let out = parts.join("-");
  const lastComplete =
    parts.length > 0 && parts[parts.length - 1].length === groups[parts.length - 1];
  if (eager && lastComplete && parts.length < groups.length) out += "-";
  return out;
}

function MaskedDateInput({
  groups,
  value,
  onChange,
  placeholder,
  className = "",
  required = false,
}: {
  groups: number[];
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
  required?: boolean;
}) {
  const max = groups.reduce((a, b) => a + b, 0);
  const handle = (raw: string) => {
    let digits = raw.replace(/\D/g, "").slice(0, max);
    const prevDigits = value.replace(/\D/g, "");
    const shrinking = raw.length < value.length;
    // backspace over a hyphen: the user means to delete the digit
    // before it, otherwise the mask would re-insert the hyphen forever
    if (shrinking && digits === prevDigits && digits.length > 0) {
      digits = digits.slice(0, -1);
    }
    onChange(maskDigits(digits, groups, !shrinking));
  };
  return (
    <input
      className={`input font-mono ${className}`}
      inputMode="numeric"
      placeholder={placeholder}
      required={required}
      value={value}
      onChange={(e) => handle(e.target.value)}
    />
  );
}

/** MM-DD */
export function MonthDayInput(props: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  required?: boolean;
}) {
  return <MaskedDateInput groups={[2, 2]} placeholder="MM-DD" {...props} />;
}

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * A date as the app writes it everywhere, day before month whatever the
 * system's locale: "10 Dec 2026" (the charts' dateLabel), "10 Dec" with
 * `year: false`. The phone's WebView is often en-US, which would put the
 * month first.
 */
export function dayMonth(dateISO: string, year = true): string {
  const day = `${Number(dateISO.slice(8, 10))} ${MONTHS_SHORT[Number(dateISO.slice(5, 7)) - 1]}`;
  return year ? `${day} ${dateISO.slice(0, 4)}` : day;
}

/**
 * A picked date: the field shows it as "10 Dec 2026" and a tap opens the
 * system calendar. The native date input lays over it unseen, since its
 * own text follows the system locale (mm/dd/yyyy on an en-US phone).
 * plugins/_sdk/base.css mirrors it (.date-pick, .date-pick-input), as
 * metric-card.js builds its date field. The one date field of the app,
 * desktop and phone: the day grid's jump, the Journal, the task dialog,
 * Upcoming, the schedule builder, a metric's day.
 *
 * `onChange` gets a whole date or "" (cleared), never a year still being
 * typed: a key pressed in the unseen field passes through 0002-, 0020-,
 * 0202-, each of which would land as a date. Enter or Space opens the
 * calendar, as a click does.
 */
export function DatePick({
  value,
  onChange,
  className = "",
  max = "9999-12-31",
  disabled = false,
  placeholder = "Date",
  title,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  max?: string;
  disabled?: boolean;
  placeholder?: string;
  title?: string;
  "aria-label"?: string;
}) {
  const open = (input: HTMLInputElement) => {
    try {
      input.showPicker?.();
    } catch {
      // an older WebView opens it on the tap itself
    }
  };
  return (
    <label
      title={title}
      className={`relative flex items-center focus-within:border-accent ${className}`}
    >
      <span className={`truncate ${value ? "" : "text-content-muted"}`}>
        {value ? dayMonth(value) : placeholder}
      </span>
      <input
        type="date"
        value={value}
        // the bounds cap the year segment at 4 digits
        min="1970-01-01"
        max={max}
        disabled={disabled}
        aria-label={ariaLabel ?? title}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "" || Number(v.slice(0, 4)) >= 1970) onChange(v);
        }}
        onClick={(e) => open(e.currentTarget)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open(e.currentTarget);
          }
        }}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
      />
    </label>
  );
}
