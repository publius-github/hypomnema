import { useMetricText } from "../hooks/useMetricText";
import { useState, type FormEvent, type ReactNode } from "react";
import { clampStyle, DONE_SUB_PLATE } from "../lib/tasks";
import { errorMessage, invoke } from "../lib/ipc";
import { useAppStore } from "../store";
import { useShownSubtasks } from "../hooks/useColumnSections";
import {
  cadenceColor,
  cadenceKeyOf,
  categoryChipColor,
  daysBetweenISO,
  isListExact,
  listExactDate,
  nextStatus,
  nextWeekTarget,
  priorityPatch,
  sortSubtasks,
  splitCategory,
  STATUS_LABEL,
  tintStyle,
  weekdayShort,
  isClosed,
  overdueLabel,
  overdueTimes,
} from "../lib/tasks";
import {
  StatusIcon,
  statusBoxClass,
  statusBoxStyle,
} from "../components/StatusMark";
import { useEditTask } from "./editing";
import type { Task } from "../types";
import { readable, themeColors } from "../lib/color";
import DowLabelText from "../components/DowLabelText";
import CadenceBadge, {
  cadenceBadgeOf,
  dowBesideBadge,
} from "../components/CadenceBadge";
import Icon, { type IconName } from "../components/icons";
import { Sheet } from "./settings/rows";
import { BUTTON, FIELD, TEXT } from "./controls";
import type { SectionLine } from "../components/ColumnSection";

/** A status badge in the row's right-hand column: small enough not to
 * outweigh the title, narrow enough for the column's fixed width. */
const BADGE =
  "whitespace-nowrap rounded-sm px-1 text-[0.5625rem] font-semibold leading-4";

/** The row's one grid unit: the checkbox is 20px, and every mark in the
 * title's first line is a 20px box centred on that line (24px line box:
 * top-aligned with a 2px nudge puts the box centre on the line centre). */
const CHIP =
  "mr-1.5 inline-flex h-5 items-center justify-center rounded-sm border border-current/50 align-top mt-0.5";
const SQUARE_CHIP = `${CHIP} w-5`;
/** the same chip with a word beside the icon */
const WIDE_CHIP = `${CHIP} gap-0.5 px-0.5`;

/**
 * One task, sized for a thumb and legible at a glance.
 *
 * The whole row steps the status the way the desktop card's checkbox
 * does (todo, done, postponed, done-waiting; a checklist toggles todo
 * and done), because that is what a task row is for ninety percent of
 * the time and aiming at a small checkbox on a moving bus is not a
 * design. Everything rarer hides behind the "..." button, which opens a
 * bottom sheet: the list stays where it is behind it, and the actions
 * get one full-width, thumb-high row each instead of a wrapped heap of
 * buttons that pushed the rows below it down.
 *
 * It wears the desktop card's signals, in the card's order and with
 * the card's colour rules (`TaskCard` is the reference: a change there
 * lands here too): the colour stripe, the date chips, the list and
 * `{Category}` chips on the alternating palette, the weekday marker,
 * the priority star, the overdue mark, the rate line and the subtask count that folds
 * the subtasks open. A phone shows fewer tasks at once than a desktop,
 * not less distinguishable ones - only the geometry is the phone's own.
 */
