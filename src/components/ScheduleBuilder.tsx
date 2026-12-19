import { useEffect, useState } from "react";
import { invoke } from "../lib/ipc";
import { clampEvery, everyFields, parseEvery, type Every, type EveryUnit } from "../lib/every";
import { todayISO } from "../lib/tasks";
import { SelectField, type Choice } from "../mobile/settings/rows";
import { FIELD } from "../mobile/controls";
import { DatePick } from "./dateFields";
import { SegmentedSwitch } from "./PeriodBar";

/** A chip at the phone's one control size: BUTTON's 34px, a 20px line. */
const TOUCH_CHIP = "rounded-lg px-3 py-1.5 text-sm leading-5";
const MONTHLY_KINDS = ["monthly", "nth"] as const;

/**
 * The one way a schedule is entered, wherever one is: recurring rules
 * and day reminders, on desktop and phone (the focus rotation uses its
 * every-N part, `EveryControl`). It reads as one sentence - "Repeat
 * weekly, every 2 weeks, on Mon Wed, counting from 14 Dec" - and ends
 * with what that means in words and the next days it fires on, so a
 * wrong choice shows before it is saved. Weekdays are always seven
 * chips; "Weekdays", "Weekend", "Every day" only set them. A pattern
 * the sentence cannot say opens under Advanced, as cron.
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

const PRESETS: [string, number[]][] = [
  ["Weekdays", [1, 2, 3, 4, 5]],
  ["Weekend", [0, 6]],
  ["Every day", [0, 1, 2, 3, 4, 5, 6]],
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
  // "1,3" and ranges like "1-5" (what a hand-written rule often says)
  const weekly = trimmed.match(/^0 0 \* \* ([0-6](?:-[0-6])?(?:,[0-6](?:-[0-6])?)*)$/);
  if (weekly) {
    const unitFits = base.every.n <= 1 || base.every.unit === "w";
    const days = new Set<number>();
    for (const part of weekly[1].split(",")) {
      const [lo, hi = lo] = part.split("-").map(Number);
      for (let d = lo; d <= hi; d++) days.add(d);
    }
    return unitFits ? simple({ frequency: "weekly", weekdays: days }) : base;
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
export function unitOf(s: BuilderState): EveryUnit {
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

const sameSet = (a: Set<number>, b: number[]) =>
  a.size === b.length && b.every((x) => a.has(x));

/** The chosen weekdays in words, Monday first: "Mon, Wed", "weekdays". */
function dayWords(days: Set<number>): string {
  if (sameSet(days, [0, 1, 2, 3, 4, 5, 6])) return "every day";
  if (sameSet(days, [1, 2, 3, 4, 5])) return "weekdays";
  if (sameSet(days, [0, 6])) return "weekends";
  return WEEKDAYS.filter((d) => days.has(d.cron))
    .map((d) => d.label)
    .join(", ");
}

const ordinalWords = (ords: Set<number>) =>
  ORDINALS.filter((o) => ords.has(o.n))
    .map((o) => o.label)
    .join(" and ");

/** What the state means, in a sentence; null when it is not complete
 *  (no weekday picked, an empty cron). */
export function describeSchedule(s: BuilderState): string | null {
  const unit = unitOf(s);
  const n = s.every.n;
  const counting =
    n > 1 ? `, counting from ${shortDate(s.every.from || todayISO())}` : "";
  if (s.mode === "cron") {
    if (!s.cron.trim()) return null;
    const step = n > 1 ? `, only every ${n} ${unit === "w" ? "weeks" : "months"}` : "";
    return `Cron ${s.cron.trim()}${step}${counting}`;
  }
  switch (s.frequency) {
    case "daily":
      return "Every day";
    case "weekly": {
      if (s.weekdays.size === 0) return null;
      const words = dayWords(s.weekdays);
      if (n <= 1) return words === "every day" ? "Every day" : `Weekly on ${words}`;
      return `Every ${n} weeks on ${words}${counting}`;
    }
    case "monthly": {
      const lead = n > 1 ? `Every ${n} months` : "Monthly";
      const short = s.monthDay > 28 ? " (months without that day are skipped)" : "";
      return `${lead} on day ${s.monthDay}${short}${counting}`;
    }
    case "nth": {
      if (s.weekdays.size === 0 || s.ordinals.size === 0) return null;
      const lead = n > 1 ? `Every ${n} months` : "Monthly";
      return `${lead} on the ${ordinalWords(s.ordinals)} ${dayWords(s.weekdays)}${counting}`;
    }
  }
}

/** "Wed 16 Dec" from "2026-12-16". */
function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/** The next days the state fires on, from the core (the same matching
 *  the engine uses); null while unknown, "invalid" for a cron that does
 *  not parse. */
