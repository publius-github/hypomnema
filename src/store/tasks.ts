import type { StateCreator } from "zustand";
import { errorMessage, invoke } from "../lib/ipc";
import type {
  DashboardContext,
  HabitRate,
  List,
  MetricDef,
  ListGroup,
  NewTask,
  Task,
  TaskPatch,
  TaskStatus,
} from "../types";
import type { AppState } from "../store";
import { addDaysISO, compareTasks, todayISO } from "../lib/tasks";
import { warn } from "../lib/log";
import { getDevicePref, setDevicePref } from "../lib/devicePrefs";

/** The task snapshot every task view renders - tasks, lists, groups,
 *  the dashboard context and habit rates - and the mutations that patch
 *  it in place instead of refetching. */
export interface TasksSlice {
  today: string;
  lists: List[];
  groups: ListGroup[];
  tasks: Task[];
  dashboard: DashboardContext | null;
  /// completion rate per recurring rule item, keyed by rule_key; items
  /// without enough settled instances are absent
  habitRates: Record<string, HabitRate>;
  loadHabitRates: () => Promise<void>;
  /// Tracker metrics as task views need them: definitions by id, which
  /// recurring items ask for which metrics (by rule_key), and recent
  /// values keyed `metric|date` (see `metricKey`)
  metricDefs: Record<string, MetricDef>;
  metricLinks: Record<string, string[]>;
  metricValues: Record<string, number>;
  loadMetrics: () => Promise<void>;
  /// records (number) or deletes (null) a metric's value for a day
  setMetricValue: (metric: string, date: string, value: number | null) => Promise<void>;
  /// a check-off of a task whose rule asks for metric values, held
  /// until the value prompt answers (`resolveMetricPrompt`)
  metricPrompt: { task: Task; patch: TaskPatch } | null;
  /// `values` null = cancel (the task stays as it was); otherwise the
  /// typed values are recorded (an empty object = done without values)
  /// and the held status change goes through
  resolveMetricPrompt: (values: Record<string, number> | null) => Promise<void>;
  refresh: () => Promise<void>;
  /// resolves false when the core refused (the banner says why), so a
  /// quick-add field keeps what was typed
  createTask: (task: NewTask) => Promise<boolean>;
  /// a check-off of a metric task opens the value prompt instead,
  /// unless `opts.metricsAnswered` says the prompt already ran
  updateTask: (id: number, patch: TaskPatch, opts?: { metricsAnswered?: boolean }) => Promise<void>;
  /// drag-to-reorder inside a list column; dropping onto a task of a
  /// different list moves the task there instead
  reorderTask: (activeId: number, overId: number) => Promise<void>;
  deleteTask: (id: number) => Promise<void>;
  /// `kind` "checklist" makes a checklist (the Checklists page)
  createList: (
    name: string,
    groupId?: number | null,
    kind?: List["kind"],
  ) => Promise<void>;
  renameList: (id: number, name: string) => Promise<void>;
  archiveList: (id: number) => Promise<void>;
  /// favorite lists sort ahead of the rest in the dashboard list zone
  toggleListFavorite: (id: number) => Promise<void>;
  /// list metadata from the list dialog; kind defaults to the current one
  updateListMeta: (
    id: number,
    meta: {
      color: string | null;
      description: string;
      kind?: List["kind"];
    },
  ) => Promise<void>;
  /// checklist bulk actions: check or uncheck every task of the list
  /// (Uncheck all is the reset before the next round); the Undo toast
  /// offers the previous state back
  setListStatuses: (id: number, done: boolean) => Promise<void>;
  /// checklists whose ticked items this device hides ("what is left to
  /// pack"); remembered on the device, not synced
  hideChecked: number[];
  /// unchecks one task's subtasks (the per-task reset); Undo offers
  /// them back
  uncheckSubtasks: (id: number) => Promise<void>;
  /// deletes one task's checked subtasks; Undo offers them back
  deleteDoneSubtasks: (id: number) => Promise<void>;
  toggleHideChecked: (id: number) => void;
  createGroup: (name: string) => Promise<void>;
  updateGroupMeta: (
    id: number,
    meta: { name: string; color: string | null },
  ) => Promise<void>;
  /// deleting a group releases its lists back to the panel
  deleteGroup: (id: number) => Promise<void>;
  /// folds a list into a group (null = back to the panel)
  setListGroup: (id: number, groupId: number | null) => Promise<void>;
  /// tasks whose status was just cycled via the checkbox, with the
  /// status they were displayed under at click time; they stay in that
  /// section until the hold expires (done_hold_seconds after the click,
  /// or all together on the next done_move_every_minutes mark)
  statusHold: { id: number; status: TaskStatus }[];
  holdStatus: (id: number, shownStatus: TaskStatus) => void;
}

