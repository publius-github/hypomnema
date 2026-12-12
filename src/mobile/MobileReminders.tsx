import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AddBox, BUTTON, BUTTON_DANGER, BUTTON_PRIMARY, Empty, FIELD, ROW, TabSwitch } from "./controls";
import { errorMessage, invoke } from "../lib/ipc";
import { useAppStore } from "../store";
import { currentAndNextBlock } from "../lib/tasks";
import type { DayReminder, RemindersOverview, ScheduleBlock } from "../types";
import FocusRotation, { phraseLead, spanText } from "../components/FocusRotation";
import { ScheduleBuilder } from "../components/ScheduleBuilder";
import { NEW_REMINDER, reminderOf, reminderState, reminderWhen } from "../lib/reminderSchedule";

type Tab = "focus" | "reminders" | "schedule";

/** The desktop's three tabs (sections/Reminders.tsx), one file each. */
const TABS: { id: Tab; label: string }[] = [
  { id: "focus", label: "Focus" },
  { id: "reminders", label: "Reminders" },
  { id: "schedule", label: "Schedule" },
];

/**
 * The three ambient files behind the day view: the weekly focus phrase,
 * the day reminders and the schedule blocks - as the desktop, a tab each.
 *
 * Each tab is a list in the phone's Upcoming pattern (the same kind of
 * rule file): the folded "+ Add" form at the top, then the rows; a tap
 * opens a row's editor in place, with Save and Delete inside it. The
 * files are edited by index through the same comment-preserving splice
 * the desktop uses.
 */
