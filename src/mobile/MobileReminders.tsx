import { useCallback, useEffect, useState, type ReactNode } from "react";
import { BUTTON, BUTTON_DANGER, BUTTON_PRIMARY, FIELD, TEXT } from "./controls";
import { errorMessage, invoke } from "../lib/ipc";
import { useAppStore } from "../store";
import type { DayReminder, RemindersOverview, ScheduleBlock } from "../types";
import FocusRotation, { phraseLead } from "../components/FocusRotation";
import { ActionRow, Section, Sheet } from "./settings/rows";
import { ScheduleBuilder } from "../components/ScheduleBuilder";
import { NEW_REMINDER, reminderOf, reminderState, reminderWhen } from "../lib/reminderSchedule";

/**
 * The three ambient files behind the day view: the weekly focus phrase,
 * the day-type reminders, and the schedule blocks.
 *
 * Laid out as the phone's other lists (settings/rows.tsx): each file is a
 * section of full-width rows, the whole row opens its editor in a sheet
 * from the bottom - the text, the order, Delete - and the section ends
 * with its Add row. The desktop's page (sections/Reminders.tsx) puts the
 * fields and Delete in the rows themselves, which on a phone made a wall
 * of small buttons. The files are edited by index through the same
 * comment-preserving splice the desktop uses.
 */