const HIDE_CHECKED_KEY = "hypomnema.lists.hideChecked";

export function loadHideChecked(): number[] {
  try {
    const raw = getDevicePref(HIDE_CHECKED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((x): x is number => typeof x === "number")
      : [];
  } catch {
    return [];
  }
}

/** Inside a checklist a parent is the category of its sub-items and the
 *  core ticks one from the other (`checklist_cascade`); in a todo list a
 *  parent that closes closes its open subtasks. A status change there
 *  touches rows besides the one patched. */
function cascades(state: AppState, task: Task): boolean {
  const parent =
    task.parent_task_id === null
      ? null
      : state.tasks.find((t) => t.id === task.parent_task_id);
  const listId = parent ? parent.list_id : task.list_id;
  const kind = state.lists.find((l) => l.id === listId)?.kind;
  if (kind === undefined) return false;
  const hasSubtasks = state.tasks.some((t) => t.parent_task_id === task.id);
  // a todo list: only a parent closing takes its open subtasks along
  if (kind !== "checklist") return parent === null && hasSubtasks;
  return parent !== null || hasSubtasks;
}

/** The pending move of every held task under `done_move_every_minutes`. */
let flushTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Milliseconds from `now` to the next N-minute mark of the local clock,
 * counted from midnight (N = 10: :00, :10, :20...), so the moves land
 * at the same predictable times on every device. With an N that does
 * not divide the day, the last stretch before midnight is shorter.
 */
export function msToNextMark(now: Date, minutes: number): number {
  // counted on the wall clock, not in milliseconds since midnight: on a
  // day the clocks change that count runs an hour off the clock (and
  // past 24 hours on the long day, which gave a negative delay)
  const clock =
    now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60 + now.getMilliseconds() / 60_000;
  const mark = Math.min((Math.floor(clock / minutes) + 1) * minutes, 24 * 60);
  const next = new Date(now);
  // minutes past 59 roll over into hours, 1440 into the next midnight
  next.setHours(0, mark, 0, 0);
  return Math.max(0, next.getTime() - now.getTime());
}

let refreshSeq = 0;
const taskUpdateSeq = new Map<number, number>();

/** A task the core sent to the inbox (`home_listless`: no day and no
 *  list would show it nowhere) may name a list created just then; fetch
 *  the lists so its column appears with it. */
export async function knowLists(
  get: () => AppState,
  set: (partial: Partial<AppState>) => void,
  tasks: Task[],
) {
  const known = new Set(get().lists.map((l) => l.id));
  if (tasks.every((t) => t.list_id === null || known.has(t.list_id))) return;
  try {
    set({ lists: await invoke("lists_all") });
  } catch (e) {
    warn("lists reload", e);
  }
}

/** The key `metricValues` holds a metric's value for a day under. */
export function metricKey(metric: string, date: string): string {
  return `${metric}|${date}`;
}

/** The day a task's metric values belong to: the day it was due, which
 *  a carried-over copy keeps in origin_date. */
export function taskDay(task: Task): string {
  return task.origin_date ?? task.scheduled_date ?? todayISO();
}

/** The defined metrics a task asks a value for (its rule's `metrics:`). */
export function metricsOf(
  state: Pick<TasksSlice, "metricLinks" | "metricDefs">,
  task: Task,
): MetricDef[] {
  if (task.rule_key === null) return [];
  return (state.metricLinks[task.rule_key] ?? [])
    .map((id) => state.metricDefs[id])
    .filter((d): d is MetricDef => d !== undefined);
}

export const createTasksSlice: StateCreator<AppState, [], [], TasksSlice> = (
  set,
  get,
) => ({
  today: todayISO(),
  lists: [],
  groups: [],
  tasks: [],
  dashboard: null,
  habitRates: {},
  loadHabitRates: async () => {
    try {
      const rates = await invoke("habit_rates");
      set({
        habitRates: Object.fromEntries(rates.map((r) => [r.rule_key, r])),
      });
    } catch (e) {
      // a missing rate only hides a chip; not worth an error banner
      warn("habit rates", e);
    }
  },

  metricDefs: {},
  metricLinks: {},
  metricValues: {},
  loadMetrics: async () => {
    try {
      // cards show a done task's value, editors prefill it; a year back
      // covers anything still on screen
      const [overview, values] = await Promise.all([
        invoke("metrics_overview"),
        invoke("measurements_since", { from: addDaysISO(todayISO(), -400) }),
      ]);
      set({
        metricDefs: Object.fromEntries(overview.metrics.map((m) => [m.def.id, m.def])),
        metricLinks: Object.fromEntries(overview.links.map((l) => [l.rule_key, l.metrics])),
        metricValues: Object.fromEntries(values.map((m) => [metricKey(m.metric, m.date), m.value])),
      });
    } catch (e) {
      // without them a metric task closes like any other; no banner
      warn("metrics", e);
    }
  },
  setMetricValue: async (metric, date, value) => {
    try {
      if (value === null) {
        await invoke("measurement_delete", { metric, date });
      } else {
        await invoke("measurement_set", { metric, date, value });
      }
      set((s) => {
        const next = { ...s.metricValues };
        if (value === null) delete next[metricKey(metric, date)];
        else next[metricKey(metric, date)] = value;
        return { metricValues: next };
      });
    } catch (e) {
      set({ error: errorMessage(e) });
    }
  },
  metricPrompt: null,
  resolveMetricPrompt: async (values) => {
    const prompt = get().metricPrompt;
    set({ metricPrompt: null });
    if (!prompt || values === null) return;
    const day = taskDay(prompt.task);
    for (const [metric, value] of Object.entries(values)) {
      await get().setMetricValue(metric, day, value);
    }
    await get().updateTask(prompt.task.id, prompt.patch, { metricsAnswered: true });
  },

  refresh: async () => {
    const config = get().config;
    if (!config) return;
    // quick day jumps start overlapping snapshots; only the newest may land
    const seq = ++refreshSeq;
    const today = todayISO();
    const start = addDaysISO(today, get().gridOffset);
    // one snapshot feeds every task view, so the window spans the
    // widest of them: with only the dashboard's count here, widening the
    // Days page (or leaving its Today-only mode) showed empty columns
    // until the dashboard was widened too
    const columns = Math.max(
      config.dashboard_today_only ? 1 : config.grid_columns,
      config.days_today_only ? 1 : config.days_page_columns,
    );
    const dates = Array.from({ length: columns }, (_, i) =>
      addDaysISO(start, i),
    );
    try {
      const [lists, groups, tasks, dashboard] = await Promise.all([
        invoke("lists_all"),
        invoke("list_groups_all"),
        invoke("tasks_snapshot", {
          startDate: start,
          endDate: addDaysISO(start, columns),
        }),
        invoke("dashboard_context", { dates }),
      ]);
      if (seq !== refreshSeq) return;
      set({ today, lists, groups, tasks, dashboard });
      void get().loadHabitRates();
      void get().loadMetrics();
    } catch (e) {
      if (seq !== refreshSeq) return;
      set({ error: errorMessage(e) });
    }
  },

  // Task mutations merge the backend's returned row into the snapshot
  // instead of refetching everything: a checkbox click used to cost
  // three IPC round-trips and a full array replacement. Engine-driven
  // changes (generation, carry-over) still arrive via refresh() after
  // sync/watcher events.
  createTask: async (task) => {
    try {
      const created = await invoke("task_create", { new: task });
      set((s) => ({ tasks: [...s.tasks, created] }));
      await knowLists(get, set, [created]);
      return true;
    } catch (e) {
      set({ error: errorMessage(e) });
      return false;
    }
  },

  updateTask: async (id, patch, opts) => {
    const previousTask = get().tasks.find((t) => t.id === id);
    if (
      !opts?.metricsAnswered &&
      previousTask &&
      patch.status === "done" &&
      previousTask.status !== "done" &&
      metricsOf(get(), previousTask).length > 0
    ) {
      set({ metricPrompt: { task: previousTask, patch } });
      return;
    }
    // two quick patches on one task (a double status click) may answer
    // out of order; only the latest call's row or rollback may land
    const seq = (taskUpdateSeq.get(id) ?? 0) + 1;
    taskUpdateSeq.set(id, seq);
    set((s) => ({
      tasks: s.tasks.map((t) => {
        if (t.id !== id) return t;
        return { ...t, ...patch };
      }),
    }));
    try {
      const updated = await invoke("task_update", { id, patch });
      if (taskUpdateSeq.get(id) !== seq) return;
      set((s) => ({
        tasks: s.tasks.map((t) => (t.id === id ? updated : t)),
      }));
      await knowLists(get, set, [updated]);
      // a status change on a recurring instance moves its rule's rate
      if (updated.origin === "recurring" && "status" in patch) {
        void get().loadHabitRates();
      }
      if ("status" in patch && cascades(get(), updated)) {
        await get().refresh();
      }
    } catch (e) {
      if (taskUpdateSeq.get(id) !== seq) {
        set({ error: errorMessage(e) });
        return;
      }
      // roll back only this task: restoring a whole snapshot would
      // clobber concurrent optimistic updates of other tasks
      set((s) => ({
        tasks: previousTask
          ? s.tasks.map((t) => (t.id === id ? previousTask : t))
          : s.tasks,
        error: errorMessage(e),
      }));
    }
  },

  reorderTask: async (activeId, overId) => {
    const state = get();
    const active = state.tasks.find((t) => t.id === activeId);
    const over = state.tasks.find((t) => t.id === overId);
    if (!active || !over || activeId === overId) return;
    if (over.list_id === null) return;
    if (active.list_id !== over.list_id) {
      // dropped onto a card of another list: move, order comes later
      await get().updateTask(activeId, {
        list_id: over.list_id,
        scheduled_date: null,
      });
      return;
    }
    // the same visible order the list column renders (times pin first)
    const column = state.tasks
      .filter(
        (t) =>
          t.list_id === active.list_id &&
          t.parent_task_id === null &&
          (t.scheduled_date === null || t.origin === "manual"),
      )
      .sort(compareTasks);
    const ids = column.map((t) => t.id);
    const from = ids.indexOf(activeId);
    const to = ids.indexOf(overId);
    if (from < 0 || to < 0 || from === to) return;
    ids.splice(from, 1);
    ids.splice(to, 0, activeId);
    const orderOf = new Map(ids.map((id, index) => [id, index]));
    set((s) => ({
      tasks: s.tasks.map((t) =>
        orderOf.has(t.id) ? { ...t, sort_order: orderOf.get(t.id)! } : t,
      ),
    }));
    try {
      await invoke("tasks_reorder", {
        listId: active.list_id,
        orderedIds: ids,
      });
    } catch (e) {
      set({ error: errorMessage(e) });
      await get().refresh();
    }
  },

  deleteTask: async (id) => {
    const title = get().tasks.find((t) => t.id === id)?.title;
    try {
      // hard delete, gone from the database; the backend cascades to
      // subtasks and drops the rule_runs ledger row, so a deleted
      // generated instance of a live rule regenerates on the next run.
      // The returned snapshot backs the Undo toast.
      const deleted = await invoke("task_delete", { id });
      set((s) => ({
        tasks: s.tasks.filter((t) => t.id !== id && t.parent_task_id !== id),
      }));
      get().offerUndo({
        kind: "task",
        label: title ? `Deleted "${title}"` : "Task deleted",
        deleted,
      });
    } catch (e) {
      set({ error: errorMessage(e) });
    }
  },

  createList: async (name, groupId = null, kind = "todo") => {
    try {
      const created = await invoke("list_create", { name, color: null });
      // a list is born a todo list; one made on the Checklists page is
      // switched at once, before it shows anywhere
      if (kind !== created.kind) {
        await invoke("list_set_meta", {
          id: created.id,
          color: created.color,
          description: created.description,
          kind,
        });
        created.kind = kind;
      }
      // a list born inside an open group view joins that group right away
      if (groupId !== null) {
        await invoke("list_set_group", { id: created.id, groupId });
        created.group_id = groupId;
      }
      // new lists get the highest sort_order, so appending keeps order
      set((s) => ({ lists: [...s.lists, created] }));
    } catch (e) {
      set({ error: errorMessage(e) });
    }
  },

  renameList: async (id, name) => {
    try {
      await invoke("list_rename", { id, name });
      set((s) => ({
        lists: s.lists.map((l) => (l.id === id ? { ...l, name } : l)),
      }));
    } catch (e) {
      set({ error: errorMessage(e) });
    }
  },

  toggleListFavorite: async (id) => {
    const list = get().lists.find((l) => l.id === id);
    if (!list) return;
    const favorite = !list.favorite;
    set((s) => ({
      lists: s.lists.map((l) => (l.id === id ? { ...l, favorite } : l)),
    }));
    try {
      await invoke("list_set_favorite", { id, favorite });
    } catch (e) {
      set((s) => ({
        lists: s.lists.map((l) =>
          l.id === id ? { ...l, favorite: !favorite } : l,
        ),
        error: errorMessage(e),
      }));
    }
  },

  updateListMeta: async (id, meta) => {
    const previous = get().lists.find((l) => l.id === id);
    if (!previous) return;
    const kind = meta.kind ?? previous.kind;
    set((s) => ({
      lists: s.lists.map((l) => (l.id === id ? { ...l, ...meta, kind } : l)),
    }));
    try {
      await invoke("list_set_meta", {
        id,
        color: meta.color,
        description: meta.description,
        kind,
      });
    } catch (e) {
      set((s) => ({
        lists: s.lists.map((l) => (l.id === id ? previous : l)),
        error: errorMessage(e),
      }));
    }
  },

  setListStatuses: async (id, done) => {
    try {
      const previous = await invoke("list_set_all_statuses", { id, done });
      await get().refresh();
      if (previous.length > 0) {
        const name = get().lists.find((l) => l.id === id)?.name ?? "list";
        const items = previous.length === 1 ? "item" : "items";
        get().offerUndo({
          kind: "statuses",
          label: `${done ? "Checked" : "Unchecked"} ${previous.length} ${items} in "${name}"`,
          states: previous,
        });
      }
    } catch (e) {
      set({ error: errorMessage(e) });
    }
  },

  uncheckSubtasks: async (id) => {
    try {
      const previous = await invoke("task_uncheck_subtasks", { id });
      await get().refresh();
      const title = get().tasks.find((t) => t.id === id)?.title ?? "task";
      // the category itself rides along in a checklist; count subtasks
      const count = previous.filter((p) => p.id !== id).length;
      if (count > 0) {
        get().offerUndo({
          kind: "statuses",
          label: `Unchecked ${count} ${count === 1 ? "subtask" : "subtasks"} of "${title}"`,
          states: previous,
        });
      }
    } catch (e) {
      set({ error: errorMessage(e) });
    }
  },

  deleteDoneSubtasks: async (id) => {
    try {
      const deleted = await invoke("task_delete_done_subtasks", { id });
      const gone = new Set(deleted.tasks.map((t) => t.id));
      set((s) => ({ tasks: s.tasks.filter((t) => !gone.has(t.id)) }));
      const count = deleted.tasks.length;
      if (count > 0) {
        const title = get().tasks.find((t) => t.id === id)?.title ?? "task";
        get().offerUndo({
          kind: "task",
          label: `Deleted ${count} checked ${count === 1 ? "subtask" : "subtasks"} of "${title}"`,
          deleted,
        });
      }
    } catch (e) {
      set({ error: errorMessage(e) });
    }
  },

  hideChecked: loadHideChecked(),
  toggleHideChecked: (id) => {
    const current = get().hideChecked;
    const next = current.includes(id)
      ? current.filter((x) => x !== id)
      : [...current, id];
    set({ hideChecked: next });
    setDevicePref(HIDE_CHECKED_KEY, JSON.stringify(next));
  },

  createGroup: async (name) => {
    try {
      const created = await invoke("list_group_create", { name });
      set((s) => ({ groups: [...s.groups, created] }));
    } catch (e) {
      set({ error: errorMessage(e) });
    }
  },

  updateGroupMeta: async (id, meta) => {
    const previous = get().groups.find((g) => g.id === id);
    if (!previous) return;
    set((s) => ({
      groups: s.groups.map((g) => (g.id === id ? { ...g, ...meta } : g)),
    }));
    try {
      await invoke("list_group_set_meta", {
        id,
        name: meta.name,
        color: meta.color,
      });
    } catch (e) {
      set((s) => ({
        groups: s.groups.map((g) => (g.id === id ? previous : g)),
        error: errorMessage(e),
      }));
    }
  },

  deleteGroup: async (id) => {
    try {
      await invoke("list_group_delete", { id });
      set((s) => ({
        groups: s.groups.filter((g) => g.id !== id),
        lists: s.lists.map((l) =>
          l.group_id === id ? { ...l, group_id: null } : l,
        ),
      }));
    } catch (e) {
      set({ error: errorMessage(e) });
    }
  },

  setListGroup: async (id, groupId) => {
    const previous = get().lists.find((l) => l.id === id);
    if (!previous) return;
    set((s) => ({
      lists: s.lists.map((l) =>
        l.id === id ? { ...l, group_id: groupId } : l,
      ),
    }));
    try {
      await invoke("list_set_group", { id, groupId });
    } catch (e) {
      set((s) => ({
        lists: s.lists.map((l) => (l.id === id ? previous : l)),
        error: errorMessage(e),
      }));
    }
  },

  archiveList: async (id) => {
    const name = get().lists.find((l) => l.id === id)?.name;
    try {
      await invoke("list_archive", { id });
      set((s) => ({ lists: s.lists.filter((l) => l.id !== id) }));
      get().offerUndo({
        kind: "list",
        label: name ? `Archived "${name}"` : "List archived",
        listId: id,
      });
    } catch (e) {
      set({ error: errorMessage(e) });
    }
  },

  statusHold: [],
  holdStatus: (id, shownStatus) => {
    const every = get().config?.done_move_every_minutes ?? 0;
    const seconds = get().config?.done_hold_seconds ?? 0;
    if (every <= 0 && seconds <= 0) return;
    // repeat clicks during the hold keep the original placement, so the
    // card sits still through the whole status cycle
    set((s) => ({
      statusHold: s.statusHold.some((h) => h.id === id)
        ? s.statusHold
        : [...s.statusHold, { id, status: shownStatus }],
    }));
    if (every > 0) {
      // everything checked meanwhile moves together on the next mark
      if (flushTimer === null) {
        flushTimer = setTimeout(() => {
          flushTimer = null;
          set({ statusHold: [] });
        }, msToNextMark(new Date(), every));
      }
      return;
    }
    setTimeout(() => {
      set((s) => ({ statusHold: s.statusHold.filter((h) => h.id !== id) }));
    }, seconds * 1000);
  },
});
