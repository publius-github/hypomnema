import type { CSSProperties } from "react";
import type {
  AppConfig,
  List,
  ListGroup,
  ScheduleBlock,
  Task,
  TaskPatch,
  TaskStatus,
} from "../types";
import { readable, themeColors } from "./color";

/**
 * Cut a wrapping text off after `lines` lines. The webview is Chromium,
 * so the -webkit-line-clamp box is the reliable way to do it with a
 * runtime line count (Tailwind's line-clamp-N needs a literal).
 */
export function clampStyle(lines: number): CSSProperties {
  return {
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: lines,
    overflow: "hidden",
  };
}

// The checkbox cycles todo -> done -> postponed -> waiting -> todo:
// postponing is one extra click on a just-completed task (the done-hold
// delay keeps it in place long enough to make that click), "done but
// waiting" one more. Dropped is never a click away - it is chosen on
// purpose (the card's drop button, the dialog, the review) - and a click
// on a dropped task brings it back to todo. Checklist lists have no
// postponed state - their checkbox is a plain todo <-> done toggle (a
// leftover row in any other state cycles back to todo).
export const STATUS_CYCLE: Record<TaskStatus, TaskStatus> = {
  todo: "done",
  done: "postponed",
  postponed: "waiting",
  waiting: "todo",
  dropped: "todo",
};

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "To Do",
  done: "Done",
  postponed: "Postponed",
  waiting: "Done, waiting",
  dropped: "Not done, dropped",
};

/** One-character status marks for the text rows (Calendar, Review). */
export const STATUS_GLYPH: Record<TaskStatus, string> = {
  todo: "○",
  done: "✓",
  postponed: "→",
  waiting: "◷",
  dropped: "✕",
};

/** Text color of those marks; done takes --hex-done inline. */
export const STATUS_GLYPH_CLASS: Record<TaskStatus, string> = {
  todo: "text-content-muted",
  done: "",
  postponed: "text-warn",
  waiting: "text-waiting",
  dropped: "text-dropped",
};

/**
 * Done or dropped: nothing is left to act on. Closed tasks are struck
 * through and never overdue; only done counts as a completion.
 */
export function isClosed(status: TaskStatus): boolean {
  return status === "done" || status === "dropped";
}

/**
 * How many firings in a row an overdue task stands for: itself and the
 * missed ones before it, which the engine closed as dropped. Its overdue
 * mark says xN from two up.
 */
export function overdueTimes(task: Task): number {
  return task.overdue && !isClosed(task.status) ? task.missed + 1 : 0;
}

/** The overdue mark in words, for tooltips and screen readers. */
export function overdueLabel(task: Task): string {
  const times = overdueTimes(task);
  return times > 1 ? `Overdue, missed ${times} times in a row` : "Overdue";
}

export function nextStatus(status: TaskStatus, checklist = false): TaskStatus {
  if (checklist) return status === "todo" ? "done" : "todo";
  return STATUS_CYCLE[status];
}

export function todayISO(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** ISO date of a calendar cell; `month` is 0-based like `Date`'s. */
export function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function addDaysISO(dateISO: string, days: number): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  const date = new Date(y, m - 1, d + days);
  return todayISO(date);
}

/**
 * Where a Review "next week" push lands: Monday of the week after the
 * reviewed one - deterministic regardless of the weekday the review
 * happens on - but never in the past: reviewing an old week clamps to
 * tomorrow. ISO strings compare lexicographically.
 */
export function nextWeekTarget(weekStart: string, today: string): string {
  const nextMonday = addDaysISO(weekStart, 7);
  const tomorrow = addDaysISO(today, 1);
  return nextMonday >= tomorrow ? nextMonday : tomorrow;
}

/** Whole days from one ISO date to another (negative = past). */
export function daysBetweenISO(from: string, to: string): number {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  return Math.round(
    (Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000,
  );
}

/** Rolling window: today + N-1 following days. */
export function gridDates(start: string, columns: number): string[] {
  return Array.from({ length: columns }, (_, i) => addDaysISO(start, i));
}

export function dayLabel(dateISO: string, today: string): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  const weekday = new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "long",
  });
  return dateISO === today
    ? `${weekday} ${dateISO} [Today]`
    : `${weekday} ${dateISO}`;
}

