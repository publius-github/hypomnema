import { useCallback, useEffect, useMemo, useState } from "react";
import { errorMessage, invoke } from "../lib/ipc";
import { useAppStore } from "../store";
import type {
  BirthdayEntry,
  BirthdaysResult,
  RecurringResult,
  RecurringRule,
  RecurringRuleView,
  ScheduledEvent,
  UpcomingResult,
} from "../types";
import { ruleOf } from "../lib/rules";
import {
  NO_EVERY,
  clampEvery,
  everyFields,
  everyText,
  parseEvery,
  type Every,
  type EveryUnit,
} from "../lib/every";
import { todayISO } from "../lib/tasks";
import { ROW } from "./controls";

type Sub = "scheduled" | "birthdays" | "recurring";

const SUBS: { id: Sub; label: string }[] = [
  { id: "scheduled", label: "Scheduled" },
  { id: "birthdays", label: "Birthdays" },
  { id: "recurring", label: "Recurring" },
];

/**
 * The three rule files, editable from the phone.
 *
 * Every write goes through the same commands the desktop uses, which
 * splice the YAML in place rather than re-serializing it - so a rule
 * added from a phone leaves the hand-written comments around it intact.
 * That was listed as a P1 "nice to have" for mobile; it comes for free
 * by not building a second writer.
 */
