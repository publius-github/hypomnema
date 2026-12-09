import { useCallback, useEffect, useState } from "react";
import { errorMessage, invoke } from "../lib/ipc";
import { useAppStore } from "../store";
import { DeleteRowButton, EditFormButtons } from "../components/rowForms";
import { ConfirmModal } from "../components/dialogs";
import type { ConfigError, RecurringRule, RecurringRuleView } from "../types";
import { pressable } from "../lib/a11y";
import { RULE_HISTORY_NOTE, ruleOf } from "../lib/rules";
import { everyText } from "../lib/every";
import {
  ScheduleBuilder,
  buildEvery,
  buildSchedule,
  parseSchedule,
  type BuilderState,
} from "../components/ScheduleBuilder";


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
