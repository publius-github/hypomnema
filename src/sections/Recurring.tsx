import { useCallback, useEffect, useState } from "react";
import { errorMessage, invoke } from "../lib/ipc";
import { useAppStore } from "../store";
import { DeleteRowButton, EditFormButtons } from "../components/rowForms";
import { ConfirmModal } from "../components/dialogs";
import type { ConfigError, RecurringRule, RecurringRuleView } from "../types";
import { pressable } from "../lib/a11y";
import { RULE_HISTORY_NOTE, ruleOf } from "../lib/rules";
import {
  clampEvery,
  everyText,
  everyFields,
  parseEvery,
  type Every,
  type EveryUnit,
} from "../lib/every";
import { todayISO } from "../lib/tasks";

const WEEKDAYS = [
  { cron: 1, label: "Mon" },
  { cron: 2, label: "Tue" },
  { cron: 3, label: "Wed" },
  { cron: 4, label: "Thu" },
  { cron: 5, label: "Fri" },
  { cron: 6, label: "Sat" },
  { cron: 0, label: "Sun" },
];

export default function Recurring() {
  const runEngine = useAppStore((s) => s.runEngine);
  const refresh = useAppStore((s) => s.refresh);
  const vaultVersion = useAppStore((s) => s.vaultVersion);
  const setError = useCallback(
    (e: unknown) => useAppStore.getState().setError(errorMessage(e)),
    [],
  );
  const [rules, setRules] = useState<RecurringRuleView[]>([]);
  const [fileErrors, setFileErrors] = useState<ConfigError[]>([]);
  // the row being edited or deleted, with the rule as it was when the
  // editor opened: a reload under an open editor (sync, an edit in
  // Notes) must not turn the index into another rule's
  const [editing, setEditing] = useState<RowRef | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<RowRef | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await invoke("recurring_list");
      setRules(result.rules);
      setFileErrors(result.errors);
    } catch (e) {
      setError(e);
    }
  }, [setError]);

  // reload whenever the engine ran (sync button, watcher, YAML edit in
  // Notes), so the list never shows a stale file state
  useEffect(() => {
    void load();
  }, [load, vaultVersion]);

  const afterWrite = async () => {
    await runEngine();
    await refresh();
    await load();
  };

  const remove = async ({ index, original }: RowRef) => {
    setConfirmDelete(null);
    try {
      await invoke("recurring_edit", { index, original, replacement: null });
      await afterWrite();
    } catch (e) {
      setError(e);
    }
  };

  const save = async (
    { index, original }: RowRef,
    replacement: RecurringRule,
  ) => {
    try {
      await invoke("recurring_edit", { index, original, replacement });
      setEditing(null);
      await afterWrite();
    } catch (e) {
      setError(e);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <p className="text-sm text-content-muted">
        Rules from recurring.yml plus any YAML packs in config subfolders
        (files with a tasks: section merge in read-only). Each firing of
        the schedule creates the listed items as tasks; a
        &#123;List&#125; prefix places an item into that list.
      </p>

      {fileErrors.length > 0 && (
        <div className="rounded-md border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
          {fileErrors.map((err, i) => (
            <div key={i}>
              {err.line !== null ? `line ${err.line}: ` : ""}
              {err.message}
            </div>
          ))}
        </div>
      )}

      <AddRuleForm onWrite={afterWrite} />

      <div className="min-h-0 flex-1 overflow-y-auto">
        {rules.length === 0 && (
          <p className="pt-6 text-center text-sm text-content-muted">
            No recurring rules yet. Add one above or edit recurring.yml
            directly (Notes &gt; Config).
          </p>
        )}
        {rules.map((rule, i) => {
          // root rules come first, so i is also the index inside
          // recurring.yml; pack rules are edited in their own file
          const editable = rule.source === "recurring.yml";
          const open = () => setEditing({ index: i, original: ruleOf(rule) });
          return editing?.index === i ? (
            <RuleEditForm
              key={`edit-${i}`}
              rule={editing.original}
              onCancel={() => setEditing(null)}
              onSave={(replacement) => void save(editing, replacement)}
            />
          ) : (
            <div
              key={i}
              className={`group flex items-center gap-2 border-b border-line py-3 ${
                editable ? "cursor-pointer hover:bg-line/20" : ""
              }`}
              title={
                editable ? "Click to edit" : `Read-only: from ${rule.source}`
              }
              role="presentation"
              onClick={() => editable && open()}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-3 text-sm">
                  <span className="shrink-0 rounded-sm bg-line/40 px-2 py-0.5 font-mono text-xs">
                    {rule.schedule}
                  </span>
                  {everyText(rule.every, rule.from) !== "" && (
                    <span className="shrink-0 rounded-sm bg-accent/15 px-2 py-0.5 text-xs text-accent">
                      {everyText(rule.every, rule.from)}
                    </span>
                  )}
                  <span
                    className="min-w-0 flex-1 truncate font-medium"
                    {...(editable
                      ? pressable(open, { click: false })
                      : {})}
                  >
                    {rule.description || "(no description)"}
                  </span>
                  {rule.threshold != null && (
                    <span
                      className="shrink-0 text-xs text-content-muted"
                      title="Rate chip alerts below this completion rate"
                    >
                      alert &lt; {rule.threshold}%
                    </span>
                  )}
                  {rule.id != null && (
                    <span
                      className="shrink-0 font-mono text-xs text-content-muted"
                      title="History id: the Tracker keeps this rule's record together through edits"
                    >
                      id {rule.id}
                    </span>
                  )}
                  {rule.metrics.length > 0 && (
                    <span
                      className="shrink-0 text-xs text-content-muted"
                      title="Checking a task off asks for these Tracker values"
                    >
                      asks: {rule.metrics.join(", ")}
                    </span>
                  )}
                </div>
                <ul className="mt-1 pl-1 text-sm text-content-muted">
                  {rule.items.map((item, j) => (
                    <li key={j}>- {item}</li>
                  ))}
                </ul>
              </div>
              {!editable && (
                <span className="max-w-[140px] shrink-0 truncate rounded-sm bg-line/40 px-1.5 py-0.5 text-[0.6875rem] text-content-muted">
                  {rule.source}
                </span>
              )}
              {editable && (
                <DeleteRowButton
                  onDelete={(e) => {
                    e.stopPropagation();
                    setConfirmDelete({ index: i, original: ruleOf(rule) });
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
      {confirmDelete !== null && (
        <ConfirmModal
          title={`Delete rule "${
            confirmDelete.original.description ||
            confirmDelete.original.schedule
          }"?`}
          message={RULE_HISTORY_NOTE}
          onConfirm={() => void remove(confirmDelete)}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}

interface RowRef {
  index: number;
  original: RecurringRule;
}

type Frequency = "daily" | "weekly" | "monthly" | "nth";

interface BuilderState {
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
function parseSchedule(cron: string, every?: string | null, from?: string | null): BuilderState {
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

function buildSchedule(s: BuilderState): string | null {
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
function buildEvery(s: BuilderState): { every?: string; from?: string } {
  if (s.mode === "simple" && s.frequency === "daily") return {};
  return everyFields({ ...s.every, unit: unitOf(s) });
}

function ScheduleBuilder({
  state,
  onChange,
}: {
  state: BuilderState;
  onChange: (state: BuilderState) => void;
}) {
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
          className={`rounded-md border px-2 py-1 text-xs ${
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
                    className={`rounded-md border px-2 py-1 text-xs ${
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
        <div
          className="flex flex-wrap items-center gap-2 text-xs text-content-muted"
          title="Keeps only every Nth week or month of the schedule above, counted from the date"
        >
          Only every
          <input
            className="input w-16"
            type="number"
            min={1}
            max={52}
            aria-label="Every N"
            value={state.every.n}
            onChange={(e) =>
              onChange({
                ...state,
                every: { ...state.every, n: clampEvery(e.target.value) },
              })
            }
          />
          {state.mode === "cron" ? (
            <select
              className="input w-24"
              aria-label="Every unit"
              value={state.every.unit}
              onChange={(e) =>
                onChange({
                  ...state,
                  every: { ...state.every, unit: e.target.value as EveryUnit },
                })
              }
            >
              <option value="w">weeks</option>
              <option value="m">months</option>
            </select>
          ) : (
            <span>{unit === "w" ? "week(s)" : "month(s)"}</span>
          )}
          {state.every.n > 1 && (
            <label className="flex items-center gap-1">
              counting from
              <input
                className="input w-36"
                type="date"
                value={state.every.from || todayISO()}
                onChange={(e) =>
                  onChange({
                    ...state,
                    every: { ...state.every, from: e.target.value },
                  })
                }
              />
            </label>
          )}
        </div>
      )}
    </>
  );
}

/** Empty = the Settings default; otherwise a whole percent 0-100. */
function parseThreshold(draft: string): number | undefined {
  const trimmed = draft.trim();
  if (trimmed === "") return undefined;
  const n = Math.round(Number(trimmed));
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : undefined;
}

function ThresholdInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const fallback = useAppStore((s) => s.config?.habit_rate_threshold ?? 80);
  return (
    <label
      className="flex items-center gap-2 text-xs text-content-muted"
      title="The task cards' Rate chip turns loud below this completion rate; empty = the default from Settings"
    >
      Rate alert below, %
      <input
        className="input w-20"
        type="number"
        min={0}
        max={100}
        placeholder={String(fallback)}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/** Which Tracker metrics the rule's tasks ask a value for when checked
 *  off. Ids metrics.yml no longer defines stay selected (and say so)
 *  rather than vanishing from the rule on save. */
function MetricsPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const defs = useAppStore((s) => s.metricDefs);
  const ids = [...Object.keys(defs), ...value.filter((id) => !(id in defs))];
  if (ids.length === 0) return null;
  return (
    <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-content-muted">
      <legend className="sr-only">Ask for metrics</legend>
      <span title="Checking a task of this rule off asks for these values (Tracker)">
        Ask for values:
      </span>
      {ids.map((id) => (
        <label key={id} className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={value.includes(id)}
            onChange={(e) =>
              onChange(e.target.checked ? [...value, id] : value.filter((v) => v !== id))
            }
          />
          {defs[id] ? (defs[id].name ?? id) : `${id} (not in metrics.yml)`}
        </label>
      ))}
    </fieldset>
  );
}

/** The rule's series id: what keeps its Tracker history together when
 *  the schedule or an item's text changes (both re-key the rule). */
function SeriesIdInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label
      className="flex items-center gap-2 text-xs text-content-muted"
      title="Keeps this rule's Tracker history on one row when you later change its schedule or an item's text. Lowercase letters, digits, - and _. Add it before such a change, not with it."
    >
      History id
      <input
        className="input w-32"
        placeholder="optional"
        value={value}
        aria-invalid={value !== "" && !SERIES_ID.test(value)}
        onChange={(e) => onChange(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
      />
    </label>
  );
}

const SERIES_ID = /^[a-z0-9_-]{1,64}$/;

function AddRuleForm({ onWrite }: { onWrite: () => Promise<void> }) {
  const setError = (e: unknown) => useAppStore.getState().setError(errorMessage(e));
  const [schedule, setSchedule] = useState<BuilderState>(() =>
    parseSchedule(""),
  );
  const [description, setDescription] = useState("");
  const [items, setItems] = useState("");
  const [threshold, setThreshold] = useState("");
  const [metrics, setMetrics] = useState<string[]>([]);
  const [seriesId, setSeriesId] = useState("");

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const cron = buildSchedule(schedule);
    const parsedItems = items
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (!cron || parsedItems.length === 0) return;
    if (seriesId !== "" && !SERIES_ID.test(seriesId)) return;
    try {
      await invoke("recurring_add", {
        rule: {
          schedule: cron,
          description: description.trim(),
          items: parsedItems,
          threshold: parseThreshold(threshold),
          ...(metrics.length > 0 ? { metrics } : {}),
          ...(seriesId !== "" ? { id: seriesId } : {}),
          ...buildEvery(schedule),
        },
      });
      setSchedule(parseSchedule(""));
      setDescription("");
      setItems("");
      setThreshold("");
      setMetrics([]);
      setSeriesId("");
      await onWrite();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <form
      className="flex flex-col gap-2 rounded-lg border border-line p-3"
      onSubmit={add}
    >
      <ScheduleBuilder state={schedule} onChange={setSchedule} />
      <input
        className="input"
        placeholder="Description (optional)"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <textarea
        className="input min-h-[64px] resize-y"
        placeholder={"One task per line, e.g.\n{Home} water plants"}
        value={items}
        onChange={(e) => setItems(e.target.value)}
      />
      <p className="text-xs text-content-muted">
        Changing the schedule, the description or an item text starts that
        item over: its completed tasks from past days are removed. The alert
        threshold can change freely. With a history id the Tracker keeps the
        item's record on one row through such changes.
      </p>
      <MetricsPicker value={metrics} onChange={setMetrics} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ThresholdInput value={threshold} onChange={setThreshold} />
        <SeriesIdInput value={seriesId} onChange={setSeriesId} />
        <button className="btn-primary">Add rule</button>
      </div>
    </form>
  );
}

function RuleEditForm({
  rule,
  onSave,
  onCancel,
}: {
  rule: RecurringRule;
  onSave: (replacement: RecurringRule) => void;
  onCancel: () => void;
}) {
  const [schedule, setSchedule] = useState<BuilderState>(() =>
    parseSchedule(rule.schedule, rule.every, rule.from),
  );
  const [description, setDescription] = useState(rule.description);
  const [items, setItems] = useState(rule.items.join("\n"));
  const [threshold, setThreshold] = useState(
    rule.threshold == null ? "" : String(rule.threshold),
  );
  const [metrics, setMetrics] = useState<string[]>(rule.metrics ?? []);
  const [seriesId, setSeriesId] = useState(rule.id ?? "");

  return (
    <form
      className="flex flex-col gap-2 border-b border-line py-3"
      onSubmit={(e) => {
        e.preventDefault();
        const cron = buildSchedule(schedule);
        const parsedItems = items
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean);
        if (!cron || parsedItems.length === 0) return;
        if (seriesId !== "" && !SERIES_ID.test(seriesId)) return;
        onSave({
          ...(seriesId !== "" ? { id: seriesId } : {}),
          schedule: cron,
          description: description.trim(),
          items: parsedItems,
          threshold: parseThreshold(threshold),
          ...(metrics.length > 0 ? { metrics } : {}),
          ...buildEvery(schedule),
        });
      }}
    >
      <ScheduleBuilder state={schedule} onChange={setSchedule} />
      <input
        className="input"
        placeholder="Description (optional)"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <textarea
        className="input min-h-[64px] resize-y"
        value={items}
        onChange={(e) => setItems(e.target.value)}
      />
      <MetricsPicker value={metrics} onChange={setMetrics} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ThresholdInput value={threshold} onChange={setThreshold} />
        <SeriesIdInput value={seriesId} onChange={setSeriesId} />
        <EditFormButtons onCancel={onCancel} />
      </div>
    </form>
  );
}