function usePreview(s: BuilderState): string[] | null | "invalid" {
  const cron = buildSchedule(s);
  const { every, from } = buildEvery(s);
  const [preview, setPreview] = useState<string[] | null | "invalid">(null);
  useEffect(() => {
    if (!cron) {
      setPreview(null);
      return;
    }
    let live = true;
    // typing a cron fires many changes: ask once it settles
    const timer = setTimeout(() => {
      invoke("schedule_preview", {
        schedule: cron,
        every: every ?? null,
        from: from ?? null,
        count: 3,
      })
        .then((days) => live && setPreview(days))
        .catch(() => live && setPreview("invalid"));
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [cron, every, from]);
  return preview;
}

/**
 * A pick among a few words: a select on the desktop, on the phone the
 * phone's SelectField (a sheet from the bottom, never a dropdown).
 */
function ChoiceField<T extends string>({
  touch,
  label,
  width,
  value,
  options,
  onChange,
}: {
  touch: boolean;
  label: string;
  width: string;
  value: T;
  options: Choice<T>[];
  onChange: (value: T) => void;
}) {
  if (touch) {
    return (
      <SelectField
        label={label}
        value={value}
        options={options}
        onChange={onChange}
        className={`bg-surface-alt text-content ${width}`}
      />
    );
  }
  return (
    <select
      className={`input ${width}`}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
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
  const touch = size === "touch";
  // the phone's one control size (controls.tsx): 34px chips and fields
  const chip = touch ? TOUCH_CHIP : "rounded-md px-2 py-1 text-xs";
  const field = touch ? FIELD : "";
  const text = touch ? "text-sm" : "text-xs";
  const toggle = (set: Set<number>, n: number) => {
    const next = new Set(set);
    if (next.has(n)) next.delete(n);
    else next.add(n);
    return next;
  };
  const chipClass = (on: boolean) =>
    `border ${chip} ${
      on
        ? "border-accent bg-accent/15 text-accent"
        : "border-line text-content-muted hover:text-content"
    }`;
  const weekdayChips = (
    <span className="flex flex-wrap gap-1" role="group" aria-label="Weekdays">
      {WEEKDAYS.map((d) => (
        <button
          key={d.cron}
          type="button"
          aria-pressed={state.weekdays.has(d.cron)}
          className={chipClass(state.weekdays.has(d.cron))}
          onClick={() => onChange({ ...state, weekdays: toggle(state.weekdays, d.cron) })}
        >
          {d.label}
        </button>
      ))}
    </span>
  );
  const unit = unitOf(state);
  const setN = (raw: string) =>
    onChange({ ...state, every: { ...state.every, n: clampEvery(raw) } });
  const monthly = state.frequency === "monthly" || state.frequency === "nth";
  const summary = describeSchedule(state);
  const preview = usePreview(state);

  return (
    <div className={`flex flex-col gap-2 ${text}`}>
      {state.mode === "simple" ? (
        <>
          <div className="flex flex-wrap items-center gap-2 text-content-muted">
            Repeat
            <ChoiceField
              touch={touch}
              label="Repeat"
              width="w-32"
              value={monthly ? "monthly" : state.frequency}
              options={[
                { value: "daily", label: "daily" },
                { value: "weekly", label: "weekly" },
                { value: "monthly", label: "monthly" },
              ]}
              onChange={(v) => {
                // Monthly keeps the monthly kind it had (date or weekday)
                const frequency: Frequency =
                  v === "monthly" ? (state.frequency === "nth" ? "nth" : "monthly") : (v as Frequency);
                onChange({ ...state, frequency });
              }}
            />
            {state.frequency !== "daily" && (
              <>
                every
                <input
                  className={`input w-16 ${field}`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={52}
                  aria-label={unit === "w" ? "Every N weeks" : "Every N months"}
                  value={state.every.n}
                  onChange={(e) => setN(e.target.value)}
                />
                {unit === "w"
                  ? state.every.n === 1 ? "week" : "weeks"
                  : state.every.n === 1 ? "month" : "months"}
              </>
            )}
          </div>

          {state.frequency === "weekly" && (
            <div className="flex flex-wrap items-center gap-2">
              {weekdayChips}
              <span className="flex flex-wrap gap-1">
                {PRESETS.map(([label, days]) => (
                  <button
                    key={label}
                    type="button"
                    className={`${chip} ${
                      sameSet(state.weekdays, days)
                        ? "text-accent"
                        : "text-content-muted hover:text-content"
                    }`}
                    onClick={() => onChange({ ...state, weekdays: new Set(days) })}
                  >
                    {label}
                  </button>
                ))}
              </span>
            </div>
          )}

          {monthly && (
            <div className="flex flex-wrap items-center gap-2 text-content-muted">
              {/* one of two, so the switch of one choice, not chips that
                  read as "pick any" */}
              <SegmentedSwitch
                label="Monthly on"
                options={MONTHLY_KINDS}
                value={state.frequency === "nth" ? "nth" : "monthly"}
                optionLabel={(f) => (f === "nth" ? "On the" : "On day")}
                onSelect={(frequency) => onChange({ ...state, frequency })}
                compact={touch}
              />
              {state.frequency === "monthly" ? (
                <input
                  className={`input w-16 ${field}`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={31}
                  aria-label="Day of the month"
                  value={state.monthDay}
                  onChange={(e) =>
                    onChange({
                      ...state,
                      monthDay: Math.min(31, Math.max(1, Number(e.target.value) || 1)),
                    })
                  }
                />
              ) : (
                <>
                  <span className="flex flex-wrap gap-1" role="group" aria-label="Which">
                    {ORDINALS.map((o) => (
                      <button
                        key={o.n}
                        type="button"
                        aria-pressed={state.ordinals.has(o.n)}
                        className={chipClass(state.ordinals.has(o.n))}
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
          )}

          {state.frequency !== "daily" && state.every.n > 1 && (
            <div className="flex flex-wrap items-center gap-2 text-content-muted">
              counting from
              <DatePick
                aria-label="Counting from"
                className={`input w-40 ${field}`}
                value={state.every.from || todayISO()}
                onChange={(from) =>
                  from && onChange({ ...state, every: { ...state.every, from } })
                }
              />
            </div>
          )}
        </>
      ) : (
        <>
          <input
            className={`input w-56 font-mono ${field}`}
            placeholder="0 0 * * 1-5"
            aria-label="Cron expression"
            title="minute hour day-of-month month day-of-week; only the day counts"
            value={state.cron}
            onChange={(e) => onChange({ ...state, cron: e.target.value })}
          />
          <EveryControl
            value={state.every}
            onChange={(every) => onChange({ ...state, every })}
            size={size}
          />
        </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-content-muted" aria-live="polite">
          {summary === null ? (
            <span className="text-warn">
              {state.mode === "cron" ? "Type a cron expression" : "Pick at least one day"}
            </span>
          ) : preview === "invalid" ? (
            <span className="text-warn">Not a schedule the app can read</span>
          ) : (
            <>
              <span className="text-content">{summary}</span>
              {preview !== null &&
                (preview.length > 0
                  ? ` · Next: ${preview.map(shortDate).join(", ")}`
                  : " · Does not fire in the next two years")}
            </>
          )}
        </p>
        <button
          type="button"
          className="text-content-muted underline-offset-2 hover:text-content hover:underline"
          onClick={() => {
            if (state.mode === "simple") {
              // Advanced starts from what Simple says, so nothing changes meaning
              onChange({
                ...state,
                mode: "cron",
                cron: buildSchedule(state) ?? state.cron,
                every: { ...state.every, unit: unitOf(state) },
              });
            } else {
              // back to Simple only when the sentence can say the cron
              const parsed = parseSchedule(
                state.cron,
                buildEvery(state).every,
                buildEvery(state).from,
              );
              onChange(parsed.mode === "simple" ? parsed : { ...parseSchedule(""), every: state.every });
            }
          }}
        >
          {state.mode === "simple" ? "Advanced (cron)" : "Simple"}
        </button>
      </div>
    </div>
  );
}

/** "Only every N weeks / months, counting from a date". `unit` fixes the
 *  unit; without it the user picks. */
export function EveryControl({
  value,
  onChange,
  unit,
  size = "normal",
  label = "Only every",
  from,
}: {
  value: Every;
  onChange: (value: Every) => void;
  unit?: EveryUnit;
  size?: "normal" | "touch";
  label?: string;
  /** the start day shown at every count, under this label (the focus
   *  rotation's "starting"); left out, it shows past 1 only, as a rule's
   *  thinning needs it */
  from?: string;
}) {
  const touch = size === "touch";
  const field = touch ? FIELD : "";
  return (
    <div
      className={`flex flex-wrap items-center gap-2 text-content-muted ${touch ? "text-sm" : "text-xs"}`}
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
        <ChoiceField
          touch={touch}
          label="Every unit"
          width="w-28"
          value={value.unit}
          options={[
            { value: "w", label: value.n === 1 ? "week" : "weeks" },
            { value: "m", label: value.n === 1 ? "month" : "months" },
          ]}
          onChange={(unit) => onChange({ ...value, unit })}
        />
      )}
      {(from !== undefined || value.n > 1) && (
        <span className="flex items-center gap-1">
          {from ?? "counting from"}
          <DatePick
            aria-label={from ?? "Counting from"}
            className={`input w-40 ${field}`}
            value={value.from || todayISO()}
            onChange={(next) => next && onChange({ ...value, from: next })}
          />
        </span>
      )}
    </div>
  );
}