/**
 * A "{Category} rest" title splits into a category label (rendered as a
 * chip) and the visible text. A category is pure text on the task - it
 * has nothing to do with lists.
 */
export function splitCategory(title: string): {
  category: string | null;
  text: string;
} {
  const match = title.match(/^\{([^}]+)\}\s*(.*)$/s);
  if (match && match[1].trim() && match[2].trim()) {
    return { category: match[1].trim(), text: match[2].trim() };
  }
  return { category: null, text: title };
}

/**
 * Starring a task pins it to today's column while a manual list task
 * KEEPS showing in its list (one row shown in two places, so closing it
 * anywhere closes it everywhere); un-starring a manual list task makes
 * it list-only again. A generated task (recurring, scheduled) has its
 * day and is never pulled into a list by a star. Priority tasks are exempt from the overdue mark (engine side).
 */
export function priorityPatch(
  task: Task,
  on: boolean,
  today: string,
): TaskPatch {
  if (on) {
    return {
      priority: true,
      ...(task.scheduled_date ? {} : { scheduled_date: today }),
    };
  }
  return {
    priority: false,
    // back to the day it was planned for, if it had one (origin_date
    // keeps it; a star on an undated task never sets it)
    ...(task.list_id !== null && task.origin === "manual"
      ? { scheduled_date: task.origin_date }
      : {}),
  };
}

/** Short weekday of an ISO date, for exact-date chips ("Sat"). */
export function weekdayShort(dateISO: string): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "short",
  });
}

/**
 * A weekday marker split around the day its task fired on, so that day
 * can be set in bold: "MON,SAT" fired on a Saturday gives "MON," then
 * "SAT" as the hit. Only a list of days gets a hit - a single day or a
 * range (MON-FRI) says nothing more with one of its days stressed, and
 * EVERYDAY has none to stress.
 */
export function dowLabelParts(
  label: string,
  firedOn: string | null,
): { text: string; hit: boolean }[] {
  if (!firedOn || !label.includes(",")) return [{ text: label, hit: false }];
  const day = weekdayShort(firedOn).toUpperCase();
  return label.split(/(,)/).map((token) => ({
    text: token,
    // "SAT#1" fires on a Saturday too
    hit: token.split("#")[0] === day,
  }));
}

export interface CadenceGroup {
  key: string;
  label: string;
  tasks: Task[];
}

export const CADENCE_GROUP_LABELS: Record<string, string> = {
  exact: "Exact date",
  general: "General",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
};

export const DEFAULT_CADENCE_ORDER = Object.keys(CADENCE_GROUP_LABELS);

const CADENCE_KEYS = new Set(["daily", "weekly", "monthly", "yearly"]);

/** The configured section order with junk dropped and missing keys
 *  appended in default position, as the Rust side sanitizes it. */
function cadenceSequence(order: string[]): string[] {
  return [
    ...order.filter(
      (key, i) => key in CADENCE_GROUP_LABELS && order.indexOf(key) === i,
    ),
    ...DEFAULT_CADENCE_ORDER.filter((key) => !order.includes(key)),
  ];
}

/**
 * Tasks of one day column, grouped into sections: exact-date items
 * (scheduled events and birthdays), General (manual one-offs, priority
 * pins, anything without a rule cadence), then the rule cadences. The
 * section order is user-configurable (Settings > Columns) and
 * arrives via `order`; unknown names are dropped and missing ones are
 * appended in default position, mirroring the Rust-side sanitizing.
 */
