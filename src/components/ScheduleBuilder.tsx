import { clampEvery, everyFields, parseEvery, type Every, type EveryUnit } from "../lib/every";
import { todayISO } from "../lib/tasks";

/**
 * The one way every schedule is entered: Simple (every day, weekly on
 * chosen weekdays, monthly on a date, monthly on the 1st/2nd/.../last
 * weekday) or a raw cron expression, plus "only every N weeks / months,
 * counting from a date". Recurring rules (desktop and phone) use all of
 * it; the weekly focus rotation uses the every-N part (`EveryControl`).
 */

const WEEKDAYS = [
  { cron: 1, label: "Mon" },
  { cron: 2, label: "Tue" },
  { cron: 3, label: "Wed" },
  { cron: 4, label: "Thu" },
  { cron: 5, label: "Fri" },
  { cron: 6, label: "Sat" },
  { cron: 0, label: "Sun" },
];

export type Frequency = "daily" | "weekly" | "monthly" | "nth";

export interface BuilderState {
  mode: "simple" | "cron";
  frequency: Frequency;
  weekdays: Set<number>;
  monthDay: number;
  /** "nth" frequency: which weekdays of the month (1-4, 5 = last) */
  ordinals: Set<number>;
  /** every N weeks / months; N = 1 thins nothing */
  every: Every;
  cron: string;
}

const ORDINALS = [
  { n: 1, label: "1st" },
  { n: 2, label: "2nd" },
  { n: 3, label: "3rd" },
  { n: 4, label: "4th" },
  { n: 5, label: "last" },
];

/** Maps the simple patterns the builder emits back into Simple mode, so
 * editing a rule created with weekday chips does not confront the user
 * with raw cron; anything else opens in Cron mode. */
