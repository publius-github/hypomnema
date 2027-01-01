import { useMetricText } from "../hooks/useMetricText";
import { useDraggable } from "@dnd-kit/core";
import { taskCardKeyboard } from "./taskDnd";
import { memo, useState, type CSSProperties } from "react";
import { useShallow } from "zustand/react/shallow";
import { useAppStore } from "../store";
import { useShownSubtasks } from "../hooks/useColumnSections";
import {
  cadenceColor,
  categoryChipColor,
  cadenceKeyOf,
  clampStyle,
  isClosed,
  overdueLabel,
  overdueTimes,
  isListExact,
  listExactDate,
  nextStatus,
  STATUS_LABEL,
  priorityPatch,
  sortSubtasks,
  splitCategory,
  tintStyle,
  DONE_SUB_PLATE,
  weekdayShort,
} from "../lib/tasks";
import type { Task } from "../types";
import type { SectionLine } from "./ColumnSection";
import { StatusIcon, statusBoxClass, statusBoxStyle } from "./StatusMark";
import Icon from "./icons";
import { readable, themeColors } from "../lib/color";
import DowLabelText from "./DowLabelText";
import CadenceBadge, { cadenceBadgeOf, dowBesideBadge } from "./CadenceBadge";

// Hover actions (priority star, drop, delete) are out of the layout until
// the card is hovered or focused; a card at least 17rem wide reserves
// their room instead, so the time and badges never shift on hover. A
// narrower one (the default 200px day column) cannot spare it from the
// title.
const HOVER_ACTION =
  "hidden group-focus-within:inline-flex group-hover:inline-flex @[17rem]:inline-flex @[17rem]:invisible @[17rem]:group-focus-within:visible @[17rem]:group-hover:visible";

// every service button is a box of one width, so the gaps between them
// are equal whatever glyph is inside (display comes from the caller)
const ACTION_SLOT = "h-4 w-4 items-center justify-center leading-none";