export function groupByCadence(
  tasks: Task[],
  order: string[] = DEFAULT_CADENCE_ORDER,
  // "category" of a task for block grouping inside a section; defaults
  // to the {X} title prefix, the day columns also fall back to the
  // task's list name (engine-generated tasks carry theirs as a list)
  labelOf: (task: Task) => string | null = (t) =>
    splitCategory(t.title).category,
): CadenceGroup[] {
  const buckets = new Map<string, Task[]>();
  for (const task of tasks) {
    const cadKey = cadenceKeyOf(task);
    const key =
      cadKey === "exact"
        ? "exact"
        : cadKey && CADENCE_KEYS.has(cadKey)
          ? cadKey
          : "general";
    const bucket = buckets.get(key);
    if (bucket) bucket.push(task);
    else buckets.set(key, [task]);
  }
  return cadenceSequence(order)
    .filter((key) => buckets.has(key))
    .map((key) => ({
      key,
      label: CADENCE_GROUP_LABELS[key],
      // category blocks stick together alphabetically (uncategorized
      // tasks first), so the day column can render a gap between them
      tasks: buckets.get(key)!.sort((a, b) => {
        const ca = labelOf(a) ?? "";
        const cb = labelOf(b) ?? "";
        if (ca !== cb) return ca < cb ? -1 : 1;
        return compareTasks(a, b);
      }),
    }));
}

/** Rank of the recurring cadences inside a Recurring section. */
const RECURRING_RANK: Record<string, number> = {
  daily: 0,
  weekly: 1,
  monthly: 2,
  yearly: 3,
};

/**
 * The recurring cadence of a task ("daily" ... "yearly"), or null for
 * exact-date and General ones: what its `[DAILY]` badge says.
 */
export function recurringCadenceOf(task: Task): string | null {
  const key = cadenceKeyOf(task);
  return key && CADENCE_KEYS.has(key) ? key : null;
}

/**
 * `day_sections: recurring`: Exact date, General and one Recurring
 * section holding every rule cadence, ordered by category block
 * (uncategorized first, then alphabetically) and inside a block by
 * cadence - daily, weekly, monthly, yearly - then column order. The
 * Recurring section stands where the first rule cadence stands in
 * `order`.
 */
export function groupByRecurring(
  tasks: Task[],
  order: string[] = DEFAULT_CADENCE_ORDER,
  labelOf: (task: Task) => string | null = (t) =>
    splitCategory(t.title).category,
): CadenceGroup[] {
  const sections = groupByCadence(tasks, order, labelOf);
  const recurring = sections.filter((g) => CADENCE_KEYS.has(g.key));
  if (recurring.length === 0) return sections;
  const rank = (t: Task) => RECURRING_RANK[recurringCadenceOf(t) ?? ""] ?? 4;
  const merged: CadenceGroup = {
    key: "recurring",
    label: "Recurring",
    tasks: recurring
      .flatMap((g) => g.tasks)
      .sort((a, b) => {
        const ca = labelOf(a) ?? "";
        const cb = labelOf(b) ?? "";
        if (ca !== cb) return ca < cb ? -1 : 1;
        return rank(a) - rank(b) || compareTasks(a, b);
      }),
  };
  // the sections come in `order`; the merged one takes the slot of the
  // first rule cadence there, present on this day or not
  const sequence = cadenceSequence(order);
  const slot = (key: string) =>
    CADENCE_KEYS.has(key) || key === "recurring"
      ? sequence.findIndex((k) => CADENCE_KEYS.has(k))
      : sequence.indexOf(key);
  return [...sections.filter((g) => !CADENCE_KEYS.has(g.key)), merged].sort(
    (a, b) => slot(a.key) - slot(b.key),
  );
}

/** Category label of a task title, for grouping ({X} prefix). */
export function categoryOf(title: string): string | null {
  return splitCategory(title).category;
}

/**
 * The cadence-palette key of a task: exact-date tasks (scheduled events
 * and birthdays) share one color, recurring tasks take their cadence.
 */
export function cadenceKeyOf(task: Task): string | null {
  if (task.origin === "scheduled" || task.origin === "birthday") {
    return "exact";
  }
  // a dated manual list task behaves like a one-off event (Exact date
  // section, exact-date color); priority pins stay General - their
  // today-date is an artifact of starring
  if (isListExact(task)) return "exact";
  return task.cadence;
}

/** The day a dated list task was planned for: origin_date survives the
 *  overdue carry-over, scheduled_date moves with it. */
