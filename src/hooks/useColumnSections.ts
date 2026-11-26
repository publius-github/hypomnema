import { useShallow } from "zustand/react/shallow";

import {
  categoryBlockIndex,
  categoryOf,
  compareListAlpha,
  compareTasks,
  cadenceColor,
  groupByCadence,
  groupByRecurring,
  LIST_GAP_STRIPES,
  sortClosedAlpha,
  splitDone,
} from "../lib/tasks";
import { themeColors } from "../lib/color";
import { useAppStore } from "../store";
import type { AppConfig, List, Task } from "../types";

/** One task in a column, with the separators the List view draws. */
export interface ColumnRow {
  task: Task;
  /** a category stripe before this row (a new {Category} block) */
  gapBefore: boolean;
  /** the row opens a block, so it also gets the hairline above */
  lineAbove: boolean;
  /** ordinal of its category block, for the alternating chip palette */
  blockIndex: number;
  /**
   * The category this row's block is named by, on the block's first
   * row (`category_headers` draws it once over the block); null on the
   * other rows, in sections without category blocks, and on rows with
   * no category.
   */
  header: string | null;
  /**
   * The header names no category: the uncategorized block of a
   * section that heads it (`blankHeader`), drawn muted
   */
  headerBlank: boolean;
  /** the row's category label, whether or not its block shows a header */
  label: string | null;
  /** the section groups its rows into category blocks */
  blocks: boolean;
}

/** One section of a column: a plate over its rows. */
export interface ColumnSection {
  /** cadence key, "priority", "rest", "postponed", "waiting", "done",
   *  "dropped" */
  key: string;
  /** plate label; null = the section has no plate (a list's backlog) */
  label: string | null;
  /** plate tint; null = the neutral plate */
  color: string | null;
  /** the priority plate wears the priority tone instead of a color */
  tone: "priority" | null;
  /** separator stripes before the section, 0 = none */
  stripes: number;
  rows: ColumnRow[];
}

export type SectionInput = Omit<ColumnSection, "rows"> & {
  tasks: Task[];
  /** category stripes inside the section (a day's closed ones have none) */
  gaps?: boolean;
  /** a Postponed / Done, waiting / Done / Dropped block */
  closed?: boolean;
  /** header of the block of rows without a category; none = no header */
  blankHeader?: string;
};

/**
 * Rows of every section in render order, with category stripes, block
 * hairlines and the column-wide block counter worked out - the one
 * place that decides where a List view break goes.
 */
export function layout(
  inputs: SectionInput[],
  labelOf: (task: Task) => string | null,
): ColumnSection[] {
  const shown = inputs.filter((s) => s.tasks.length > 0);
  const blockIndex = categoryBlockIndex(
    shown.flatMap((s) => s.tasks),
    labelOf,
  );
  return shown.map(({ tasks, gaps = true, closed = false, blankHeader, ...section }, i) => ({
    ...section,
    // the wide break opens the closed blocks once; between two of them
    // it is an ordinary section break
    stripes:
      closed && shown[i - 1]?.closed ? LIST_GAP_STRIPES.section : section.stripes,
    rows: tasks.map((task, i) => {
      const label = labelOf(task);
      const opens = i === 0 || label !== labelOf(tasks[i - 1]);
      const gapBefore = gaps && i > 0 && opens;
      const blank = label === null && blankHeader !== undefined;
      return {
        task,
        gapBefore,
        lineAbove: i === 0 || gapBefore,
        blockIndex: blockIndex.get(task.id) ?? 0,
        header: gaps && opens ? (blank ? blankHeader : label) : null,
        headerBlank: blank,
        label,
        blocks: gaps,
      };
    }),
  }));
}