export default function MobileUpcoming() {
  const [sub, setSub] = useState<Sub>("scheduled");
  const [scheduled, setScheduled] = useState<UpcomingResult | null>(null);
  const [birthdays, setBirthdays] = useState<BirthdaysResult | null>(null);
  const [recurring, setRecurring] = useState<RecurringResult | null>(null);
  const setError = useAppStore((s) => s.setError);
  const vaultVersion = useAppStore((s) => s.vaultVersion);

  const load = useCallback(() => {
    void invoke("upcoming_events")
      .then(setScheduled)
      .catch((e) => setError(errorMessage(e)));
    void invoke("birthdays_list")
      .then(setBirthdays)
      .catch((e) => setError(errorMessage(e)));
    void invoke("recurring_list")
      .then(setRecurring)
      .catch((e) => setError(errorMessage(e)));
  }, [setError]);

  useEffect(load, [load, vaultVersion]);

  const act = async (run: () => Promise<unknown>) => {
    try {
      await run();
      await useAppStore.getState().runEngine();
      await useAppStore.getState().refresh();
      load();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const errors = [
    ...(scheduled?.errors ?? []),
    ...(birthdays?.errors ?? []),
    ...(recurring?.errors ?? []),
  ];

  return (
    <div className="flex h-full flex-col">
      <nav className="flex shrink-0 border-b border-line">
        {SUBS.map((entry) => (
          <button
            key={entry.id}
            onClick={() => setSub(entry.id)}
            className={`flex-1 px-2 py-3 text-sm ${
              sub === entry.id
                ? "border-b-2 border-accent text-accent"
                : "text-content-muted"
            }`}
          >
            {entry.label}
          </button>
        ))}
      </nav>

      {errors.length > 0 && (
        <p className="border-b border-danger/40 bg-danger/10 px-4 py-2 text-sm text-danger">
          {errors.map((e) => `${e.file}: ${e.message}`).join("; ")}
        </p>
      )}

      <div className="min-h-0 flex-1 overflow-auto">
        {sub === "scheduled" && <Scheduled result={scheduled} act={act} />}
        {sub === "birthdays" && <Birthdays result={birthdays} act={act} />}
        {sub === "recurring" && <Recurring result={recurring} act={act} />}
      </div>
    </div>
  );
}

type Act = (run: () => Promise<unknown>) => Promise<void>;

function Scheduled({
  result,
  act,
}: {
  result: UpcomingResult | null;
  act: Act;
}) {
  const [date, setDate] = useState("");
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<ScheduledEvent>({
    date: "",
    title: "",
    time: null,
  });

  const open = (event: ScheduledEvent & { source: string }, key: string) => {
    setEditing(editing === key ? null : key);
    setDraft({ date: event.date, title: event.title, time: event.time });
  };

  return (
    <div className="flex flex-col">
      <AddBox
        onAdd={() => {
          if (!date || !title.trim()) return;
          const event: ScheduledEvent = {
            date,
            title: title.trim(),
            time: time || null,
          };
          void act(() => invoke("scheduled_add", { event })).then(() => {
            setTitle("");
            setTime("");
          });
        }}
      >
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-lg border border-line bg-surface-alt px-3 py-2"
        />
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What happens"
          className="rounded-lg border border-line bg-surface-alt px-3 py-2"
        />
        <input
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          className="rounded-lg border border-line bg-surface-alt px-3 py-2"
        />
      </AddBox>
      <ul>
        {result?.events.length === 0 && <Empty>Nothing scheduled.</Empty>}
        {result?.events.map((event) => {
          const key = `${event.date}-${event.title}-${event.source}`;
          const opened = editing === key;
          return (
          <li key={key} className={`border-b border-line/60 ${ROW}`}>
            <div className="flex items-start justify-between gap-3">
              {/* the row opens on a tap; closed, a long title stops at
                  two lines so one event never fills the screen */}
              <button
                onClick={() => open(event, key)}
                aria-expanded={opened}
                className="min-w-0 flex-1 text-left"
              >
                <span
                  className={`block wrap-break-word ${
                    opened ? "" : "line-clamp-2"
                  }`}
                >
                  {event.title}
                </span>
                <span className="text-xs text-content-muted">
                  {event.date}
                  {event.time && ` · ${event.time}`}
                  {event.source !== "scheduled.yml" && ` · ${event.source}`}
                </span>
              </button>
              {/* Only rows that live in the root scheduled.yml can be
                  spliced back by index; a pack's row is shown but not
                  edited, exactly as on the desktop. */}
              {event.source === "scheduled.yml" && (
                <span className="flex shrink-0 gap-3">
                  <button
                    onClick={() =>
                      void act(() =>
                        invoke("scheduled_edit", {
                          original: {
                            date: event.date,
                            title: event.title,
                            time: event.time,
                          },
                          replacement: null,
                        }),
                      )
                    }
                    className="text-sm text-danger"
                  >
                    Delete
                  </button>
                </span>
              )}
            </div>
            {opened && event.source === "scheduled.yml" && (
              <div className="mt-2 flex flex-col gap-2">
                <input
                  type="date"
                  value={draft.date}
                  onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                  className="rounded-lg border border-line bg-surface-alt px-3 py-2"
                />
                <input
                  value={draft.title}
                  onChange={(e) =>
                    setDraft({ ...draft, title: e.target.value })
                  }
                  className="rounded-lg border border-line bg-surface-alt px-3 py-2"
                />
                <input
                  type="time"
                  value={draft.time ?? ""}
                  onChange={(e) =>
                    setDraft({ ...draft, time: e.target.value || null })
                  }
                  className="rounded-lg border border-line bg-surface-alt px-3 py-2"
                />
                <button
                  onClick={() => {
                    if (!draft.date || !draft.title.trim()) return;
                    void act(() =>
                      invoke("scheduled_edit", {
                        original: {
                          date: event.date,
                          title: event.title,
                          time: event.time,
                        },
                        replacement: {
                          ...draft,
                          title: draft.title.trim(),
                        },
                      }),
                    ).then(() => setEditing(null));
                  }}
                  className="rounded-lg bg-accent-fill px-4 py-2 font-medium text-white"
                >
                  Save
                </button>
              </div>
            )}
          </li>
          );
        })}
      </ul>
    </div>
  );
}

function Birthdays({
  result,
  act,
}: {
  result: BirthdaysResult | null;
  act: Act;
}) {
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [year, setYear] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<BirthdayEntry>({
    name: "",
    date: "",
    year: null,
  });

  const open = (entry: BirthdayEntry, key: string) => {
    setEditing(editing === key ? null : key);
    setDraft({ name: entry.name, date: entry.date, year: entry.year });
  };

  return (
    <div className="flex flex-col">
      <AddBox
        onAdd={() => {
          if (!name.trim() || !/^\d{2}-\d{2}$/.test(date)) return;
          const entry: BirthdayEntry = {
            name: name.trim(),
            date,
            year: year ? Number(year) : null,
          };
          void act(() => invoke("birthday_add", { entry })).then(() => {
            setName("");
            setDate("");
            setYear("");
          });
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Whose birthday"
          className="rounded-lg border border-line bg-surface-alt px-3 py-2"
        />
        <input
          value={date}
          onChange={(e) => setDate(e.target.value)}
          placeholder="MM-DD"
          inputMode="numeric"
          className="rounded-lg border border-line bg-surface-alt px-3 py-2"
        />
        <input
          value={year}
          onChange={(e) => setYear(e.target.value)}
          placeholder="Year born (optional)"
          inputMode="numeric"
          className="rounded-lg border border-line bg-surface-alt px-3 py-2"
        />
      </AddBox>
      <ul>
        {result?.birthdays.length === 0 && <Empty>No birthdays yet.</Empty>}
        {result?.birthdays.map((entry) => {
          const key = `${entry.name}-${entry.date}`;
          const opened = editing === key;
          return (
          <li key={key} className={`border-b border-line/60 ${ROW}`}>
            <div className="flex items-start justify-between gap-3">
              <button
                onClick={() => open(entry, key)}
                aria-expanded={opened}
                className="min-w-0 flex-1 text-left"
              >
                <span
                  className={`block wrap-break-word ${
                    opened ? "" : "line-clamp-2"
                  }`}
                >
                  {entry.name}
                </span>
                <span className="text-xs text-content-muted">
                  {entry.next_occurrence} · in {entry.days_until} d
                  {entry.turns !== null && ` · turns ${entry.turns}`}
                </span>
              </button>
              {entry.source === "birthdays.yml" && (
                <span className="flex shrink-0 gap-3">
                  <button
                    onClick={() =>
                      void act(() =>
                        invoke("birthday_edit", {
                          original: {
                            name: entry.name,
                            date: entry.date,
                            year: entry.year,
                          },
                          replacement: null,
                        }),
                      )
                    }
                    className="text-sm text-danger"
                  >
                    Delete
                  </button>
                </span>
              )}
            </div>
            {opened && entry.source === "birthdays.yml" && (
              <div className="mt-2 flex flex-col gap-2">
                <input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="Whose birthday"
                  className="rounded-lg border border-line bg-surface-alt px-3 py-2"
                />
                <input
                  value={draft.date}
                  onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                  placeholder="MM-DD"
                  inputMode="numeric"
                  className="rounded-lg border border-line bg-surface-alt px-3 py-2"
                />
                <input
                  value={draft.year === null ? "" : String(draft.year)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      year: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  placeholder="Year born (optional)"
                  inputMode="numeric"
                  className="rounded-lg border border-line bg-surface-alt px-3 py-2"
                />
                <button
                  onClick={() => {
                    if (
                      !draft.name.trim() ||
                      !/^\d{2}-\d{2}$/.test(draft.date)
                    )
                      return;
                    void act(() =>
                      invoke("birthday_edit", {
                        original: {
                          name: entry.name,
                          date: entry.date,
                          year: entry.year,
                        },
                        replacement: { ...draft, name: draft.name.trim() },
                      }),
                    ).then(() => setEditing(null));
                  }}
                  className="rounded-lg bg-accent-fill px-4 py-2 font-medium text-white"
                >
                  Save
                </button>
              </div>
            )}
          </li>
          );
        })}
      </ul>
    </div>
  );
}

function Recurring({
  result,
  act,
}: {
  result: RecurringResult | null;
  act: Act;
}) {
  const [schedule, setSchedule] = useState("");
  const [every, setEvery] = useState<Every>(NO_EVERY);
  const [items, setItems] = useState("");
  // the open row and the rule as it was when Edit was tapped: a reload
  // under the open editor must not turn the index into another rule's
  const [editing, setEditing] = useState<{
    index: number;
    original: RecurringRule;
  } | null>(null);
  const [draft, setDraft] = useState<{
    schedule: string;
    every: Every;
    description: string;
    items: string;
    // carried through untouched: the phone has no threshold control, and
    // editing a rule here must not drop its own rate-alert threshold
    threshold?: number;
  }>({ schedule: "", every: NO_EVERY, description: "", items: "" });

  const open = (rule: RecurringRuleView, index: number) => {
    setEditing(
      editing?.index === index ? null : { index, original: ruleOf(rule) },
    );
    setDraft({
      schedule: rule.schedule,
      every: parseEvery(rule.every, rule.from),
      description: rule.description,
      items: rule.items.join("\n"),
      // the view type spells "no threshold" as null, the rule payload
      // as an absent key
      threshold: rule.threshold ?? undefined,
    });
  };

  // Calendar order from January, not from today: a rule that fires in
  // March sits before one that fires in November even in October, so
  // the year reads the same way up whenever the list is opened. The
  // index stays the rule's place in its file, which is what an edit
  // sends back.
  const rows = useMemo(() => orderByCalendar(result?.rules ?? []), [result]);

  return (
    <div className="flex flex-col">
      <AddBox
        onAdd={() => {
          const lines = items
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean);
          if (!schedule.trim() || lines.length === 0) return;
          const rule: RecurringRule = {
            schedule: schedule.trim(),
            description: "",
            items: lines,
            ...everyFields(every),
          };
          void act(() => invoke("recurring_add", { rule })).then(() => {
            setSchedule("");
            setEvery(NO_EVERY);
            setItems("");
          });
        }}
      >
        <input
          value={schedule}
          onChange={(e) => setSchedule(e.target.value)}
          placeholder="Cron, e.g. 0 9 * * 1-5"
          className="rounded-lg border border-line bg-surface-alt px-3 py-2 font-mono text-sm"
        />
        <EveryRow value={every} onChange={setEvery} />
        <textarea
          // no Android suggestion popup over the keyboard (see MobileJournal)
          spellCheck={false}
          value={items}
          onChange={(e) => setItems(e.target.value)}
          rows={2}
          placeholder="One task per line; {List} prefix picks a list"
          className="resize-none rounded-lg border border-line bg-surface-alt px-3 py-2"
        />
      </AddBox>
      <ul>
        {result?.rules.length === 0 && <Empty>No recurring rules yet.</Empty>}
        {rows.map(({ rule, index }) => {
          const opened = editing?.index === index;
          return (
          <li
            key={`${rule.source}-${index}`}
            className={`border-b border-line/60 ${ROW}`}
          >
            <div className="flex items-start justify-between gap-3">
              <button
                onClick={() => open(rule, index)}
                aria-expanded={opened}
                className="min-w-0 flex-1 text-left"
              >
                <span
                  className={`block wrap-break-word ${
                    opened ? "" : "line-clamp-2"
                  }`}
                >
                  {rule.description || rule.items.join(", ")}
                </span>
                <span className="block wrap-break-word text-xs text-content-muted">
                  {rule.next_occurrence && `${rule.next_occurrence} · `}
                  {rule.schedule}
                  {everyText(rule.every, rule.from) &&
                    ` · ${everyText(rule.every, rule.from)}`}
                  {rule.source !== "recurring.yml" && ` · ${rule.source}`}
                </span>
                {rule.description && (
                  <span
                    className={`block wrap-break-word text-xs text-content-muted ${
                      opened ? "" : "line-clamp-2"
                    }`}
                  >
                    {rule.items.join(", ")}
                  </span>
                )}
              </button>
              {rule.source === "recurring.yml" && (
                <span className="flex shrink-0 gap-3">
                  <button
                    onClick={() =>
                      void act(() =>
                        invoke("recurring_edit", {
                          index,
                          original: ruleOf(rule),
                          replacement: null,
                        }),
                      )
                    }
                    className="text-sm text-danger"
                  >
                    Delete
                  </button>
                </span>
              )}
            </div>
            {opened && editing && rule.source === "recurring.yml" && (
              <div className="mt-2 flex flex-col gap-2">
                <input
                  value={draft.schedule}
                  onChange={(e) =>
                    setDraft({ ...draft, schedule: e.target.value })
                  }
                  placeholder="Cron, e.g. 0 9 * * 1-5"
                  className="rounded-lg border border-line bg-surface-alt px-3 py-2 font-mono text-sm"
                />
                <EveryRow
                  value={draft.every}
                  onChange={(next) => setDraft({ ...draft, every: next })}
                />
                <input
                  value={draft.description}
                  onChange={(e) =>
                    setDraft({ ...draft, description: e.target.value })
                  }
                  placeholder="Description (optional)"
                  className="rounded-lg border border-line bg-surface-alt px-3 py-2"
                />
                <textarea
                  // no Android suggestion popup over the keyboard (see MobileJournal)
                  spellCheck={false}
                  value={draft.items}
                  onChange={(e) =>
                    setDraft({ ...draft, items: e.target.value })
                  }
                  rows={3}
                  placeholder="One task per line; {List} prefix picks a list"
                  className="resize-none rounded-lg border border-line bg-surface-alt px-3 py-2"
                />
                <button
                  onClick={() => {
                    const lines = draft.items
                      .split("\n")
                      .map((line) => line.trim())
                      .filter(Boolean);
                    if (!draft.schedule.trim() || lines.length === 0) return;
                    // what the phone has no control for (threshold,
                    // series id, metrics) rides along from the original
                    const replacement: RecurringRule = {
                      ...editing.original,
                      every: undefined,
                      from: undefined,
                      ...everyFields(draft.every),
                      schedule: draft.schedule.trim(),
                      description: draft.description.trim(),
                      items: lines,
                    };
                    void act(() =>
                      invoke("recurring_edit", {
                        index,
                        original: editing.original,
                        replacement,
                      }),
                    ).then(() => setEditing(null));
                  }}
                  className="rounded-lg bg-accent-fill px-4 py-2 font-medium text-white"
                >
                  Save
                </button>
              </div>
            )}
          </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Rules in the order their next firing falls within a calendar year
 * (month, day, time), ties by file order; rules with no next firing
 * (a cron that does not parse) go last, in file order.
 */
export function orderByCalendar(
  rules: RecurringRuleView[],
): { rule: RecurringRuleView; index: number }[] {
  return rules
    .map((rule, index) => ({ rule, index }))
    .sort((a, b) => {
      const at = a.rule.next_occurrence?.slice(5) ?? "";
      const bt = b.rule.next_occurrence?.slice(5) ?? "";
      if (!at && bt) return 1;
      if (at && !bt) return -1;
      return at.localeCompare(bt) || a.index - b.index;
    });
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <li className="px-4 py-8 text-center text-sm text-content-muted">
      {children}
    </li>
  );
}

/**
 * The add form, folded away until asked for, at the top of its list:
 * open, it would push the list down; at the bottom it would sit under
 * a long list's worth of scrolling.
 */
/** "Only every N weeks / months, counting from a date" for a rule. */
function EveryRow({
  value,
  onChange,
}: {
  value: Every;
  onChange: (value: Every) => void;
}) {
  const field =
    "rounded-lg border border-line bg-surface-alt px-3 py-2 text-sm";
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-content-muted">
      Only every
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={52}
        aria-label="Every N"
        value={value.n}
        onChange={(e) => onChange({ ...value, n: clampEvery(e.target.value) })}
        className={`w-16 ${field}`}
      />
      <select
        aria-label="Every unit"
        value={value.unit}
        onChange={(e) =>
          onChange({ ...value, unit: e.target.value as EveryUnit })
        }
        className={field}
      >
        <option value="w">weeks</option>
        <option value="m">months</option>
      </select>
      {value.n > 1 && (
        <label className="flex items-center gap-2">
          from
          <input
            type="date"
            value={value.from || todayISO()}
            onChange={(e) => onChange({ ...value, from: e.target.value })}
            className={field}
          />
        </label>
      )}
    </div>
  );
}

function AddBox({
  children,
  onAdd,
}: {
  children: React.ReactNode;
  onAdd: () => void;
}) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="m-2 rounded-lg bg-accent-fill px-4 py-3 font-medium text-white"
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
          className="flex-1 rounded-lg bg-accent-fill px-4 py-2 font-medium text-white"
        >
          Add
        </button>
        <button
          onClick={() => setOpen(false)}
          className="rounded-lg border border-line px-4 py-2"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