export function listExactDate(task: Task): string | null {
  return task.origin_date ?? task.scheduled_date;
}

/** A manual list task pinned to a concrete date (not via priority). */
export function isListExact(task: Task): boolean {
  return (
    task.origin === "manual" &&
    task.list_id !== null &&
    task.scheduled_date !== null &&
    !task.priority
  );
}

/**
 * The configured color for a cadence-palette key (card stripes, section
 * plates, exact-date chips); null when cadence coloring is off or the
 * key has no color ("general").
 */
export function cadenceColor(
  config: AppConfig | null,
  key: string | null,
): string | null {
  if (!config?.cadence_colors) return null;
  return cadenceHex(config, key);
}

/** The scheme's color for a cadence-palette key, whatever the
 *  `cadence_colors` switch says (the badges have their own). */
export function cadenceHex(
  config: AppConfig | null,
  key: string | null,
): string | null {
  if (!config || !key) return null;
  const colors = themeColors(config);
  switch (key) {
    case "exact":
      return colors.cadence_color_exact;
    case "general":
      // optional: empty keeps the neutral plate style
      return colors.cadence_color_general || null;
    case "daily":
      return colors.cadence_color_daily;
    case "weekly":
      return colors.cadence_color_weekly;
    case "monthly":
      return colors.cadence_color_monthly;
    case "yearly":
      return colors.cadence_color_yearly;
    default:
      return null;
  }
}

/**
 * Hues a category chip can take in `varied` mode: twelve hues 30 degrees
 * apart in OKLCH, each at the lightness that reads best on both the dark
 * and the light panels (about 3.7:1 on either), so one palette serves
 * both themes. Ordered to jump around the wheel.
 */
export const CATEGORY_PALETTE = [
  "#4c78e3",
  "#19902d",
  "#c16403",
  "#8b68db",
  "#ce4f89",
  "#038d75",
  "#d64f4c",
  "#0086ba",
  "#798307",
  "#b459bb",
  "#9e7704",
  "#058a95",
];

/** FNV-1a 32, the same stable hash the Rust side uses for rule keys. */
function hash32(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/**
 * Chip color of a category label, per `category_color_mode`:
 *
 * - `single` - every category shares `category_color`.
 * - `varied` - a list of that name keeps the color it already wears on
 *   its column, anything else takes a palette hue hashed from its own
 *   text, so a category looks the same wherever it appears and does not
 *   change when its neighbours come and go.
 * - `alternate` - the two picked colors, chosen by `blockIndex`: the
 *   ordinal of the category block inside the column, counted straight
 *   through the cadence sections (see `categoryBlockIndex`). Without an
 *   index - a lone chip with no column around it - the first color.
 */
export function categoryChipColor(
  name: string,
  lists: List[],
  config: AppConfig | null,
  blockIndex?: number,
): string {
  const mode = config?.category_color_mode ?? "alternate";
  if (mode === "alternate") {
    const a = themeColors(config)?.category_color_a || "#5a8a05";
    const b = themeColors(config)?.category_color_b || "#c95e05";
    return (blockIndex ?? 0) % 2 === 0 ? a : b;
  }
  if (mode !== "varied") return themeColors(config)?.category_color || "#6b7f98";
  const list = lists.find((l) => l.name === name && l.color);
  if (list?.color) return list.color;
  const palette =
    (config?.category_avoid_cadence_colors ?? true)
      ? chipPalette(config)
      : CATEGORY_PALETTE;
  return palette[hash32(name) % palette.length];
}

/** Hue (0..360) and saturation (0..1) of a #rrggbb color, or null. */
function hueSat(hex: string): { hue: number; sat: number } | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(
    (v) => v / 255,
  );
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return { hue: 0, sat: 0 };
  const hue =
    max === r
      ? ((g - b) / d + 6) % 6
      : max === g
        ? (b - r) / d + 2
        : (r - g) / d + 4;
  const l = (max + min) / 2;
  return { hue: hue * 60, sat: d / (1 - Math.abs(2 * l - 1)) };
}

/** Palette hues closer than this to a cadence color count as "the same". */
const CADENCE_HUE_MARGIN = 20;