function TaskCard({
  task,
  overlay = false,
  onOpen,
  showList = true,
  inert = false,
  titleLines = 1,
  blockIndex,
  lineAbove = false,
  labelInHeader = false,
  inCard = false,
  line = null,
  lastInCard = false,
}: {
  task: Task;
  overlay?: boolean;
  onOpen?: (id: number) => void;
  /** off inside a list column, where the list is the column itself */
  showList?: boolean;
  /** the card registers no drag of its own (a sortable wrapper does) */
  inert?: boolean;
  /** how many lines the title may wrap to before it is cut off */
  titleLines?: number;
  /**
   * Ordinal of this card's category block in its column, counted by
   * the column itself (`categoryBlockIndex`). Only the alternating
   * chip palette uses it; a card outside a column leaves it unset.
   */
  blockIndex?: number;
  /** a row that opens a block also gets the hairline above it */
  lineAbove?: boolean;
  /**
   * The block's category header already names this row's category
   * (its {Category}, else its list), so the row drops that chip.
   */
  labelInHeader?: boolean;
  /**
   * Inside a section card (the days' card look, `DayColumn`): the bar
   * keeps an 8px gutter whether the row has one or not, so every box
   * sits 12px in, on the card header's dot.
   */
  inCard?: boolean;
  /**
   * The card's section line (`sectionLine`): the row leaves its bar to
   * it - every row under `all`, else a row of the line's colour; a bar of
   * its own lies over the line, on the card's edge.
   */
  line?: SectionLine | null;
  /**
   * The card's last row: no hairline under it, the card's edge closes
   * the section (the phone's `last:border-b-0`).
   */
  lastInCard?: boolean;
}) {
  // selector subscriptions: with a whole-store subscribe, every toast or
  // banner change re-rendered every card on the grid
  const updateTask = useAppStore((s) => s.updateTask);
  const holdStatus = useAppStore((s) => s.holdStatus);
  const subtasksRaw = useAppStore(
    useShallow((s) => s.tasks.filter((t) => t.parent_task_id === task.id)),
  );
  // day columns group by cadence, so the list membership shows as a chip
  const listName = useAppStore((s) =>
    task.list_id === null
      ? null
      : (s.lists.find((l) => l.id === task.list_id)?.name ?? null),
  );
  // checklist lists have no postponed state: plain todo <-> done toggle
  const checklist = useAppStore((s) =>
    task.list_id !== null &&
    s.lists.find((l) => l.id === task.list_id)?.kind === "checklist",
  );
  const [expanded, setExpanded] = useState(false);
  const [subDraft, setSubDraft] = useState("");
  const [doneOpen, setDoneOpen] = useState(false);
  // generated tasks mirror their config file: dragging them to another
  // day or list would silently diverge from it, so they don't drag.
  // An inert card must not claim the shared task id: its sortable
  // wrapper owns it.
  const passive = overlay || inert;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: passive ? `task-static:${task.id}` : `task:${task.id}`,
    disabled: passive || task.origin !== "manual",
  });

  const subtasksDoneLast = useAppStore(
    (s) => s.config?.subtasks_done_last ?? true,
  );
  const subtasksAlpha = useAppStore(
    (s) => s.config?.subtasks_sort_alpha ?? false,
  );
  // a checklist's ticked subtasks sink to the end, no Done plate
  const subtasks = sortSubtasks(
    subtasksRaw,
    subtasksDoneLast || checklist,
    subtasksAlpha,
  );
  const shownSubs = useShownSubtasks(subtasks, task.list_id, checklist);
  const closed = isClosed(task.status);
  // a {Category} prefix is a pure text label rendered as a chip
  const { category, text } = splitCategory(task.title);
  // cadence coloring reuses the manual color stripe; a manual color
  // wins, then the list's own color (manual tasks), then the cadence
  const cadColor = useAppStore((s) =>
    cadenceColor(s.config, cadenceKeyOf(task)),
  );
  const listColor = useAppStore((s) =>
    task.origin === "manual" && task.list_id !== null
      ? (s.lists.find((l) => l.id === task.list_id)?.color ?? null)
      : null,
  );
  // A dated list task is marked like the other Exact date tasks on its
  // DAY column. Inside its list the red signal is optional: the stripe
  // keeps the list color unless list_exact_stripe is on, and the date
  // chip color can be overridden (list_date_chip_color).
  const listExact = isListExact(task);
  const exactDay = listExactDate(task);
  const listExactStripe = useAppStore(
    (s) => s.config?.list_exact_stripe ?? false,
  );
  const listChipColor = useAppStore(
    (s) => themeColors(s.config)?.list_date_chip_color || "",
  );
  const exactStripeHere = listExact && (showList || listExactStripe);
  const stripe =
    task.color ??
    (exactStripeHere
      ? (cadColor ?? listColor)
      : (listColor ?? (listExact ? null : cadColor)));
  const ownStripe =
    stripe && !line?.all && stripe !== line?.color ? stripe : null;
  const dateChipColor =
    listExact && !showList ? listChipColor || cadColor : cadColor;
  // one hue per category (a list keeps the color of its own column)
  // unless the setting puts them all back on a single color. Both
  // selectors return a plain string, so memo still holds.
  const categoryHue = useAppStore((s) =>
    category ? categoryChipColor(category, s.lists, s.config, blockIndex) : null,
  );
  const listHue = useAppStore((s) =>
    listName ? categoryChipColor(listName, s.lists, s.config, blockIndex) : null,
  );
  // chips read at the size of the text they sit next to; 100% is
  // exactly the card's own text size (Settings > Task cards)
  const chipSize = useAppStore((s) => `${s.config?.chip_font_scale ?? 100}%`);
  // [SAT#1]-style marker for weekday-pinned recurring rules, and
  // [EVERYDAY] for rules firing every day
  const config = useAppStore((s) => s.config);
  // [DAILY]-style badge while the cadences share one Recurring section
  const badge = cadenceBadgeOf(config, task);
  const dowLabel = dowBesideBadge(
    (config?.cron_weekday_labels ?? true) ? task.dow_label : null,
    badge,
  );
  const dowColor = useAppStore((s) => themeColors(s.config)?.dow_label_color || "");
  // habit-tracker view of a recurring item: its completion rate, loud
  // once it falls below the rule's threshold
  const habitRate = useAppStore((s) =>
    (s.config?.habit_rate_display ?? "alert") !== "off" &&
    task.origin === "recurring" &&
    task.rule_key
      ? (s.habitRates[task.rule_key] ?? null)
      : null,
  );
  const rateAlertColor = useAppStore(
    (s) => themeColors(s.config)?.habit_rate_alert_color || "#c95e05",
  );
  const metricText = useMetricText(task);
  const rateAlertOnly = useAppStore(
    (s) => (s.config?.habit_rate_display ?? "alert") === "alert",
  );
  const dowOpacity = useAppStore((s) => (s.config?.dow_label_opacity ?? 60) / 100);
  const hairlines = useAppStore((s) => s.config?.row_hairlines ?? false);
  // a closed row fades everything but its status box, which keeps
  // showing the status at full strength
  const closedOpacity = useAppStore((s) =>
    closed ? (s.config?.closed_row_opacity ?? 50) / 100 : 1,
  );
  const showListChip = showList && listName && !(labelInHeader && !category);
  const showCategoryChip = category && !labelInHeader;

  const exactDate = task.origin === "scheduled" || task.origin === "birthday";
  const tooltip = [
    task.title,
    listName ? `List: ${listName}` : null,
    exactDate && task.origin_date
      ? `Scheduled for ${task.origin_date}`
      : null,
    task.overdue && !closed ? overdueLabel(task) : null,
    task.status !== "todo" && task.status !== "done"
      ? STATUS_LABEL[task.status]
      : null,
  ]
    .filter(Boolean)
    .join("\n");

  const multiline = titleLines > 1;

  const cycleStatus = () => {
    void updateTask(task.id, { status: nextStatus(task.status, checklist) });
    // hold the card in its current section for a moment so the next
    // checkbox click (or a fix of a misclick) is still possible
    holdStatus(task.id, task.status);
  };

  const openSubs = checklist
    ? shownSubs
    : subtasks.filter((s) => s.status !== "done");
  const doneSubs = checklist ? [] : subtasks.filter((s) => s.status === "done");
  const renderSub = (sub: Task) => (
            <div
              key={sub.id}
              className="group/sub flex items-start gap-1.5 border-b border-line/40 pb-1 text-xs"
            >
              <input
                type="checkbox"
                className="mt-0.5"
                style={{ accentColor: "var(--hex-done)" }}
                checked={sub.status === "done"}
                onChange={() => {
                  void updateTask(sub.id, {
                    status: sub.status === "done" ? "todo" : "done",
                  });
                  // a hidden-checked checklist keeps it a moment, like a task
                  if (checklist) holdStatus(sub.id, sub.status);
                }}
              />
              <span
                className={`flex-1 ${
                  isClosed(sub.status)
                    ? "text-content-muted line-through"
                    : sub.status === "postponed"
                      ? "text-warn"
                      : sub.status === "waiting"
                        ? "text-waiting"
                        : ""
                }`}
                title={
                  sub.status === "todo" ? undefined : STATUS_LABEL[sub.status]
                }
              >
                {sub.title}
              </span>
              {/* subtasks postpone too, same semantics as the task
                  dialog's arrow */}
              <button
                className={`shrink-0 text-base leading-none ${
                  sub.status === "postponed"
                    ? "text-warn"
                    : "text-content-muted opacity-0 hover:text-warn focus-visible:opacity-100 group-hover/sub:opacity-100"
                }`}
                title={
                  sub.status === "postponed" ? "Back to To Do" : "Postpone"
                }
                aria-label={
                  sub.status === "postponed" ? "Back to To Do" : "Postpone"
                }
                onClick={(e) => {
                  e.stopPropagation();
                  void updateTask(sub.id, {
                    status: sub.status === "postponed" ? "todo" : "postponed",
                  });
                }}
              >
                →
              </button>
              {/* a subtask that is no longer needed goes entirely
                  (undone from the toast, like a task) */}
              <button
                className="shrink-0 text-base leading-none text-content-muted opacity-0 hover:text-danger focus-visible:opacity-100 group-hover/sub:opacity-100"
                title="Delete subtask"
                aria-label={`Delete subtask ${sub.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  void useAppStore.getState().deleteTask(sub.id);
                }}
              >
                ×
              </button>
            </div>
  );

  // The priority and overdue marks sit in the title line, after the dates
  // and the [SAT#1] marker: square outline chips
  // the size of the status box, the icon the mark and the word kept for
  // screen readers. The priority one is a button that lifts the priority,
  // in every view, so the right-hand slot only ever pins one.
  const priorityMark = !overlay && task.priority;
  const hasMarks = Boolean(priorityMark) || (task.overdue && !closed);
  const marks = (
    <>
      {priorityMark && (
        <button
          className="mx-px inline-flex h-4 w-4 align-top mt-0.5 items-center justify-center rounded-sm border border-current bg-priority-plate text-priority"
          title="Remove priority"
          onClick={(e) => {
            e.stopPropagation();
            void updateTask(
              task.id,
              priorityPatch(task, false, useAppStore.getState().today),
            );
          }}
        >
          <Icon name="star" className="h-3 w-3" strokeWidth={2.2} />
          <span className="sr-only">Priority</span>
        </button>
      )}
      {task.overdue && !closed && (
        <span
          // missed more than once in a row, the chip widens for the xN
          className={`ml-1 mr-px inline-flex h-4 align-top mt-0.5 items-center justify-center rounded-sm border border-current bg-danger/15 text-danger ${
            overdueTimes(task) > 1 ? "gap-0.5 px-0.5" : "w-4"
          }`}
          title={overdueLabel(task)}
        >
          <Icon name="alarm" className="h-3 w-3 shrink-0" strokeWidth={2.2} />
          {overdueTimes(task) > 1 && (
            <span aria-hidden className="text-[0.6875rem] font-semibold leading-none">
              x{overdueTimes(task)}
            </span>
          )}
          <span className="sr-only">{overdueLabel(task)}</span>
        </span>
      )}
    </>
  );

  return (
    <div
      ref={passive ? undefined : setNodeRef}
      {...(passive ? {} : attributes)}
      {...(passive ? {} : listeners)}
      // a focused card opens on Enter, like a click on its title; Space
      // picks it up to move with the arrow keys (useTaskDnd's sensor)
      {...(passive
        ? {}
        : taskCardKeyboard(
            task.title,
            () => onOpen?.(task.id),
            listeners,
          ))}
      className={`group @container text-sm ${
        overlay
          ? // the drag overlay floats over the page, so it keeps a
            // frame and fill of its own
            "rounded-md border border-line bg-surface-alt shadow-lg"
          : // a plain list row, transparent: the column itself wears
            // the card fill, so rows and gaps share one work surface
            hairlines
            ? `${lastInCard ? "" : "border-b"} border-row-line ${lineAbove ? "border-t" : ""}`
            : ""
      } ${isDragging ? "opacity-30" : ""}`}
    >
      {/* with a multi-line title everything else hugs the first line
          instead of centering against the whole block */}
      <div
        className={`closed-dim flex gap-2 py-1 ${inCard ? "pr-2" : "px-2"} ${
          multiline ? "items-start" : "items-center"
        }`}
        style={{ "--closed-opacity": closedOpacity } as CSSProperties}
        title={tooltip}
      >
        {inCard ? (
          // the 8px gutter overlaps the gap by 4px, so the box lands 12px
          // in with a bar or without one
          <span
            aria-hidden
            className={`-mr-1 flex w-2 shrink-0 self-stretch ${
              multiline ? "items-start" : "items-center"
            } ${line ? "" : "pl-1"}`}
          >
            {ownStripe && (
              <span
                // relative: over the section line, not under it
                className={`relative block h-4 rounded-full ${line ? "w-[3px]" : "w-1"} ${multiline ? "mt-0.5" : ""}`}
                style={{ backgroundColor: readable(ownStripe, "mark") }}
              />
            )}
          </span>
        ) : (
          stripe && (
            <span
              className={`h-4 w-1 shrink-0 rounded-sm ${multiline ? "mt-0.5" : ""}`}
              style={{ backgroundColor: readable(stripe, "mark") }}
            />
          )
        )}
        <button
          className={`status-box flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
            multiline ? "mt-0.5" : ""
          } ${statusBoxClass(task.status)}`}
          style={statusBoxStyle(task.status)}
          title={`Status: ${STATUS_LABEL[task.status]} (click: ${STATUS_LABEL[nextStatus(task.status, checklist)]})`}
          aria-label={`Status: ${STATUS_LABEL[task.status]} (click: ${STATUS_LABEL[nextStatus(task.status, checklist)]})`}
          onClick={(e) => {
            e.stopPropagation();
            cycleStatus();
          }}
        >
          <StatusIcon status={task.status} />
        </button>
        {listExact && exactDay && !multiline && (
          // the same date label the scheduled/birthday cards wear, ahead
          // of the list chip - in the day column AND in the list column
          // the one chip that gives way in a narrow column: it cuts off
          // (the full date stays in the tooltip) instead of pushing the
          // Overdue mark and the hover actions past the card edge
          <span
            className={`min-w-0 overflow-hidden text-ellipsis whitespace-nowrap rounded px-1 font-medium ${
              dateChipColor ? "" : "bg-info/15 text-info"
            }`}
            style={{
              ...(dateChipColor ? tintStyle(dateChipColor) : {}),
              fontSize: chipSize,
            }}
            title={`Scheduled for ${exactDay}`}
          >
            {weekdayShort(exactDay!)} {exactDay}
          </span>
        )}
        {showListChip && (
          // the list IS the category for engine-generated tasks, so it
          // reads as loud as the {Category} chip
          <span
            className="shrink-0 rounded-sm px-1 font-semibold"
            style={{ ...tintStyle(listHue!), fontSize: chipSize }}
          >
            {listName}
          </span>
        )}
        {showCategoryChip && !multiline && (
          <span
            className="shrink-0 rounded-sm px-1 font-semibold"
            style={{ ...tintStyle(categoryHue!), fontSize: chipSize }}
            title={`Category: ${category}`}
          >
            {category}
          </span>
        )}
        {exactDate && task.origin_date && (
          // same color as the Exact date section plate these tasks
          // always live under
          <span
            className={`min-w-0 overflow-hidden text-ellipsis whitespace-nowrap rounded px-1 font-medium ${
              cadColor ? "" : "bg-info/15 text-info"
            }`}
            style={{
              ...(cadColor ? tintStyle(cadColor) : {}),
              fontSize: chipSize,
            }}
            title={`Scheduled for ${task.origin_date}`}
          >
            {weekdayShort(task.origin_date)} {task.origin_date}
          </span>
        )}
        <div
          // the floor keeps the hover actions from squeezing the title
          // to nothing in a narrow column (zero width is also where a
          // click stops reaching it)
          className={`min-w-12 flex-1 cursor-pointer leading-5 ${
            multiline ? "wrap-break-word" : "truncate"
          } ${closed ? "text-content-muted line-through" : ""}`}
          // multi-line titles clamp at the configured line count
          // instead of truncating on the first line
          style={multiline ? clampStyle(titleLines) : undefined}
          // the mouse path; the keyboard opens the card itself (Enter)
          role="presentation"
          onClick={() => onOpen?.(task.id)}
        >
          {/* on a wrapping title the chips flow inline with the text,
              so the second line wraps to the card edge instead of
              hanging indented by the chips' width */}
          {listExact && exactDay && multiline && (
            <span
              className={`inline-block rounded px-1 font-medium ${
                dateChipColor ? "" : "bg-info/15 text-info"
              }`}
              style={{
                ...(dateChipColor ? tintStyle(dateChipColor) : {}),
                fontSize: chipSize,
              }}
              title={`Scheduled for ${exactDay}`}
            >
              {weekdayShort(exactDay!)} {exactDay}
            </span>
          )}
          {listExact && exactDay && multiline && " "}
          {showCategoryChip && multiline && (
            <span
              className="inline-block rounded-sm px-1 font-semibold"
              style={{ ...tintStyle(categoryHue!), fontSize: chipSize }}
              title={`Category: ${category}`}
            >
              {category}
            </span>
          )}
          {showCategoryChip && multiline && " "}
          {badge && (
            <CadenceBadge cadence={badge} config={config} closed={closed} />
          )}
          {dowLabel && (
            // on a closed card the marker joins the struck-through muted
            // text instead of keeping its own bright color
            <span
              className="text-content-muted"
              // a picked color shows as picked; only the default muted
              // tone fades to dow_label_opacity
              style={
                dowColor && !closed
                  ? { color: readable(dowColor, "text") }
                  : { opacity: dowOpacity }
              }
              title="Weekday pinned by the rule's cron"
            >
              [<DowLabelText label={dowLabel} task={task} />]{" "}
            </span>
          )}
          {/* the marks come after the dates and the [SAT#1] marker, as on
              the phone: priority first, then overdue */}
          {marks}
          {hasMarks && " "}
          {/* its own element: the marks before it share the line, not the node */}
          <span>{text}</span>
        </div>
        <div
          className={`flex shrink-0 items-center gap-1.5 text-content-muted ${
            multiline ? "mt-0.5" : ""
          }`}
          style={{ fontSize: chipSize }}
        >
          {task.time && <span>{task.time}</span>}
          {habitRate && (habitRate.alert || !rateAlertOnly) && (
            <span
              className={`whitespace-nowrap rounded px-1 ${
                habitRate.alert ? "font-semibold" : "bg-line/40"
              }`}
              style={
                habitRate.alert ? tintStyle(rateAlertColor) : undefined
              }
              title={`Done ${habitRate.done} of the last ${habitRate.total}; alert below ${habitRate.threshold}%`}
            >
              Rate: {habitRate.rate}%
            </span>
          )}
          {metricText && (
            <span
              className="whitespace-nowrap rounded bg-line/40 px-1"
              title="Tracker value recorded for this day"
            >
              {metricText}
            </span>
          )}
          {subtasks.length > 0 && (
            // the counter is at most "99/99" (creation stops at 99), so
            // the arrow and the numbers sit in fixed slots and the
            // service buttons line up from row to row
            <button
              className="flex items-center gap-1 hover:text-content"
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((v) => !v);
              }}
            >
              <span className="w-2 text-center">{expanded ? "▾" : "▸"}</span>
              <span className="w-[5ch] text-right tabular-nums">
                {subtasks.filter((s) => s.status === "done").length}/
                {subtasks.length}
              </span>
            </button>
          )}
          {/* the per-task reset: a reusable set inside a list (Grocery:
              drinks, food) starts over without touching the rest. Always
              there with subtasks, so rows keep one layout. */}
          {!overlay && subtasks.length > 0 && (
            <button
              className={`flex ${ACTION_SLOT} hover:text-content`}
              title="Uncheck subtasks: start this task's set over"
              aria-label={`Uncheck the subtasks of ${task.title}`}
              onClick={(e) => {
                e.stopPropagation();
                void useAppStore.getState().uncheckSubtasks(task.id);
              }}
            >
              <Icon name="reset" className="h-3 w-3" />
            </button>
          )}
          {/* hover actions close the row; in a card wide enough they
              keep their room while unseen, so nothing shifts on hover */}
          {!overlay && !task.priority && (
            // a task with priority shows its mark in the title line, so
            // this slot only pins one
            <button
              className={`${ACTION_SLOT} ${HOVER_ACTION} text-base hover:text-priority`}
              title="Priority: pin to today's column"
              aria-label="Priority: pin to today's column"
              onClick={(e) => {
                e.stopPropagation();
                void updateTask(
                  task.id,
                  priorityPatch(task, true, useAppStore.getState().today),
                );
              }}
            >
              ☆
            </button>
          )}
          {!overlay && !closed && !checklist && (
            // "not done, dropped": off the plan without pretending it
            // was done - the review counts it as not done. The hold
            // keeps the card in place long enough to undo a misclick.
            <button
              className={`${HOVER_ACTION} ${ACTION_SLOT} text-base hover:text-content`}
              title="Not done, drop it"
              aria-label="Not done, drop it"
              onClick={(e) => {
                e.stopPropagation();
                void updateTask(task.id, { status: "dropped" });
                holdStatus(task.id, task.status);
              }}
            >
              ⊘
            </button>
          )}
          {!overlay && (
            // hard delete, gone from the database; a deleted generated
            // instance of a still-live rule regenerates on the next
            // engine run - the config file is where a rule dies
            <button
              className={`${HOVER_ACTION} ${ACTION_SLOT} text-base hover:text-danger`}
              title="Delete task"
              aria-label="Delete task"
              onClick={(e) => {
                e.stopPropagation();
                void useAppStore.getState().deleteTask(task.id);
              }}
            >
              ×
            </button>
          )}
        </div>
      </div>
      {expanded && (
        <div className="flex flex-col gap-1 border-t border-line px-2 py-1.5 pl-7">
          {openSubs.map(renderSub)}
          {doneSubs.length > 0 && (
            // the done ones fold into a plate that starts and ends where
            // the subtasks do, so the hierarchy holds
            <>
              <button
                type="button"
                className="flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-xs font-bold"
                style={DONE_SUB_PLATE}
                title={doneOpen ? "Fold the done subtasks" : "Show the done subtasks"}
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
              {doneOpen && doneSubs.map(renderSub)}
            </>
          )}
          {/* a subtask carries no list of its own; the parent's decides.
              Enter adds and keeps the field for the next one. */}
          <input
            value={subDraft}
            onChange={(e) => setSubDraft(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key !== "Enter") return;
              const title = subDraft.trim();
              if (!title) return;
              void useAppStore
                .getState()
                .createTask({ title, parent_task_id: task.id });
              setSubDraft("");
            }}
            placeholder="+ Add subtask"
            aria-label="New subtask"
            className="mt-0.5 w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-xs placeholder:text-content-muted hover:border-line focus:border-line"
          />
        </div>
      )}
    </div>
  );
}

// with targeted store merges, unchanged tasks keep their identity, so
// memo skips re-rendering the rest of the grid on a single-task change
export default memo(TaskCard);