export default function MobileReminders() {
  const [overview, setOverview] = useState<RemindersOverview | null>(null);
  const [tab, setTab] = useState<Tab>("focus");
  const setError = useAppStore((s) => s.setError);
  const vaultVersion = useAppStore((s) => s.vaultVersion);

  const load = useCallback(() => {
    void invoke("reminders_overview")
      .then(setOverview)
      .catch((e) => setError(errorMessage(e)));
  }, [setError]);
  useEffect(load, [load, vaultVersion]);

  /** Runs a write and reloads; true when it went through. */
  const act = async (run: () => Promise<unknown>) => {
    try {
      await run();
      load();
      await useAppStore.getState().refresh();
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    }
  };

  return (
    <div className="flex h-full flex-col">
      <TabSwitch label="Reminders" tabs={TABS} current={tab} onSelect={setTab} />
      {overview && overview.errors.length > 0 && (
        <p className="border-b border-danger/40 bg-danger/10 px-4 py-2 text-sm text-danger">
          {overview.errors.map((e) => `${e.file}: ${e.message}`).join("; ")}
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-auto">
        {!overview ? (
          <p className="px-4 py-8 text-sm text-content-muted">Loading…</p>
        ) : tab === "focus" ? (
          <Focus overview={overview} act={act} onSaved={load} />
        ) : tab === "reminders" ? (
          <Reminders overview={overview} act={act} />
        ) : (
          <Schedule overview={overview} act={act} />
        )}
      </div>
    </div>
  );
}

type Act = (run: () => Promise<unknown>) => Promise<boolean>;

/** What is on today, over a tab's list: one muted line per item. */
function Today({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-b border-line px-4 py-3">
      <div className="text-xs uppercase tracking-wide text-content-muted">{title}</div>
      <div className="mt-1 text-[0.9375rem] leading-6">{children}</div>
    </div>
  );
}

/**
 * A row of a list that opens its editor in place on a tap (as Upcoming's):
 * the text clamped to three lines while closed, a muted line under it.
 */
function Row({
  title,
  sub,
  open,
  onToggle,
  children,
}: {
  title: ReactNode;
  sub: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <li className={`border-b border-line/60 ${ROW}`}>
      <button onClick={onToggle} aria-expanded={open} className="w-full min-w-0 text-left">
        <span className={`wrap-break-word ${open ? "block" : "line-clamp-3"}`}>{title}</span>
        <span className="block text-xs text-content-muted">{sub}</span>
      </button>
      {open && <div className="mt-2 flex flex-col gap-2">{children}</div>}
    </li>
  );
}

/** Save at the start, Delete at the end: the editor's own line. */
function EditActions({ valid, onSave, onDelete }: { valid: boolean; onSave: () => void; onDelete: () => void }) {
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

function Focus({ overview, act, onSaved }: { overview: RemindersOverview; act: Act; onSaved: () => void }) {
  const [phrase, setPhrase] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const phrases = overview.phrases;
  return (
    <div className="flex flex-col">
      <Today title="This week">{overview.focus ?? <span className="text-content-muted">No focus phrase this week.</span>}</Today>
      <AddBox
        onAdd={() => {
          if (!phrase.trim()) return;
          void act(() => invoke("focus_phrase_add", { phrase: phrase.trim() })).then((ok) => ok && setPhrase(""));
        }}
      >
        <input
          autoFocus
          value={phrase}
          onChange={(e) => setPhrase(e.target.value)}
          placeholder="A phrase for the week"
          className={`${FIELD} bg-surface-alt`}
        />
      </AddBox>
      <ul>
        {phrases.length === 0 && <Empty>No phrases yet.</Empty>}
        {phrases.map((text, index) => (
          <Row
            key={`${text}-${index}`}
            title={text}
            sub={
              <>
                {phraseLead(overview.rotation, index)}
                {(() => {
                  const span = overview.phrase_spans[index];
                  const when = spanText(span, overview.today);
                  if (!when) return null;
                  const now = text === overview.focus && span!.start <= overview.today;
                  return <span className={now ? "text-accent" : undefined}> · {now ? `now, ${when}` : when}</span>;
                })()}
              </>
            }
            open={open === index}
            onToggle={() => {
              setOpen(open === index ? null : index);
              setDraft(text);
            }}
          >
            <input value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Phrase" className={`${FIELD} bg-surface-alt`} />
            {phrases.length > 1 && (
              <div className="flex gap-2">
                <button
                  disabled={index === 0}
                  onClick={() =>
                    void act(() => invoke("focus_phrase_move", { index, original: text, to: index - 1 })).then((ok) => ok && setOpen(index - 1))
                  }
                  className={`${BUTTON} flex-1`}
                >
                  ↑ Earlier
                </button>
                <button
                  disabled={index === phrases.length - 1}
                  onClick={() =>
                    void act(() => invoke("focus_phrase_move", { index, original: text, to: index + 1 })).then((ok) => ok && setOpen(index + 1))
                  }
                  className={`${BUTTON} flex-1`}
                >
                  ↓ Later
                </button>
              </div>
            )}
            <EditActions
              valid={draft.trim() !== "" && draft.trim() !== text}
              onSave={() =>
                void act(() => invoke("focus_phrase_edit", { index, original: text, replacement: draft.trim() })).then((ok) => ok && setOpen(null))
              }
              onDelete={() =>
                void act(() => invoke("focus_phrase_edit", { index, original: text, replacement: null })).then((ok) => ok && setOpen(null))
              }
            />
          </Row>
        ))}
      </ul>
      <div className="p-2">
        <div className="pb-1 pl-2 text-xs uppercase tracking-wide text-content-muted">Rotation</div>
        <FocusRotation rotation={overview.rotation} every={overview.every} from={overview.from} onSaved={onSaved} size="touch" />
      </div>
    </div>
  );
}

function Reminders({ overview, act }: { overview: RemindersOverview; act: Act }) {
  const [text, setText] = useState("");
  const [when, setWhen] = useState(NEW_REMINDER);
  const [open, setOpen] = useState<number | null>(null);
  const [draftText, setDraftText] = useState("");
  const [draftWhen, setDraftWhen] = useState(NEW_REMINDER);
  const edit = (index: number, reminder: DayReminder) => {
    setOpen(open === index ? null : index);
    setDraftText(reminder.text);
    setDraftWhen(reminderState(reminder));
  };
  return (
    <div className="flex flex-col">
      {overview.today_reminders.length > 0 && (
        <Today title="Today">
          {overview.today_reminders.map((t) => (
            <div key={t}>{t}</div>
          ))}
        </Today>
      )}
      <AddBox
        onAdd={() => {
          const entry = reminderOf(when, text);
          if (!entry) return;
          void act(() => invoke("day_reminder_add", { entry })).then((ok) => {
            if (!ok) return;
            setText("");
            setWhen(NEW_REMINDER());
          });
        }}
      >
        <input
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What to remember"
          className={`${FIELD} bg-surface-alt`}
        />
        <ScheduleBuilder state={when} onChange={setWhen} size="touch" />
      </AddBox>
      <ul>
        {overview.reminders.length === 0 && <Empty>No reminders yet.</Empty>}
        {overview.reminders.map((reminder, index) => {
          const next = reminderOf(draftWhen, draftText);
          return (
            <Row
              key={`${reminder.schedule ?? reminder.day_type}-${reminder.text}-${index}`}
              title={reminder.text}
              sub={reminderWhen(reminder)}
              open={open === index}
              onToggle={() => edit(index, reminder)}
            >
              <input value={draftText} onChange={(e) => setDraftText(e.target.value)} aria-label="Reminder" className={`${FIELD} bg-surface-alt`} />
              <ScheduleBuilder state={draftWhen} onChange={setDraftWhen} size="touch" />
              <EditActions
                valid={next !== null}
                onSave={() =>
                  next && void act(() => invoke("day_reminder_edit", { index, original: reminder, replacement: next })).then((ok) => ok && setOpen(null))
                }
                onDelete={() =>
                  void act(() => invoke("day_reminder_edit", { index, original: reminder, replacement: null })).then((ok) => ok && setOpen(null))
                }
              />
            </Row>
          );
        })}
      </ul>
    </div>
  );
}

/** From and to as two time fields with a dash between. */
function TimeRange({ from, to, onFrom, onTo }: { from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      <input type="time" value={from} aria-label="From" onChange={(e) => onFrom(e.target.value)} className={`${FIELD} min-w-0 flex-1 bg-surface-alt`} />
      <span className="text-content-muted">–</span>
      <input type="time" value={to} aria-label="To" onChange={(e) => onTo(e.target.value)} className={`${FIELD} min-w-0 flex-1 bg-surface-alt`} />
    </div>
  );
}

function Schedule({ overview, act }: { overview: RemindersOverview; act: Act }) {
  const [label, setLabel] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [draft, setDraft] = useState<ScheduleBlock>({ from: "", to: "", label: "" });
  const now = currentAndNextBlock(overview.blocks, new Date());
  const tag = (block: ScheduleBlock) =>
    now?.current === block ? <span className="text-accent"> · now</span> : now?.next === block ? <span className="text-accent"> · next</span> : null;
  const validDraft = draft.from !== "" && draft.to !== "" && draft.label.trim() !== "";
  return (
    <div className="flex flex-col">
      <AddBox
        onAdd={() => {
          if (!from || !to || !label.trim()) return;
          void act(() => invoke("schedule_block_add", { block: { from, to, label: label.trim() } })).then((ok) => {
            if (!ok) return;
            setLabel("");
            setFrom("");
            setTo("");
          });
        }}
      >
        <input
          autoFocus
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="What happens then"
          className={`${FIELD} bg-surface-alt`}
        />
        <TimeRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
      </AddBox>
      <ul>
        {overview.blocks.length === 0 && <Empty>No blocks yet.</Empty>}
        {overview.blocks.map((block, index) => (
          <Row
            key={`${block.from}-${block.to}-${index}`}
            title={block.label}
            sub={
              <>
                {block.from}–{block.to}
                {tag(block)}
              </>
            }
            open={open === index}
            onToggle={() => {
              setOpen(open === index ? null : index);
              setDraft(block);
            }}
          >
            <input
              value={draft.label}
              onChange={(e) => setDraft({ ...draft, label: e.target.value })}
              aria-label="Block"
              className={`${FIELD} bg-surface-alt`}
            />
            <TimeRange
              from={draft.from}
              to={draft.to}
              onFrom={(v) => setDraft({ ...draft, from: v })}
              onTo={(v) => setDraft({ ...draft, to: v })}
            />
            <EditActions
              valid={validDraft}
              onSave={() =>
                void act(() =>
                  invoke("schedule_block_edit", { index, original: block, replacement: { ...draft, label: draft.label.trim() } }),
                ).then((ok) => ok && setOpen(null))
              }
              onDelete={() =>
                void act(() => invoke("schedule_block_edit", { index, original: block, replacement: null })).then((ok) => ok && setOpen(null))
              }
            />
          </Row>
        ))}
      </ul>
    </div>
  );
}