/**
 * CATEGORY_PALETTE minus the hues the cadence sections already wear:
 * a chip of the same hue as the Weekly or Monthly plate above it reads
 * as noise rather than as a separate label. Greyish cadence colors
 * claim no hue. Falls
 * back to the whole palette should the cadence colors cover it all.
 */
function chipPalette(config: AppConfig | null): string[] {
  if (!config?.cadence_colors) return CATEGORY_PALETTE;
  const colors = themeColors(config);
  const taken = [
    colors.cadence_color_general,
    colors.cadence_color_daily,
    colors.cadence_color_weekly,
    colors.cadence_color_monthly,
    colors.cadence_color_yearly,
    colors.cadence_color_exact,
  ]
    .map((c) => (c ? hueSat(c) : null))
    .filter((hs): hs is { hue: number; sat: number } => !!hs && hs.sat > 0.25)
    .map((hs) => hs.hue);
  const free = CATEGORY_PALETTE.filter((color) => {
    const hue = hueSat(color)!.hue;
    return taken.every((t) => {
      const diff = Math.abs(hue - t);
      return Math.min(diff, 360 - diff) >= CADENCE_HUE_MARGIN;
    });
  });
  return free.length > 0 ? free : CATEGORY_PALETTE;
}

/**
 * Ordinal of each task's category block within one column, counted over
 * the cards in the order they are rendered: the counter only advances
 * where the category changes, and it never restarts at a section
 * boundary - the point of the alternating palette is a stripe that runs
 * down the whole column, across Daily/Weekly/Monthly and on into
 * Postponed and Done. Uncategorized cards take the current index
 * without advancing it; they show no chip anyway.
 */
export function categoryBlockIndex(
  tasksInRenderOrder: Task[],
  labelOf: (task: Task) => string | null,
): Map<number, number> {
  const index = new Map<number, number>();
  let current = 0;
  let previous: string | null = null;
  for (const task of tasksInRenderOrder) {
    const label = labelOf(task);
    if (label !== null) {
      if (previous !== null && label !== previous) current += 1;
      previous = label;
    }
    index.set(task.id, current);
  }
  return index;
}

/** Inline style of a colored chip/plate: colored text on a soft tint. */
export function tintStyle(color: string): {
  color: string;
  backgroundColor: string;
} {
  const shown = readable(color, "tint");
  return { color: shown, backgroundColor: `${shown}26` };
}

/**
 * Size of a section plate in the day and list columns: the whole plate
 * - its label (the task text size, 14px) and the 2px padding either
 * side - grows by `list_view_plate_scale` %, so the text stays in proportion to the
 * plate instead of a small label floating in a tall bar. In rem, so the
 * base font size scales the plates along with the rest of the text.
 */
export function listViewPlateStyle(config: AppConfig | null): {
  fontSize: string;
  paddingTop: string;
  paddingBottom: string;
} {
  const scale = (config?.list_view_plate_scale ?? 100) / 100;
  return {
    fontSize: `${0.875 * scale}rem`,
    paddingTop: `${0.125 * scale}rem`,
    paddingBottom: `${0.125 * scale}rem`,
  };
}

/**
 * Height of one separator stripe between list rows, px - `list_gap_stripe`
 * % of a single-line row (text-sm line + py-1 padding, 1.75rem, plus its
 * 1px hairline), so the stripes follow `ui_font_size` like the rows do.
 * Category breaks take one stripe, sections two, the break into the
 * closed blocks (Postponed / Done, waiting / Done / Dropped) three - and
 * two between those blocks (`LIST_GAP_STRIPES`).
 */
export function listGapStripe(config: AppConfig | null): number {
  const row = (config?.ui_font_size ?? 16) * 1.75 + 1;
  return Math.round((row * (config?.list_gap_stripe ?? 60)) / 100);
}

/** Stripes per kind of list-view break, see `listGapStripe`. */
export const LIST_GAP_STRIPES = { category: 1, section: 2, closed: 3 } as const;