export default function MobileReminders() {
  const [overview, setOverview] = useState<RemindersOverview | null>(null);
  const setError = useAppStore((s) => s.setError);
  const vaultVersion = useAppStore((s) => s.vaultVersion);
  // the open editor: one sheet at a time
  const [open, setOpen] = useState<Editing | null>(null);

  const load = useCallback(() => {
    void invoke("reminders_overview")
      .then(setOverview)
      .catch((e) => setError(errorMessage(e)));
  }, [setError]);
  useEffect(load, [load, vaultVersion]);

  /** Runs a write, closes the sheet, reloads; a refused one stays open with the error. */
  const act = async (run: () => Promise<unknown>) => {
    try {
      await run();
      setOpen(null);
      load();
      await useAppStore.getState().refresh();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  if (!overview) {
    return <p className={`px-4 py-8 text-content-muted ${TEXT}`}>Loading…</p>;
  }
  const close = () => setOpen(null);

  return (
    <div className="pb-4">
      {overview.errors.length > 0 && (
        <p className="m-2 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {overview.errors.map((e) => `${e.file}: ${e.message}`).join("; ")}
        </p>
      )}

      <Section title="Today">
        <StaticRow label={overview.focus ?? "No focus phrase this week"} hint="Focus phrase" />
        {overview.today_reminders.map((text) => (
          <StaticRow key={text} label={text} hint="Reminder" />
        ))}
      </Section>

      <Section
        title="Focus phrases"
        footer={
          overview.rotation === "week_of_month"
            ? "Each phrase is a week of the month."
            : "One after another in list order; move a phrase to change what comes when."
        }
      >
        <ActionRow
          label="Rotation"
          hint={overview.rotation === "week_of_month" ? "By week of the month" : "In order"}
          onClick={() => setOpen({ kind: "rotation" })}
        />
        {overview.phrases.map((text, index) => (
          <ActionRow
            key={`${text}-${index}`}
            label={text}
            hint={
              <>
                {phraseLead(overview.rotation, index)}
                {text === overview.focus && <span className="text-accent"> · this week</span>}
              </>
            }
            onClick={() => setOpen({ kind: "phrase", index, text })}
            trailing={null}
          />
        ))}
        <ActionRow label="Add a phrase" onClick={() => setOpen({ kind: "phrase", index: null, text: "" })} trailing="+" />
      </Section>

      <Section title="Day reminders" footer="Shown on the Day on the days they are for.">
        {overview.reminders.map((reminder, index) => (
          <ActionRow
            key={`${reminder.schedule ?? reminder.day_type}-${reminder.text}-${index}`}
            label={reminder.text}
            hint={reminderWhen(reminder)}
            onClick={() => setOpen({ kind: "reminder", index, entry: reminder })}
            trailing={null}
          />
        ))}
        <ActionRow label="Add a reminder" onClick={() => setOpen({ kind: "reminder", index: null, entry: null })} trailing="+" />
      </Section>

      <Section title="Schedule blocks" footer="The parts of the day, drawn on the Day's timeline.">
        {overview.blocks.map((block, index) => (
          <ActionRow
            key={`${block.from}-${block.to}-${index}`}
            label={block.label}
            hint={`${block.from}–${block.to}`}
            onClick={() => setOpen({ kind: "block", index, block })}
            trailing={null}
          />
        ))}
        <ActionRow label="Add a block" onClick={() => setOpen({ kind: "block", index: null, block: null })} trailing="+" />
      </Section>

      {open?.kind === "rotation" && (
        <Sheet title="Rotation" onClose={close}>
          <div className="px-4 pb-4">
            <FocusRotation
              rotation={overview.rotation}
              every={overview.every}
              from={overview.from}
              onSaved={load}
              size="touch"
            />
          </div>
        </Sheet>
      )}

      {open?.kind === "phrase" && (
        <PhraseSheet
          text={open.text}
          index={open.index}
          count={overview.phrases.length}
          onClose={close}
          onSave={(phrase) =>
            void act(() =>
              open.index === null
                ? invoke("focus_phrase_add", { phrase })
                : invoke("focus_phrase_edit", { index: open.index, original: open.text, replacement: phrase }),
            )
          }
          onMove={(to) =>
            void act(() => invoke("focus_phrase_move", { index: open.index!, original: open.text, to }))
          }
          onDelete={() =>
            void act(() => invoke("focus_phrase_edit", { index: open.index!, original: open.text, replacement: null }))
          }
        />
      )}

      {open?.kind === "reminder" && (
        <ReminderSheet
          entry={open.entry}
          onClose={close}
          onSave={(entry) =>
            void act(() =>
              open.index === null || !open.entry
                ? invoke("day_reminder_add", { entry })
                : invoke("day_reminder_edit", { index: open.index, original: open.entry, replacement: entry }),
            )
          }
          onDelete={() =>
            void act(() => invoke("day_reminder_edit", { index: open.index!, original: open.entry!, replacement: null }))
          }
        />
      )}

      {open?.kind === "block" && (
        <BlockSheet
          block={open.block}
          onClose={close}
          onSave={(block) =>
            void act(() =>
              open.index === null || !open.block
                ? invoke("schedule_block_add", { block })
                : invoke("schedule_block_edit", { index: open.index, original: open.block, replacement: block }),
            )
          }
          onDelete={() =>
            void act(() => invoke("schedule_block_edit", { index: open.index!, original: open.block!, replacement: null }))
          }
        />
      )}
    </div>
  );
}

type Editing =
  | { kind: "rotation" }
  | { kind: "phrase"; index: number | null; text: string }
  | { kind: "reminder"; index: number | null; entry: DayReminder | null }
  | { kind: "block"; index: number | null; block: ScheduleBlock | null };

/** A row that only shows (the day's phrase and reminders): ROW's size, no tap. */
function StaticRow({ label, hint }: { label: string; hint: string }) {
  return (
    <div className={`px-4 py-2.5 ${TEXT}`}>
      <span className="block wrap-break-word">{label}</span>
      <span className="block text-xs text-content-muted">{hint}</span>
    </div>
  );
}

/** A sheet's fields and its buttons: px-4 pb-4, gap-2, as NumberRow's Custom form. */
function SheetBody({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2 px-4 pb-4">{children}</div>;
}

/** Save (or Add) at the start, Delete at the end of the line, inside the editor. */
function SheetActions({
  isNew,
  valid,
  onDelete,
}: {
  isNew: boolean;
  valid: boolean;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center gap-2 pt-1">
      <button type="submit" disabled={!valid} className={BUTTON_PRIMARY}>
        {isNew ? "Add" : "Save"}
      </button>
      <span className="flex-1" />
      {!isNew && (
        <button type="button" onClick={onDelete} className={BUTTON_DANGER}>
          Delete
        </button>
      )}
    </div>
  );
}

function PhraseSheet({
  text,
  index,
  count,
  onClose,
  onSave,
  onMove,
  onDelete,
}: {
  text: string;
  index: number | null;
  count: number;
  onClose: () => void;
  onSave: (phrase: string) => void;
  onMove: (to: number) => void;
  onDelete: () => void;
}) {
  const [draft, setDraft] = useState(text);
  const isNew = index === null;
  const valid = draft.trim() !== "" && draft.trim() !== text;
  return (
    <Sheet title={isNew ? "New phrase" : "Phrase"} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onSave(draft.trim());
        }}
      >
        <SheetBody>
          <input
            autoFocus={isNew}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="A phrase for the week"
            aria-label="Phrase"
            className={`${FIELD} bg-surface-alt`}
          />
          {!isNew && count > 1 && (
            <div className="flex gap-2">
              <button type="button" disabled={index === 0} onClick={() => onMove(index - 1)} className={`${BUTTON} flex-1`}>
                ↑ Earlier
              </button>
              <button type="button" disabled={index === count - 1} onClick={() => onMove(index + 1)} className={`${BUTTON} flex-1`}>
                ↓ Later
              </button>
            </div>
          )}
          <SheetActions isNew={isNew} valid={valid} onDelete={onDelete} />
        </SheetBody>
      </form>
    </Sheet>
  );
}

function ReminderSheet({
  entry,
  onClose,
  onSave,
  onDelete,
}: {
  entry: DayReminder | null;
  onClose: () => void;
  onSave: (entry: DayReminder) => void;
  onDelete: () => void;
}) {
  const [when, setWhen] = useState(() => (entry ? reminderState(entry) : NEW_REMINDER()));
  const [text, setText] = useState(entry?.text ?? "");
  const next = reminderOf(when, text);
  return (
    <Sheet title={entry ? "Reminder" : "New reminder"} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (next) onSave(next);
        }}
      >
        <SheetBody>
          <input
            autoFocus={!entry}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="What to remember"
            aria-label="Reminder"
            className={`${FIELD} bg-surface-alt`}
          />
          <ScheduleBuilder state={when} onChange={setWhen} size="touch" />
          <SheetActions isNew={!entry} valid={next !== null} onDelete={onDelete} />
        </SheetBody>
      </form>
    </Sheet>
  );
}