/** Postponed / Done, waiting / Done / Dropped under `done_display: separate`. */
function closedSections(
  split: { postponed: Task[]; waiting: Task[]; done: Task[]; dropped: Task[] },
  config: AppConfig | null,
  labelOf: (task: Task) => string | null,
  gaps: boolean,
): SectionInput[] {
  const order = (items: Task[]) =>
    (config?.closed_sections_sort_alpha ?? true)
      ? sortClosedAlpha(items, labelOf)
      : items;
  const closed = (key: string, label: string, items: Task[], color = "") => ({
    key,
    label,
    color: color || null,
    tone: null,
    stripes: LIST_GAP_STRIPES.closed,
    tasks: order(items),
    gaps,
    closed: true,
  });
  return [
    closed("postponed", "Postponed", split.postponed, themeColors(config)?.postponed_plate_color),
    closed("waiting", "Done, waiting", split.waiting, themeColors(config)?.waiting_plate_color),
    closed("done", "Done", split.done, themeColors(config)?.done_plate_color),
    closed("dropped", "Not done, dropped", split.dropped, themeColors(config)?.dropped_plate_color),
  ];
}

/**
 * A day column's sections, shared by the desktop `DayColumn` and the
 * phone's `MobileDay`: the configured cadence sections (or, under
 * `day_sections: recurring`, Exact date / General / Recurring) over the day's
 * top-level tasks (future days without the dailies under
 * `daily_tasks_today_only`), then the closed sections, with the List
 * view's stripes - none before the first section, two between
 * sections, three before the first of Postponed / Done, waiting / Done /
 * Dropped and two between those.
 *
 * A task's "category" is its {X} title prefix, else its list's name
 * (engine-generated tasks carry their category as a list).
 */
export function useDaySections(date: string): ColumnSection[] {
  const config = useAppStore((s) => s.config);
  const today = useAppStore((s) => s.today);
  const lists = useAppStore((s) => s.lists);
  const hold = useAppStore(useShallow((s) => s.statusHold));
  const hideDailies = (config?.daily_tasks_today_only ?? false) && date > today;
  // shallow-compared filtered selection: targeted store merges keep
  // unchanged task identities, so a change on another day does not
  // re-render this one
  const dayTasks = useAppStore(
    useShallow((s) =>
      s.tasks.filter(
        (t) =>
          t.scheduled_date === date &&
          t.parent_task_id === null &&
          !(hideDailies && t.cadence === "daily"),
      ),
    ),
  );
  const labelOf = (t: Task) =>
    categoryOf(t.title) ??
    (t.list_id !== null
      ? (lists.find((l) => l.id === t.list_id)?.name ?? null)
      : null);
  const split = splitDone(
    dayTasks,
    config?.done_display ?? "inline",
    new Map(hold.map((h) => [h.id, h.status])),
  );
  const group =
    config?.day_sections === "recurring" ? groupByRecurring : groupByCadence;
  const groups = group(
    split.active,
    config?.cadence_group_order,
    labelOf,
  );
  return layout(
    [
      ...groups.map((g, i) => ({
        key: g.key,
        label: g.label,
        color: cadenceColor(config, g.key),
        tone: null,
        stripes: i > 0 ? LIST_GAP_STRIPES.section : 0,
        tasks: g.tasks,
        // the merged Recurring section reads as category blocks only, so
        // its uncategorized one is named too instead of looking unlabeled
        ...(g.key === "recurring" ? { blankHeader: "No category" } : {}),
      })),
      // the day column's closed blocks run without category stripes
      ...closedSections(split, config, labelOf, false),
    ],
    labelOf,
  );
}

/**
 * A list column's sections, shared by the desktop `ListColumn` and the
 * phone's `MobileLists`: Priority, the backlog (no plate; the one
 * section a drag or Up/Down reorders), then the closed sections. The
 * backlog holds unscheduled tasks and manual tasks whatever their date
 * (a starred one included); a generated task that already has its day
 * lives on that day, starred or not. `lists_sort_alpha` puts the dated tasks first, by date,
 * and the rest by title (`compareListAlpha`).
 * No list (a phone screen with none open) gives no sections.
 */