/** Monday of the ISO week holding the given date. */
export function mondayOf(date: string): string {
  const d = new Date(`${date}T12:00:00`);
  return addDaysISO(date, -((d.getDay() + 6) % 7));
}

/**
 * Subtask order: optionally closed-last, then optionally by title
 * (timed subtasks still lead, a {Category} prefix counts as text, as in
 * an alphabetical list), then the regular comparator.
 */
export function sortSubtasks(
  subtasks: Task[],
  doneLast: boolean,
  alpha = false,
): Task[] {
  return [...subtasks].sort((a, b) => {
    if (doneLast && isClosed(a.status) !== isClosed(b.status)) {
      return isClosed(a.status) ? 1 : -1;
    }
    if (alpha) {
      if ((a.time === null) !== (b.time === null))
        return a.time === null ? 1 : -1;
      const byTitle = a.title.localeCompare(b.title, undefined, {
        sensitivity: "base",
        numeric: true,
      });
      if (byTitle !== 0) return byTitle;
    }
    return compareTasks(a, b);
  });
}

/**
 * The list columns a lists view shows, in display order: auto lists
 * ({List} prefixes, Birthdays) appear only when something unscheduled
 * (or a priority-pinned manual task) lives in them; favorites always lead; the rest
 * keep creation order, or go alphabetical when `alpha` is on.
 */
/**
 * A list or group named with a leading "~" sinks to the bottom of the
 * list panel, its index and the phone's list screen, under every other
 * one, whatever the sort - the one way to park something last, since
 * the alphabet puts every other symbol first. Favorites still lead.
 */
export function sinksInPanel(name: string): boolean {
  return name.trimStart().startsWith("~");
}

/** The phone's group order, the panel's rules for groups alone. */
export function orderGroups(groups: ListGroup[], alpha: boolean): ListGroup[] {
  return [...groups].sort((a, b) => {
    const sinkA = sinksInPanel(a.name);
    if (sinkA !== sinksInPanel(b.name)) return sinkA ? 1 : -1;
    if (alpha) {
      const byName = a.name.localeCompare(b.name, undefined, {
        sensitivity: "base",
        numeric: true,
      });
      if (byName !== 0) return byName;
    }
    return a.sort_order - b.sort_order || a.id - b.id;
  });
}

export function orderLists(
  lists: List[],
  tasks: Task[],
  alpha: boolean,
): List[] {
  return lists
    .filter(
      (list) =>
        !list.auto ||
        tasks.some(
          (t) =>
            t.list_id === list.id &&
            (!t.scheduled_date || (t.priority && t.origin === "manual")) &&
            t.parent_task_id === null,
        ),
    )
    .sort((a, b) => {
      if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
      const sinkA = sinksInPanel(a.name);
      if (sinkA !== sinksInPanel(b.name)) return sinkA ? 1 : -1;
      if (alpha) {
        const byName = a.name.localeCompare(b.name, undefined, {
          sensitivity: "base",
          numeric: true,
        });
        if (byName !== 0) return byName;
      }
      return a.sort_order - b.sort_order || a.id - b.id;
    });
}

/** One slot of the list panel: an ungrouped list, or a whole group. */
export type PanelItem =
  | { type: "list"; list: List }
  | { type: "group"; group: ListGroup };

/**
 * The list panel's content: ungrouped lists (ordered like orderLists)
 * with the groups slotted in among the non-favorites - a grouped list
 * shows up only inside its group's drill-in, never as its own column.
 *
 * `flat` is the other half of `lists_group_display`: every list gets its
 * own column, grouped or not, and the groups themselves take no slot -
 * the membership shows as a chip on the column instead. Someone with two
 * lists per group wants to see all of them at once; someone with twenty
 * wants the folder. Same data, and only the panel changes.
 */