export default function TaskRow({
  task,
  showList = true,
  reviewWeekStart,
  blockIndex,
  lineAbove = false,
  labelInHeader = false,
  inCard = false,
  line = null,
}: {
  task: Task;
  /** Off inside a list, where naming it on every row says nothing. */
  showList?: boolean;
  /**
   * Set by the Review screen: the Monday of the week under review. Its
   * presence adds the desktop Review's own leftover actions - push to
   * next week, drop back to the list backlog - to manual tasks.
   */
  reviewWeekStart?: string;
  /** ordinal of the row's category block, for the alternating palette */
  blockIndex?: number;
  /** a row that opens a block also gets the hairline above it */
  lineAbove?: boolean;
  /** the block header already names the row's category: no chip */
  labelInHeader?: boolean;
  /**
   * Inside a section card (`Sections`): a 15px title on a 24px line,
   * the box on the card's 12px inner edge instead of centred in a 44px
   * column, hairlines only between rows (the card's edge closes the
   * last) and a quieter "...".
   */
  inCard?: boolean;
  /**
   * The section card's line (`Sections`): the
   * row leaves its bar to it - every row under `all`, else a row of the
   * line's colour.
   */
  line?: SectionLine | null;
}) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [doneOpen, setDoneOpen] = useState(false);
  const updateTask = useAppStore((s) => s.updateTask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const createTask = useAppStore((s) => s.createTask);
  const holdStatus = useAppStore((s) => s.holdStatus);
  const tasks = useAppStore((s) => s.tasks);
  const lists = useAppStore((s) => s.lists);
  const config = useAppStore((s) => s.config);
  const { setEditing } = useEditTask();

  const list =
    task.list_id === null
      ? null
      : (lists.find((l) => l.id === task.list_id) ?? null);
  // checklist lists have no postponed state: plain todo <-> done
  const checklist = list?.kind === "checklist";
  const closed = isClosed(task.status);
  const subtasks = sortSubtasks(
    tasks.filter((t) => t.parent_task_id === task.id),
    (config?.subtasks_done_last ?? true) || checklist,
    config?.subtasks_sort_alpha ?? false,
  );
  const subtasksDone = subtasks.filter((t) => t.status === "done").length;
  const shownSubs = useShownSubtasks(subtasks, task.list_id, checklist);

  // A {Category} prefix is a label, not part of the title.
  const { category, text } = splitCategory(task.title);

  // The card's stripe rule: a hand-picked colour wins, then the list's
  // own (manual tasks), then the cadence palette; a dated list task is
  // marked like the other Exact date tasks on a day, and inside its
  // list only under list_exact_stripe.
  const cadence = cadenceColor(config, cadenceKeyOf(task));
  const listColor = task.origin === "manual" ? (list?.color ?? null) : null;
  const listExact = isListExact(task);
  const exactStripeHere =
    listExact && (showList || (config?.list_exact_stripe ?? false));
  const stripe =
    task.color ??
    (exactStripeHere
      ? (cadence ?? listColor)
      : (listColor ?? (listExact ? null : cadence)));
  const ownStripe =
    stripe && !line?.all && stripe !== line?.color ? stripe : null;
  const dateChipColor =
    listExact && !showList
      ? themeColors(config)?.list_date_chip_color || cadence
      : cadence;

  const categoryHue = category
    ? categoryChipColor(category, lists, config, blockIndex)
    : null;
  const listHue = list
    ? categoryChipColor(list.name, lists, config, blockIndex)
    : null;
  const chipSize = `${config?.chip_font_scale ?? 100}%`;

  // Scheduled events and birthdays carry the date they came from.
  const exactDate = task.origin === "scheduled" || task.origin === "birthday";

  // [DAILY]-style badge while the cadences share one Recurring section
  const badge = cadenceBadgeOf(config, task);
  const dowLabel = dowBesideBadge(
    (config?.cron_weekday_labels ?? true) ? task.dow_label : null,
    badge,
  );
  const dowColor = themeColors(config)?.dow_label_color || "";

  // the habit-tracker rate of a recurring item, loud below its threshold
  const habitRate = useAppStore((s) =>
    (s.config?.habit_rate_display ?? "alert") !== "off" &&
    task.origin === "recurring" &&
    task.rule_key
      ? (s.habitRates[task.rule_key] ?? null)
      : null,
  );
  const rateAlertColor =
    themeColors(config)?.habit_rate_alert_color || "#c95e05";
  const rateAlertOnly = (config?.habit_rate_display ?? "alert") === "alert";
  const metricText = useMetricText(task);
  // a closed row fades everything but its status box
  const dim = closed ? (config?.closed_row_opacity ?? 50) / 100 : 1;

  // The body opens the editor, where the full title is; the row itself
  // only cuts it at three lines. Scheduled and Review rows can sit outside
  // the store's day window, and the editor resolves its task from the
  // store: move the window there first, like a search hit does.
  const openEditor = () => {
    const store = useAppStore.getState();
    if (task.scheduled_date && !store.tasks.some((t) => t.id === task.id)) {
      store.setGridOffset(daysBetweenISO(store.today, task.scheduled_date));
    }
    setEditing(task.id);
  };

  const dateChip = (date: string, color: string | null | undefined) => (
    <span
      className={`mr-1.5 inline-block h-5 rounded-sm border border-current/50 px-1 font-medium leading-[18px] align-top mt-0.5 ${
        color ? "" : "bg-info/15 text-info"
      }`}
      style={{ ...(color ? tintStyle(color) : {}), fontSize: chipSize }}
    >
      {weekdayShort(date)} {date}
    </span>
  );

  // a subtask carries no list of its own; the parent's decides. The field
  // stays open after Enter so several can be typed in a row.
  const addSubtask = (event: FormEvent) => {
    event.preventDefault();
    const title = draft.trim();
    if (!title) return;
    void createTask({ title, parent_task_id: task.id });
    setDraft("");
  };

  const act = (patch: Parameters<typeof updateTask>[1]) => {
    setOpen(false);
    void updateTask(task.id, patch);
  };

  const openSubs = checklist
    ? shownSubs
    : subtasks.filter((s) => s.status !== "done");
  const doneSubs = checklist ? [] : subtasks.filter((s) => s.status === "done");
  const renderSub = (sub: Task) => (
            <li
              key={sub.id}
              className="flex items-start gap-2 border-b border-line/40"
            >
              <button
                onClick={() => {
                  void updateTask(sub.id, {
                    status: sub.status === "done" ? "todo" : "done",
                  });
                  // a hidden-checked checklist keeps it a moment, like a task
                  if (checklist) holdStatus(sub.id, sub.status);
                }}
                className="flex min-w-0 flex-1 items-start gap-2 py-2 text-left text-sm"
              >
                <span
                  aria-hidden
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${statusBoxClass(
                    sub.status,
                  )}`}
                  style={statusBoxStyle(sub.status)}
                >
                  <StatusIcon status={sub.status} />
                </span>
                <span
                  className={`min-w-0 wrap-break-word ${
                    isClosed(sub.status)
                      ? "text-content-muted line-through"
                      : sub.status === "postponed"
                        ? "text-warn"
                        : sub.status === "waiting"
                          ? "text-waiting"
                          : ""
                  }`}
                >
                  {sub.title}
                </span>
              </button>
              <span className="flex shrink-0 items-start">
                {/* subtasks postpone too, like the card's arrow */}
                <button
                  onClick={() =>
                    void updateTask(sub.id, {
                      status: sub.status === "postponed" ? "todo" : "postponed",
                    })
                  }
                  aria-label={
                    sub.status === "postponed" ? "Back to To Do" : "Postpone"
                  }
                  className={`flex h-9 shrink-0 items-center px-2 ${
                    sub.status === "postponed"
                      ? "text-warn"
                      : "text-content-muted"
                  }`}
                >
                  →
                </button>
                {/* a subtask that is not needed goes entirely (the toast
                  undoes it, like a task) */}
                <button
                  onClick={() => void deleteTask(sub.id)}
                  aria-label={`Delete subtask ${sub.title}`}
                  className="flex h-9 shrink-0 items-center px-2 text-content-muted"
                >
                  ×
                </button>
              </span>
            </li>
  );

  return (
    <li
      // a dot on the side scrubber, under its section's dash
      data-dot={inCard ? "" : undefined}
      className={
        !(config?.row_hairlines ?? false)
          ? ""
          : inCard
            ? "border-b border-line/60 last:border-b-0"
            : `border-b border-line/60 ${lineAbove ? "border-t" : ""}`
      }
    >
      <div className="flex items-stretch">
        {/* The desktop's mark: a bar the box's height beside it, on the
            title's first line - not the row's full height, which down a
            card read as a ragged edge. Under the section line a row of
            the section's colour has no bar of its own. */}
        {/* the box sits 12px in with a section line or without one; the
            line runs on the card's edge, so a bar laid over it moves there
            and takes the line's 3px */}
        <span aria-hidden className={`w-2 shrink-0 ${line ? "" : "pl-1"}`}>
          {ownStripe && (
            <span
              // relative: over the section line, not under it
              className={`relative block h-5 rounded-full ${line ? "w-[3px]" : "w-1"} ${inCard ? "mt-2" : "mt-2.5"}`}
              style={{ background: readable(ownStripe, "mark"), opacity: dim }}
            />
          )}
        </span>
        {/* Only the box steps the status: a 44px-wide target, so a thick
            thumb does not have to find a 20px square. The rest of the row
            opens the editor, and the "..." keeps the action sheet. */}
        <button
          onClick={() => {
            // the hold keeps a just-tapped row in its section for a few
            // seconds (done_display "separate"), so a mistap can be
            // fixed before the row flies away
            holdStatus(task.id, task.status);
            void updateTask(task.id, {
              status: nextStatus(task.status, checklist),
            });
          }}
          className={`flex shrink-0 items-start ${
            inCard ? "w-8 justify-start py-1.5 pl-1" : "w-10 justify-center py-2"
          }`}
        >
          {/* the name starts with what a tap does */}
          <span className="sr-only">Status: {STATUS_LABEL[task.status]}.</span>
          <span
            aria-hidden
            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${statusBoxClass(
              task.status,
            )}`}
            style={statusBoxStyle(task.status)}
          >
            <StatusIcon status={task.status} />
          </span>
        </button>
        <button
          type="button"
          onClick={openEditor}
          className={`flex min-w-0 flex-1 items-start gap-2.5 pr-1 text-left ${TEXT} ${
            inCard ? "py-1.5" : "py-2"
          }`}
        >
          <span className="min-w-0 flex-1" style={{ opacity: dim }}>
            {/* one inline run, not a flex row: a flex item wraps as a
                whole, so the title after a date chip dropped to the next
                line; inline text carries on after the chip like the desktop
                card, and the clamp cuts the run at three lines */}
            <span
              className="block wrap-break-word"
              style={clampStyle(3)}
            >
              {listExact &&
                listExactDate(task) &&
                dateChip(listExactDate(task)!, dateChipColor)}
              {showList && list && listHue && !(labelInHeader && !category) && (
                // the list IS the category for engine-generated tasks,
                // so it reads as loud as the {Category} chip
                <span
                  className="mr-1.5 inline-block h-5 rounded-sm border border-current/50 px-1 font-semibold leading-[18px] align-top mt-0.5"
                  style={{ ...tintStyle(listHue), fontSize: chipSize }}
                >
                  {list.name}
                </span>
              )}
              {category && categoryHue && !labelInHeader && (
                <span
                  className="mr-1.5 inline-block h-5 rounded-sm border border-current/50 px-1 font-semibold leading-[18px] align-top mt-0.5"
                  style={{ ...tintStyle(categoryHue), fontSize: chipSize }}
                >
                  {category}
                </span>
              )}
              {exactDate &&
                task.origin_date &&
                dateChip(task.origin_date, cadence)}
              <span
                className={`wrap-break-word ${
                  closed ? "text-content-muted line-through" : ""
                }`}
              >
                {badge && (
                  <CadenceBadge cadence={badge} config={config} closed={closed} />
                )}
                {dowLabel && (
                  // on a closed row the marker joins the struck-through
                  // muted text instead of keeping its own colour
                  <span
                    className="text-content-muted"
                    style={
                      dowColor && !closed
                        ? { color: readable(dowColor, "text") }
                        : { opacity: (config?.dow_label_opacity ?? 60) / 100 }
                    }
                  >
                    [<DowLabelText label={dowLabel} task={task} />]{" "}
                  </span>
                )}
                {/* priority and overdue lead the title as square outline
                    chips, the icon as the mark and the word for screen
                    readers only */}
                {task.priority && (
                  <span className={`${SQUARE_CHIP} bg-priority-plate text-priority`}>
                    <Icon name="star" className="h-[1em] w-[1em]" />
                    <span className="sr-only">Priority</span>
                  </span>
                )}
                {task.overdue && !closed && (
                  // missed more than once in a row, the chip widens for the xN
                  <span
                    className={`${overdueTimes(task) > 1 ? WIDE_CHIP : SQUARE_CHIP} bg-danger/15 text-danger`}
                  >
                    <Icon name="alarm" className="h-[1em] w-[1em] shrink-0" />
                    {overdueTimes(task) > 1 && (
                      <span aria-hidden className="text-xs leading-none">
                        x{overdueTimes(task)}
                      </span>
                    )}
                    <span className="sr-only">{overdueLabel(task)}</span>
                  </span>
                )}
                {text}
              </span>
              {task.time && (
                <span className="ml-1.5 text-xs text-content-muted">
                  {task.time}
                </span>
              )}
            </span>
            {/* the habit rate and tracker value sit under the title, and
                only on the rows that have them: no column reserved for
                them on every row */}
            {((habitRate && (habitRate.alert || !rateAlertOnly)) ||
              metricText) && (
              <span className="mt-1 flex flex-wrap gap-1.5">
                {habitRate && (habitRate.alert || !rateAlertOnly) && (
                  <span
                    title="Completion rate"
                    className={`${BADGE} ${
                      habitRate.alert ? "" : "bg-line/40 text-content-muted"
                    }`}
                    style={
                      habitRate.alert ? tintStyle(rateAlertColor) : undefined
                    }
                  >
                    rate {habitRate.rate}%
                  </span>
                )}
                {metricText && (
                  <span
                    title="Tracker value"
                    className={`${BADGE} bg-line/40 text-content-muted`}
                  >
                    {metricText}
                  </span>
                )}
              </span>
            )}
          </span>
        </button>
        {subtasks.length > 0 && (
          <button
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="shrink-0 px-2 text-sm text-content-muted"
          >
            <span aria-hidden>{expanded ? "▾" : "▸"} </span>
            <span className="sr-only">Subtasks </span>
            {/* "99/99" is the most there can be (creation stops at 99):
                a fixed slot keeps the arrows in one column */}
            <span className="inline-block w-[5ch] text-right tabular-nums">
              {subtasksDone}/{subtasks.length}
            </span>
          </button>
        )}
        <button
          onClick={() => setOpen((v) => !v)}
          aria-label="Task actions"
          className={`px-3 text-content-muted ${inCard ? "opacity-40" : ""}`}
        >
          ⋯
        </button>
      </div>
      {expanded && (
        <ul className="flex flex-col border-t border-line/60 py-1 pl-10 pr-2">
          {openSubs.map(renderSub)}
          {doneSubs.length > 0 && (
            // the done ones fold into a plate inside the subtask indent
            <li className="py-1">
              <button
                type="button"
                className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-sm font-bold"
                style={DONE_SUB_PLATE}
                aria-expanded={doneOpen}
                onClick={() => setDoneOpen((v) => !v)}
              >
                <span>Done</span>
                <span className="font-normal tabular-nums">
                  · {doneSubs.length}
                </span>
                <span className="h-px flex-1 bg-current opacity-30" />
                <span className="font-normal opacity-70" aria-hidden>
                  {doneOpen ? "▾" : "▸"}
                </span>
              </button>
            </li>
          )}
          {doneOpen && doneSubs.map(renderSub)}
          <li>
            {adding ? (
              <form
                onSubmit={addSubtask}
                className="flex items-center gap-2 py-1"
              >
                <input
                  autoFocus
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={() => {
                    if (!draft.trim()) setAdding(false);
                  }}
                  placeholder="New subtask"
                  enterKeyHint="done"
                  aria-label="New subtask"
                  className={`${FIELD} min-w-0 flex-1 bg-surface-alt`}
                />
                <button
                  type="submit"
                  onMouseDown={(e) => e.preventDefault()}
                  className={`${BUTTON} shrink-0`}
                >
                  Add
                </button>
              </form>
            ) : (
              <div className="flex items-center">
                <button
                  onClick={() => setAdding(true)}
                  className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-left text-sm text-content-muted"
                >
                  <Icon name="plus" className="h-4 w-4 shrink-0" />
                  Add subtask
                </button>
                {/* the per-task reset one tap away where the set is
                    worked through; also in the actions sheet */}
                {subtasks.length > 0 && (
                  <button
                    onClick={() =>
                      void useAppStore.getState().uncheckSubtasks(task.id)
                    }
                    className="flex min-h-10 shrink-0 items-center gap-2 px-2 text-sm text-content-muted"
                  >
                    <Icon name="reset" className="h-4 w-4 shrink-0" />
                    Uncheck all
                  </button>
                )}
                {subtasks.some((s) => s.status === "done") && (
                  <button
                    onClick={() =>
                      void useAppStore.getState().deleteDoneSubtasks(task.id)
                    }
                    className="flex min-h-10 shrink-0 items-center gap-2 px-2 text-sm text-content-muted"
                  >
                    <Icon name="trash" className="h-4 w-4 shrink-0" />
                    Delete checked
                  </button>
                )}
              </div>
            )}
          </li>
        </ul>
      )}
      {open && (
        <Sheet title={text} onClose={() => setOpen(false)}>
          <SheetAction
            icon="pencil"
            label="Edit"
            onClick={() => {
              setOpen(false);
              openEditor();
            }}
          />
          <SheetAction
            icon="plus"
            label="Add subtask"
            onClick={() => {
              setOpen(false);
              setExpanded(true);
              setAdding(true);
            }}
          />
          {subtasks.length > 0 && (
            <SheetAction
              icon="reset"
              label="Uncheck subtasks"
              onClick={() => {
                setOpen(false);
                void useAppStore.getState().uncheckSubtasks(task.id);
              }}
            />
          )}
          {/* a task with a priority goes straight to the Days view */}
          <SheetAction
            icon="star"
            label={task.priority ? "Remove priority" : "Priority"}
            onClick={() =>
              act(
                priorityPatch(
                  task,
                  !task.priority,
                  useAppStore.getState().today,
                ),
              )
            }
          />
          {/* Review leftovers get the desktop Review's own two ways out;
              generated tasks keep their rule's date and list by design */}
          {reviewWeekStart && task.origin === "manual" && (
            <>
              <SheetAction
                icon="calendar"
                label="Next week"
                onClick={() =>
                  act({
                    scheduled_date: nextWeekTarget(
                      reviewWeekStart,
                      useAppStore.getState().today,
                    ),
                  })
                }
              />
              <SheetAction
                icon="list"
                label="Backlog"
                onClick={() => {
                  setOpen(false);
                  void (async () => {
                    let listId = task.list_id;
                    if (listId === null) {
                      // a listless task needs a home to be a backlog
                      // entry at all: the quick-capture Inbox
                      try {
                        listId = (await invoke("inbox_list")).id;
                      } catch (e) {
                        useAppStore.getState().setError(errorMessage(e));
                        return;
                      }
                    }
                    void updateTask(task.id, {
                      list_id: listId,
                      scheduled_date: null,
                    });
                  })();
                }}
              />
            </>
          )}
          {/* checklist items have no postponed state */}
          {!checklist && (
            <SheetAction
              icon="arrowRight"
              label="Postpone"
              onClick={() => act({ status: "postponed" })}
            />
          )}
          {/* "not done, dropped": off the plan without pretending it was
              done - the card's ⊘; the hold keeps the row in place */}
          {!closed && !checklist && (
            <SheetAction
              icon="ban"
              label="Drop"
              onClick={() => {
                holdStatus(task.id, task.status);
                act({ status: "dropped" });
              }}
            />
          )}
          {/* apart from the rest: the one action that removes the task
              (one tap, undone from the toast) */}
          <div className="mt-1 border-t border-line pt-1">
            <SheetAction
              icon="trash"
              label="Delete"
              danger
              onClick={() => {
                setOpen(false);
                void deleteTask(task.id);
              }}
            />
          </div>
        </Sheet>
      )}
    </li>
  );
}

function SheetAction({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: IconName;
  label: ReactNode;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex min-h-12 w-full items-center gap-4 px-4 text-left active:bg-line/40 ${
        danger ? "text-danger" : ""
      }`}
    >
      <Icon name={icon} className="h-5 w-5 shrink-0" />
      {label}
    </button>
  );
}