export function parseSchedule(cron: string, every?: string | null, from?: string | null): BuilderState {
  const base: BuilderState = {
    mode: "cron",
    frequency: "daily",
    weekdays: new Set([1]),
    monthDay: 1,
    ordinals: new Set([1]),
    every: parseEvery(every, from),
    cron,
  };
  const simple = (patch: Partial<BuilderState>): BuilderState => ({
    ...base,
    mode: "simple",
    ...patch,
  });
  const trimmed = cron.trim();
  if (trimmed === "" || trimmed === "0 0 * * *") {
    // thinning a daily rule means nothing: keep it visible in Cron mode
    return base.every.n > 1 ? base : simple({ frequency: "daily" });
  }
  const weekly = trimmed.match(/^0 0 \* \* ([0-6](?:,[0-6])*)$/);
  if (weekly) {
    const unitFits = base.every.n <= 1 || base.every.unit === "w";
    return unitFits
      ? simple({
          frequency: "weekly",
          weekdays: new Set(weekly[1].split(",").map(Number)),
        })
      : base;
  }
  const monthly = trimmed.match(/^0 0 ([1-9]|[12]\d|3[01]) \* \*$/);
  if (monthly) {
    const unitFits = base.every.n <= 1 || base.every.unit === "m";
    return unitFits
      ? simple({ frequency: "monthly", monthDay: Number(monthly[1]) })
      : base;
  }
  const nth = trimmed.match(/^0 0 \* \* ((?:[0-6](?:#[1-4]|L)(?:,|$))+)$/);
  if (nth && (base.every.n <= 1 || base.every.unit === "m")) {
    const pairs = nth[1].split(",").map((p) => ({
      day: Number(p[0]),
      ord: p.endsWith("L") ? 5 : Number(p[2]),
    }));
    const days = new Set(pairs.map((p) => p.day));
    const ords = new Set(pairs.map((p) => p.ord));
    // only a full weekdays x ordinals grid is a Simple pattern; "1#1,5#2"
    // is not, and would change meaning if re-built from the chips
    if (pairs.length === days.size * ords.size) {
      return simple({ frequency: "nth", weekdays: days, ordinals: ords });
    }
  }
  return base;
}

/** The unit the Simple frequency counts in; Cron mode lets the user pick. */
function unitOf(s: BuilderState): EveryUnit {
  if (s.mode === "cron") return s.every.unit;
  return s.frequency === "weekly" ? "w" : "m";
}

export function buildSchedule(s: BuilderState): string | null {
  if (s.mode === "cron") return s.cron.trim() || null;
  switch (s.frequency) {
    case "daily":
      return "0 0 * * *";
    case "weekly": {
      if (s.weekdays.size === 0) return null;
      const days = [...s.weekdays].sort((a, b) => a - b).join(",");
      return `0 0 * * ${days}`;
    }
    case "monthly":
      return `0 0 ${s.monthDay} * *`;
    case "nth": {
      if (s.weekdays.size === 0 || s.ordinals.size === 0) return null;
      const days = [...s.weekdays].sort((a, b) => a - b);
      const ords = [...s.ordinals].sort((a, b) => a - b);
      const dow = days
        .flatMap((d) => ords.map((o) => (o === 5 ? `${d}L` : `${d}#${o}`)))
        .join(",");
      return `0 0 * * ${dow}`;
    }
  }
}

/** The rule's `every` / `from` keys; a daily rule has none. */
export function buildEvery(s: BuilderState): { every?: string; from?: string } {
  if (s.mode === "simple" && s.frequency === "daily") return {};
  return everyFields({ ...s.every, unit: unitOf(s) });
}

export function ScheduleBuilder({
  state,
  onChange,
  size = "normal",
}: {
  state: BuilderState;
  onChange: (state: BuilderState) => void;
  /** "touch": bigger targets, for the phone */
  size?: "normal" | "touch";
}) {
  const chip = size === "touch" ? "px-3 py-2 text-sm" : "px-2 py-1 text-xs";
  const toggle = (set: Set<number>, n: number) => {
    const next = new Set(set);
    if (next.has(n)) next.delete(n);
    else next.add(n);
    return next;
  };
  const weekdayChips = (
    <span className="flex gap-1">
      {WEEKDAYS.map((d) => (
        <button
          key={d.cron}
          type="button"
          className={`rounded-md border ${chip} ${
            state.weekdays.has(d.cron)
              ? "border-accent bg-accent/15 text-accent"
              : "border-line text-content-muted hover:text-content"
          }`}
          onClick={() =>
            onChange({ ...state, weekdays: toggle(state.weekdays, d.cron) })
          }
        >
          {d.label}
        </button>
      ))}
    </span>
  );
  const unit = unitOf(state);
  const showEvery =
    state.mode === "cron" || state.frequency !== "daily";
  return (
    <>
      <div className="flex gap-1">
        {(["simple", "cron"] as const).map((m) => (
          <button
            key={m}
            type="button"
            className={`rounded-md px-3 py-1 text-xs font-medium capitalize ${
              state.mode === m
                ? "bg-accent/15 text-accent"
                : "text-content-muted hover:text-content"
            }`}
            onClick={() => {
              // switching to cron shows the schedule the simple state
              // builds, so nothing silently changes meaning
              if (m === "cron" && state.mode === "simple") {
                onChange({
                  ...state,
                  mode: m,
                  cron: buildSchedule(state) ?? state.cron,
                  every: { ...state.every, unit: unitOf(state) },
                });
              } else {
                onChange({ ...state, mode: m });
              }
            }}
          >
            {m === "simple" ? "Simple" : "Cron expression"}
          </button>
        ))}
      </div>

      {state.mode === "simple" ? (
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="input w-44"
            value={state.frequency}
            onChange={(e) =>
              onChange({ ...state, frequency: e.target.value as Frequency })
            }
          >
            <option value="daily">Every day</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly, on a date</option>
            <option value="nth">Monthly, on a weekday</option>
          </select>
          {state.frequency === "weekly" && weekdayChips}
          {state.frequency === "monthly" && (
            <label className="flex items-center gap-1 text-xs text-content-muted">
              on day
              <input
                className="input w-16"
                type="number"
                min={1}
                max={31}
                value={state.monthDay}
                onChange={(e) =>
                  onChange({
                    ...state,
                    monthDay: Math.min(
                      31,
                      Math.max(1, Number(e.target.value) || 1),
                    ),
                  })
                }
              />
            </label>
          )}
          {state.frequency === "nth" && (
            <>
              <span className="flex gap-1">
                {ORDINALS.map((o) => (
                  <button
                    key={o.n}
                    type="button"
                    className={`rounded-md border ${chip} ${
                      state.ordinals.has(o.n)
                        ? "border-accent bg-accent/15 text-accent"
                        : "border-line text-content-muted hover:text-content"
                    }`}
                    onClick={() =>
                      onChange({ ...state, ordinals: toggle(state.ordinals, o.n) })
                    }
                  >
                    {o.label}
                  </button>
                ))}
              </span>
              {weekdayChips}
            </>
          )}
        </div>
      ) : (
        <input
          className="input w-48 font-mono"
          placeholder="0 0 * * 1-5"
          title="Cron: minute hour day-of-month month day-of-week"
          value={state.cron}
          onChange={(e) => onChange({ ...state, cron: e.target.value })}
        />
      )}

      {showEvery && (
        <EveryControl
          value={state.every}
          onChange={(every) => onChange({ ...state, every })}
          unit={state.mode === "cron" ? undefined : unit}
          size={size}
        />
      )}
    </>
  );
}

/** "Only every N weeks / months, counting from a date". `unit` fixes the
 *  unit (a weekly schedule counts weeks); without it the user picks. */
export function EveryControl({
  value,
  onChange,
  unit,
  size = "normal",
  label = "Only every",
}: {
  value: Every;
  onChange: (value: Every) => void;
  unit?: EveryUnit;
  size?: "normal" | "touch";
  label?: string;
}) {
  const touch = size === "touch";
  const field = touch ? "px-3 py-2 text-sm" : "";
  const shown = unit ?? value.unit;
  return (
    <div
      className={`flex flex-wrap items-center gap-2 text-content-muted ${touch ? "text-sm" : "text-xs"}`}
      title="Keeps only every Nth week or month, counted from the date"
    >
      {label}
      <input
        className={`input w-16 ${field}`}
        type="number"
        inputMode="numeric"
        min={1}
        max={52}
        aria-label="Every N"
        value={value.n}
        onChange={(e) => onChange({ ...value, n: clampEvery(e.target.value) })}
      />
      {unit ? (
        <span>{unit === "w" ? "week(s)" : "month(s)"}</span>
      ) : (
        <select
          className={`input w-24 ${field}`}
          aria-label="Every unit"
          value={shown}
          onChange={(e) => onChange({ ...value, unit: e.target.value as EveryUnit })}
        >
          <option value="w">weeks</option>
          <option value="m">months</option>
        </select>
      )}
      {value.n > 1 && (
        <label className="flex items-center gap-1">
          counting from
          <input
            className={`input w-36 ${field}`}
            type="date"
            value={value.from || todayISO()}
            onChange={(e) => onChange({ ...value, from: e.target.value })}
          />
        </label>
      )}
    </div>
  );
}