export function orderPanel(
  lists: List[],
  groups: ListGroup[],
  tasks: Task[],
  alpha: boolean,
  flat = false,
): PanelItem[] {
  if (flat) {
    return orderLists(lists, tasks, alpha).map((list) => ({
      type: "list" as const,
      list,
    }));
  }
  const items: PanelItem[] = [
    ...orderLists(
      lists.filter((l) => l.group_id === null),
      tasks,
      alpha,
    ).map((list) => ({ type: "list" as const, list })),
    ...groups.map((group) => ({ type: "group" as const, group })),
  ];
  // one comparator over both shapes, mirroring orderLists' ordering;
  // groups have no favorite flag, so they sort with the regular lists
  const key = (item: PanelItem) =>
    item.type === "list"
      ? {
          favorite: item.list.favorite,
          name: item.list.name,
          sort: item.list.sort_order,
          id: item.list.id,
        }
      : {
          favorite: false,
          name: item.group.name,
          sort: item.group.sort_order,
          id: item.group.id,
        };
  return items.sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    if (ka.favorite !== kb.favorite) return ka.favorite ? -1 : 1;
    const sinkA = sinksInPanel(ka.name);
    if (sinkA !== sinksInPanel(kb.name)) return sinkA ? 1 : -1;
    if (alpha) {
      const byName = ka.name.localeCompare(kb.name, undefined, {
        sensitivity: "base",
        numeric: true,
      });
      if (byName !== 0) return byName;
    }
    return ka.sort - kb.sort || ka.id - kb.id;
  });
}

/**
 * What a panel of one kind of list shows - Lists and the dashboard
 * todo lists, Checklists the checklists: the lists of that kind, and
 * the groups holding one of them. An empty group shows on both, so the
 * page it was made on still offers it to be filled.
 */
export function scopePanel(
  lists: List[],
  groups: ListGroup[],
  kind: List["kind"],
): { lists: List[]; groups: ListGroup[] } {
  const scoped = lists.filter((l) => l.kind === kind);
  return {
    lists: scoped,
    groups: groups.filter(
      (g) =>
        scoped.some((l) => l.group_id === g.id) ||
        !lists.some((l) => l.group_id === g.id),
    ),
  };
}

/** One row of the All-lists index beside a list panel. */
export type IndexRow =
  | { type: "list"; list: List; nested: boolean }
  | { type: "group"; group: ListGroup };

/**
 * The All-lists index. Folded mirrors the panel one-to-one - the same
 * slots in the same order, a group being one row.
 *
 * Flat spreads every list into its own column, which leaves the index
 * as the only place that still says which lists share a group: it keeps
 * the folded ordering and hangs each group's members, indented, under
 * the group's own row. The grid stays in flat order - the index is a
 * directory, and every row jumps to its target anyway.
 */
export function indexRows(
  lists: List[],
  groups: ListGroup[],
  tasks: Task[],
  alpha: boolean,
  flat: boolean,
): IndexRow[] {
  const rows: IndexRow[] = [];
  for (const item of orderPanel(lists, groups, tasks, alpha, false)) {
    if (item.type === "list") {
      rows.push({ type: "list", list: item.list, nested: false });
      continue;
    }
    rows.push(item);
    if (!flat) continue;
    for (const list of orderLists(
      lists.filter((l) => l.group_id === item.group.id),
      tasks,
      alpha,
    ))
      rows.push({ type: "list", list, nested: true });
  }
  return rows;
}

export function compareTasks(a: Task, b: Task): number {
  if (a.time !== b.time) {
    if (a.time === null) return 1;
    if (b.time === null) return -1;
    return a.time < b.time ? -1 : 1;
  }
  if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
  return a.id - b.id;
}

export interface DoneSplit {
  active: Task[];
  postponed: Task[];
  waiting: Task[];
  done: Task[];
  /** not done, dropped: closed, but not a completion */
  dropped: Task[];
}

export interface BlockFocus {
  current: ScheduleBlock | null;
  next: ScheduleBlock | null;
}