function BlockSheet({
  block,
  onClose,
  onSave,
  onDelete,
}: {
  block: ScheduleBlock | null;
  onClose: () => void;
  onSave: (block: ScheduleBlock) => void;
  onDelete: () => void;
}) {
  const [from, setFrom] = useState(block?.from ?? "");
  const [to, setTo] = useState(block?.to ?? "");
  const [label, setLabel] = useState(block?.label ?? "");
  const valid = from !== "" && to !== "" && label.trim() !== "";
  return (
    <Sheet title={block ? "Schedule block" : "New schedule block"} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onSave({ from, to, label: label.trim() });
        }}
      >
        <SheetBody>
          <input
            autoFocus={!block}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="What happens then"
            aria-label="Block"
            className={`${FIELD} bg-surface-alt`}
          />
          <div className="flex items-center gap-2">
            <input
              type="time"
              value={from}
              aria-label="From"
              onChange={(e) => setFrom(e.target.value)}
              className={`${FIELD} min-w-0 flex-1 bg-surface-alt`}
            />
            <span className="text-content-muted">–</span>
            <input
              type="time"
              value={to}
              aria-label="To"
              onChange={(e) => setTo(e.target.value)}
              className={`${FIELD} min-w-0 flex-1 bg-surface-alt`}
            />
          </div>
          <SheetActions isNew={!block} valid={valid} onDelete={onDelete} />
        </SheetBody>
      </form>
    </Sheet>
  );
}