export function useListSections(list: List | null): ColumnSection[] {
  const config = useAppStore((s) => s.config);
  const hold = useAppStore(useShallow((s) => s.statusHold));
  const listTasks = useAppStore(useShallow((s) => columnTasks(s.tasks, list)));
  // a checklist can hide what is already ticked ("what is left to
  // pack"); a row ticked a moment ago stays through its status hold
  const hideChecked = useAppStore(
    (s) =>
      list !== null &&
      list.kind === "checklist" &&
      s.hideChecked.includes(list.id),
  );
  const held = new Map(hold.map((h) => [h.id, h.status]));
  const visible = hideChecked
    ? listTasks.filter((t) => (held.get(t.id) ?? t.status) !== "done")
    : listTasks;
  const alpha = config?.lists_sort_alpha ?? false;
  const sorted = [...visible].sort(alpha ? compareListAlpha : compareTasks);
  // a checklist is not a queue: ticked items get no Done plate, they
  // sink to the end of the list (a row ticked a moment ago waits out
  // its status hold first) and stay there, ticked
  const isChecklist = list?.kind === "checklist";
  const split = splitDone(
    isChecklist ? sinkDone(sorted, held) : sorted,
    isChecklist ? "inline" : (config?.done_display ?? "inline"),
    held,
  );
  // inside a list the list is the column itself: only the {X} prefix
  // makes a category
  const labelOf = (t: Task) => categoryOf(t.title);
  const isDone = (t: Task) => (held.get(t.id) ?? t.status) === "done";
  const prioritized = split.active.filter(
    (t) => t.priority && !(isChecklist && isDone(t)),
  );
  return layout(
    [
      {
        key: "priority",
        label: "Priority",
        color: null,
        tone: "priority",
        stripes: 0,
        tasks: prioritized,
      },
      {
        key: "rest",
        label: null,
        color: null,
        tone: null,
        stripes: prioritized.length > 0 ? LIST_GAP_STRIPES.section : 0,
        tasks: split.active.filter((t) => !prioritized.includes(t)),
      },
      ...closedSections(split, config, labelOf, true),
    ],
    labelOf,
  );
}

/** Ticked items after the open ones, each group keeping its order. */
function sinkDone(
  tasks: Task[],
  held: ReadonlyMap<number, Task["status"]>,
): Task[] {
  const isDone = (t: Task) => (held.get(t.id) ?? t.status) === "done";
  return [...tasks.filter((t) => !isDone(t)), ...tasks.filter(isDone)];
}

/** The top-level tasks a list column shows: unscheduled ones and manual
 *  tasks whatever their date (a starred manual task is one of those; a
 *  starred generated task stays on its day). */
function columnTasks(tasks: Task[], list: List | null): Task[] {
  if (list === null) return [];
  return tasks.filter(
    (t) =>
      t.list_id === list.id &&
      (t.scheduled_date === null || t.origin === "manual") &&
      t.parent_task_id === null,
  );
}

/** How far a checklist is ticked off. */
export interface ChecklistProgress {
  done: number;
  /** the column's items, a dropped one not counted */
  total: number;
}

/** Ticked / all items of a checklist's column (top level: a category
 *  counts once, its sub-items show their own n/m on its card). */
export function checklistProgress(
  tasks: Task[],
  list: List | null,
): ChecklistProgress {
  const items = columnTasks(tasks, list).filter((t) => t.status !== "dropped");
  return {
    done: items.filter((t) => t.status === "done").length,
    total: items.length,
  };
}

export function useChecklistProgress(list: List | null): ChecklistProgress {
  return useAppStore(useShallow((s) => checklistProgress(s.tasks, list)));
}

/**
 * A task's subtasks as its card shows them: in a checklist with its ticked
 * items hidden (`hideChecked`), the ticked subtasks go too, as the ticked
 * tasks do - what is left to pack includes what is left inside an item. A
 * subtask ticked a moment ago stays through its status hold, so a
 * misclick can still be taken back.
 */
export function useShownSubtasks(
  subtasks: Task[],
  listId: number | null,
  checklist: boolean,
): Task[] {
  const hide = useAppStore(
    (s) => checklist && listId !== null && s.hideChecked.includes(listId),
  );
  const hold = useAppStore(useShallow((s) => s.statusHold));
  return hide ? untickedSubtasks(subtasks, hold) : subtasks;
}

/** `useShownSubtasks`'s filter: the unticked ones, and the held. */
export function untickedSubtasks(
  subtasks: Task[],
  hold: { id: number; status: Task["status"] }[],
): Task[] {
  const held = new Map(hold.map((h) => [h.id, h.status]));
  return subtasks.filter((t) => (held.get(t.id) ?? t.status) !== "done");
}