/** Day-schedule mode (req. 14): the block covering now, and the next one. */
export function currentAndNextBlock(
  blocks: ScheduleBlock[],
  now: Date,
): BlockFocus | null {
  if (blocks.length === 0) return null;
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes(),
  ).padStart(2, "0")}`;
  const sorted = [...blocks].sort((a, b) => a.from.localeCompare(b.from));
  // a block with from > to spans midnight (e.g. 22:00-06:00)
  const covers = (b: ScheduleBlock) =>
    b.from <= b.to
      ? b.from <= hhmm && hhmm < b.to
      : hhmm >= b.from || hhmm < b.to;
  const current = sorted.find(covers) ?? null;
  // a midnight-spanning block that is current still has from > now
  const next = sorted.find((b) => b !== current && b.from > hhmm) ?? null;
  if (!current && !next) return null;
  return { current, next };
}

/**
 * A list column's order under `lists_sort_alpha`: the tasks with a date
 * lead, by date and then time (an untimed one after the timed ones of
 * its day); the rest follow by title, a timed one still first. Ties
 * fall back to the manual order.
 */
export function compareListAlpha(a: Task, b: Task): number {
  const opts = { sensitivity: "base", numeric: true } as const;
  if ((a.scheduled_date === null) !== (b.scheduled_date === null))
    return a.scheduled_date === null ? 1 : -1;
  if (a.scheduled_date !== null && b.scheduled_date !== null) {
    if (a.scheduled_date !== b.scheduled_date)
      return a.scheduled_date < b.scheduled_date ? -1 : 1;
    if (a.time !== b.time) {
      if (a.time === null) return 1;
      if (b.time === null) return -1;
      return a.time < b.time ? -1 : 1;
    }
  } else if ((a.time === null) !== (b.time === null)) {
    return a.time === null ? 1 : -1;
  }
  const byTitle = a.title.localeCompare(b.title, undefined, opts);
  return byTitle !== 0 ? byTitle : compareTasks(a, b);
}

/**
 * Alphabetical order for the Postponed / Done, waiting / Done / Dropped blocks
 * (`closed_sections_sort_alpha`): by category the way the open
 * sections group them (uncategorized first), then by the title text.
 */
export function sortClosedAlpha(
  tasks: Task[],
  labelOf: (task: Task) => string | null = (t) =>
    splitCategory(t.title).category,
): Task[] {
  const opts = { sensitivity: "base", numeric: true } as const;
  return [...tasks].sort((a, b) => {
    const byCategory = (labelOf(a) ?? "").localeCompare(
      labelOf(b) ?? "",
      undefined,
      opts,
    );
    if (byCategory !== 0) return byCategory;
    const byTitle = splitCategory(a.title).text.localeCompare(
      splitCategory(b.title).text,
      undefined,
      opts,
    );
    return byTitle !== 0 ? byTitle : compareTasks(a, b);
  });
}

/**
 * Done display mode (req. 15): inline keeps everything in place,
 * separate splits postponed, waiting and closed tasks into their own
 * bottom sections (Postponed, then Waiting, then Done, then Not done,
 * dropped - a dropped task is closed but not done, so it does not sit
 * among the completions). Tasks in `hold` were just clicked: they stay
 * in the active block for a few seconds so a misclick can be fixed
 * before the card flies away.
 */
export function splitDone(
  tasks: Task[],
  mode: string,
  hold?: ReadonlyMap<number, TaskStatus>,
): DoneSplit {
  if (mode !== "separate") {
    return { active: tasks, postponed: [], waiting: [], done: [], dropped: [] };
  }
  // a held task keeps the section it was displayed in when its checkbox
  // was clicked, wherever the status cycle has moved it since
  const shown = (t: Task) => hold?.get(t.id) ?? t.status;
  return {
    active: tasks.filter((t) => shown(t) === "todo"),
    postponed: tasks.filter((t) => shown(t) === "postponed"),
    waiting: tasks.filter((t) => shown(t) === "waiting"),
    done: tasks.filter((t) => shown(t) === "done"),
    dropped: tasks.filter((t) => shown(t) === "dropped"),
  };
}

/**
 * The folded Done plate of a task's subtasks: halfway between the grey
 * plate and the green Done section plate of the lists.
 */
export const DONE_SUB_PLATE = {
  color: "color-mix(in srgb, var(--hex-done) 55%, rgb(var(--rgb-content)))",
  backgroundColor: "color-mix(in srgb, var(--hex-done) 12%, var(--plate))",
};
