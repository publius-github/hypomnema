// An in-memory stand-in for the Rust core, so the real frontend bundle
// can run in a plain browser under Playwright. It answers the
// `#[tauri::command]`s through Tauri's own IPC mock, keeps tasks, lists
// and notes as state so a flow (add, complete, delete, undo) behaves the
// way the app does, and throws on any command it does not know - a new
// invoke the e2e suite has not met yet fails loudly instead of resolving
// to undefined.
//
// What it does not do is the core's business logic: no task
// generation, carry-over or sync. Those are covered by the Rust tests;
// this suite covers what the window does with the answers - the
// refusals included: `?fail=<command>:<kind>[:<times>],...` makes each
// listed command's first call (or first <times> calls) reject the way the
// core does (`{ kind, message }`, error.rs `Wire`), so a retry after that
// goes through; `?configerror` reports a
// broken config file from every engine pass; `?signedin` is a desktop
// signed in to Google; `?demo` swaps the test data for a fuller vault
// that reads like real use, for the README's screenshots
// (screenshots.phone.spec.ts) and never for a test.

import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";

import { defaultConfig, emptyOutcome } from "../../src/test/fixtures";
import type { AppConfig, KbNode, List, ListGroup, NewTask, Task, TaskPatch } from "../../src/types";
import type { Commands } from "../../src/lib/ipc";

type Args = Record<string, unknown>;

const params = new URLSearchParams(window.location.search);
let stamps = 0;
const DEMO = params.has("demo");
const VAULT = "C:\\Users\\e2e\\Hypomnema";

function isoDate(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const DOW: Record<string, number> = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 };

/** Whether one cron field ("*", "1,15", "1-5", "MON-FRI", "*\/2") holds `value`. */
function cronField(field: string, value: number, names: Record<string, number> = {}): boolean {
  const num = (s: string) => names[s.toUpperCase()] ?? Number(s);
  return field.split(",").some((part) => {
    const [range, step] = part.split("/");
    const by = step ? Number(step) : 1;
    if (range === "*") return value % by === 0;
    const [a, b] = range.split("-");
    const lo = num(a);
    const hi = b === undefined ? lo : num(b);
    return value >= lo && value <= hi && (value - lo) % by === 0;
  });
}

/**
 * The core's schedule_preview by the day, enough for the builders' "Next"
 * line: the day-of-month, month and weekday fields of a five-field cron
 * (cron's either-or when both day fields are set), the thinning by
 * every/from left out. Throws on what is not five fields, as the core does.
 */
function schedulePreview(schedule: string, count: number): string[] {
  const f = schedule.trim().split(/\s+/);
  if (f.length !== 5) throw new Error(`invalid cron '${schedule}'`);
  const [, , dom, mon, dow] = f;
  const out: string[] = [];
  for (let i = 0; i < 731 && out.length < count; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const domOk = cronField(dom, d.getDate());
    const dowOk = cronField(dow, d.getDay(), DOW) || (d.getDay() === 0 && cronField(dow, 7));
    const dayOk = dom !== "*" && dow !== "*" ? domOk || dowOk : domOk && dowOk;
    if (dayOk && cronField(mon, d.getMonth() + 1)) out.push(isoDate(i));
  }
  return out;
}

const state = {
  vault: params.has("novault") ? null : VAULT,
  config: {
    ...defaultConfig,
    theme: params.get("theme") === "light" ? "light" : "dark",
    kb_path: VAULT,
    // room for the status and navigation bars the screenshots draw
    ...(DEMO ? { mobile_safe_area_top: 36, mobile_safe_area_bottom: 48 } : {}),
  } as AppConfig,
  lists: [] as List[],
  groups: [] as ListGroup[],
  tasks: [] as Task[],
  notes: new Map<string, string>(),
  journal: new Map<string, string>(),
  nextId: 1,
  /** scheduled.yml, as far as a delete and its Undo need it: the one event or nothing */
  scheduled: "events:\n  - title: Conference talk\n",
};

function makeList(name: string, patch: Partial<List> = {}): List {
  return {
    id: state.nextId++,
    name,
    sort_order: state.lists.length,
    color: null,
    archived: false,
    auto: false,
    favorite: false,
    description: "",
    kind: "todo",
    group_id: null,
    ...patch,
  };
}

function makeTask(fields: NewTask & Partial<Task>): Task {
  return {
    id: state.nextId++,
    description_md: "",
    list_id: null,
    scheduled_date: null,
    time: null,
    status: "todo",
    color: null,
    sort_order: state.tasks.length,
    parent_task_id: null,
    created_at: new Date().toISOString(),
    completed_at: null,
    overdue: false,
    origin: "manual",
    cadence: null,
    origin_date: null,
    priority: false,
    rule_key: null,
    period_key: null,
    dow_label: null,
    missed: 0,
    ...fields,
  } as Task;
}

/** `?demo`: a week of real-looking use, as the example vault reads. */
function demoSeed() {
  const inbox = makeList("Inbox", { auto: true });
  const home = makeList("Home", { color: "#5194e6", favorite: true });
  const work = makeList("Work", { color: "#c678dd" });
  const reading = makeList("Reading", { color: "#2bb39a" });
  const trip = makeList("Lisbon trip", { color: "#e5a33d", kind: "checklist" });
  const packing = makeList("Packing", { kind: "checklist" });
  // enough lists that the Lists tab scrolls and shows its scrubber
  const shopping = makeList("Shopping", { color: "#e06c75" });
  const garden = makeList("Garden", { color: "#98c379" });
  const gifts = makeList("Gift ideas");
  const someday = makeList("Someday");
  state.lists.push(inbox, home, work, reading, trip, packing, shopping, garden, gifts, someday);
  // groups, so the index shows lists filed under headings as well as loose
  const group = (name: string, color: string | null, members: List[]) => {
    const g = { id: state.nextId++, name, sort_order: state.groups.length, color };
    state.groups.push(g);
    members.forEach((l) => (l.group_id = g.id));
  };
  group("Household", "#5194e6", [home, shopping, garden]);
  group("Work and study", "#c678dd", [work, reading]);
  const day = (title: string, patch: Partial<Task> = {}) =>
    makeTask({ title, scheduled_date: isoDate(0), ...patch });
  const recurring = (title: string, cadence: string, key: string, patch: Partial<Task> = {}) =>
    day(title, { origin: "recurring", cadence, rule_key: key, period_key: isoDate(0), ...patch });
  state.tasks.push(
    day("{Work} Call with the design team", { origin: "scheduled", time: "11:30" }),
    day("Renew the passport", { overdue: true, origin_date: isoDate(-3) }),
    day("Pick up the dry cleaning", { status: "done", completed_at: new Date().toISOString() }),
    // Daily runs three deep, so the day reads as a day in use, and Weekly
    // starts at the screen's foot: there is more below
    recurring("Stretch for ten minutes", "daily", "stretch"),
    recurring("Drink a glass of water", "daily", "water"),
    recurring("Water the plants", "daily", "plants"),
    recurring("{Finance} Pay the bills", "weekly", "bills"),
    recurring("Empty the inbox", "weekly", "inbox"),
    recurring("Take out the recycling", "weekly", "recycling"),
    makeTask({ title: "Prepare the quarterly report", scheduled_date: isoDate(1), list_id: work.id, time: "15:00" }),
    makeTask({ title: "{Errands} Buy coffee beans", list_id: home.id }),
    makeTask({ title: "{Errands} Return the library books", list_id: home.id }),
    makeTask({ title: "{Repairs} Fix the leaking tap", list_id: home.id }),
    makeTask({ title: "{Repairs} Replace the hallway bulb", list_id: home.id }),
    makeTask({ title: "Hear back from the landlord", list_id: home.id, status: "waiting" }),
    makeTask({ title: "Write the release notes", list_id: work.id }),
    makeTask({ title: "Answer the onboarding questions", list_id: work.id }),
    makeTask({ title: "Plan the next sprint", list_id: work.id }),
    makeTask({ title: "Thinking, Fast and Slow", list_id: reading.id }),
    makeTask({ title: "The Pragmatic Programmer", list_id: reading.id }),
    makeTask({ title: "Book the flights", list_id: trip.id, status: "done", completed_at: new Date().toISOString() }),
    makeTask({ title: "Reserve the hotel", list_id: trip.id }),
    makeTask({ title: "Passport and travel insurance", list_id: packing.id }),
    makeTask({ title: "Sort out the old photos", list_id: inbox.id }),
    makeTask({ title: "Oat milk", list_id: shopping.id }),
    makeTask({ title: "Olive oil", list_id: shopping.id }),
    makeTask({ title: "Batteries for the remote", list_id: shopping.id }),
    makeTask({ title: "Plant the tulip bulbs", list_id: garden.id }),
    makeTask({ title: "Prune the apple tree", list_id: garden.id }),
    makeTask({ title: "Board game for Sam", list_id: gifts.id }),
    makeTask({ title: "Learn to make sourdough", list_id: someday.id }),
    makeTask({ title: "Walk the Camino", list_id: someday.id }),
    makeTask({ title: "Read Moby-Dick", list_id: reading.id }),
    makeTask({ title: "Call grandma", scheduled_date: isoDate(-2), status: "done", completed_at: new Date().toISOString() }),
    makeTask({ title: "{Health} Book the dentist", scheduled_date: isoDate(-1), status: "done", completed_at: new Date().toISOString() }),
    makeTask({ title: "Finish the tax return", scheduled_date: isoDate(-2), status: "done", completed_at: new Date().toISOString(), origin: "scheduled" }),
  );
  state.notes.set(
    "Welcome.md",
    "# Welcome\n\nHypomnema keeps your days, lists and notes as plain files in one folder.\n\n## Where to start\n\n- Plan today on the **Day** tab\n- Keep longer things in **Lists**\n- Write a line in the **Journal** each evening\n- Link notes with [[Ideas]] and [[Reading notes]]\n\n> Notes are Markdown: they open in any editor, and sync with the vault.\n",
  );
  state.notes.set("Ideas.md", "# Ideas\n\n- a calmer weekly review\n- one focus phrase per week\n- walk after lunch\n");
  state.notes.set("Reading notes.md", "# Reading notes\n\n## Thinking, Fast and Slow\n\nTwo systems: fast intuition and slow deliberation.\n");
  state.notes.set("Recipes/Shakshuka.md", "# Shakshuka\n\nEggs poached in a spiced tomato sauce.\n");
  state.notes.set("Trips/Lisbon.md", "# Lisbon\n\n- Alfama at sunset\n- Tram 28\n");
  state.journal.set(
    isoDate(0),
    "Slow morning. Coffee on the balcony, then straight into the release checklist.\n\n" +
      "The design call is at 11:30 - bring the phone screenshots and the notes from Monday.\n\n" +
      "Three things for today:\n\n- finish the checklist before lunch\n- walk after lunch, no phone\n- call grandma back about Sunday\n\n" +
      "Read twenty pages of *Thinking, Fast and Slow* last night: the bit about the planning fallacy hit close to home.\n",
  );
  state.journal.set(isoDate(-1), "Shipped the first public build. Celebrated with pasta.\n");
  state.journal.set(isoDate(-2), "Finished the tax return at last.\n");
  state.journal.set(isoDate(-6), "Long walk by the river.\n");
  state.journal.set(isoDate(-40), "A slow week.\n");
}

function seed() {
  if (params.has("empty")) return;
  if (DEMO) return demoSeed();
  const inbox = makeList("Inbox", { auto: true });
  const home = makeList("Home", { color: "#5194e6" });
  const work = makeList("Work");
  state.lists.push(inbox, home, work);
  const plan = makeTask({ title: "Plan the week", scheduled_date: isoDate(0), time: "09:00" });
  state.tasks.push(
    plan,
    makeTask({ title: "Draft the agenda", scheduled_date: isoDate(0), parent_task_id: plan.id }),
    makeTask({
      title: "Renew the passport",
      scheduled_date: isoDate(0),
      overdue: true,
      origin_date: isoDate(-3),
    }),
    makeTask({ title: "Hear back from the landlord", list_id: home.id, status: "waiting" }),
    makeTask({
      title: "Water the plants",
      scheduled_date: isoDate(0),
      origin: "recurring",
      cadence: "daily",
      rule_key: "r1",
      period_key: isoDate(0),
    }),
    makeTask({ title: "Review pull requests", scheduled_date: isoDate(1), priority: true }),
    makeTask({ title: "{Errands} Buy coffee", list_id: home.id }),
    makeTask({ title: "Fix the leaking tap", list_id: home.id }),
    makeTask({ title: "Write the release notes", list_id: work.id }),
    makeTask({ title: "Answer the backlog of mail", list_id: inbox.id }),
    makeTask({
      title: "Book the dentist",
      scheduled_date: isoDate(-1),
      status: "done",
      completed_at: new Date().toISOString(),
    }),
  );
  state.notes.set(
    "Welcome.md",
    "# Welcome\n\nNotes are plain Markdown files. Link them with [[Ideas]].\n",
  );
  state.notes.set("Ideas.md", "# Ideas\n\n- a calmer weekly review\n");
  // a note too long to find a word in by eye, for the search jump
  if (params.has("longnote")) {
    const filler = Array.from({ length: 300 }, (_, i) => `Line ${i + 1} of filler.`);
    filler.splice(240, 0, "The buried treasure is here.");
    state.notes.set("Long.md", `# Long\n\n${filler.join("\n")}\n`);
  }
  state.journal.set(isoDate(-1), "Shipped the first public build.\n");
  // an earlier month and an earlier year, for the folding entry index
  state.journal.set(isoDate(-40), "A slow week.\n");
  state.journal.set(isoDate(-400), "First entry.\n");
}

function findTask(id: unknown): Task {
  const task = state.tasks.find((t) => t.id === id);
  if (!task) throw new Error(`no task ${String(id)}`);
  return task;
}

function findList(id: unknown): List {
  const list = state.lists.find((l) => l.id === id);
  if (!list) throw new Error(`no list ${String(id)}`);
  return list;
}

/** The core's `home_listless`: a manual task left with no day and no
 *  list would show nowhere, so it goes to the inbox (created, or an
 *  auto list of that name promoted, like `ensure_inbox`). */
function homeListless(task: Task): Task {
  if (task.origin !== "manual" || task.parent_task_id !== null) return task;
  if (task.list_id !== null || task.scheduled_date !== null) return task;
  const name = state.config.capture_list;
  let inbox = state.lists.find(
    (l) => !l.archived && l.name.toLowerCase() === name.toLowerCase(),
  );
  if (!inbox) {
    inbox = makeList(name);
    state.lists.push(inbox);
  }
  Object.assign(inbox, { auto: false, favorite: true });
  task.list_id = inbox.id;
  return task;
}

function kbTree(): KbNode[] {
  return [...state.notes.keys()].sort().map((path) => ({
    name: path,
    path,
    is_dir: false,
    children: [],
  }));
}

const noErrors = { errors: [] };

/** `?demo`: recurring.yml as the example vault has it, every kind of schedule once. */
function demoRules() {
  const rule = (schedule: string, description: string, items: string[], patch: object = {}) => ({
    schedule,
    every: null,
    from: null,
    description,
    items,
    threshold: null,
    id: null,
    metrics: [],
    source: "recurring.yml",
    next_occurrence: schedulePreview(schedule, 1)[0] ? `${schedulePreview(schedule, 1)[0]} 00:00` : null,
    ...patch,
  });
  return [
    rule("0 0 * * *", "Every morning", ["Water the plants", "Drink a glass of water", "{Health} Stretch for ten minutes"], { threshold: 80 }),
    rule("0 0 * * 1", "Weekly review", ["Plan the week", "{Home} Take out the recycling"]),
    rule("0 0 * * 2,4", "Training", ["{Health} Go for a run"], { metrics: ["weight"] }),
    rule("0 0 1 * *", "Start of the month", ["{Finance} Pay the bills"]),
    rule("0 0 * * 6", "Garden", ["{Garden} Mow the lawn"], { every: "2w", from: isoDate(-3) }),
  ];
}

/** `?demo`: the day's schedule blocks. */
const DEMO_BLOCKS = [
  { from: "07:00", to: "09:00", label: "Morning routine" },
  { from: "09:00", to: "12:00", label: "Deep work" },
  { from: "12:00", to: "13:00", label: "Lunch and a walk" },
  { from: "13:00", to: "16:00", label: "Meetings and mail" },
  { from: "16:00", to: "18:00", label: "Wrap up and plan tomorrow" },
];

/** `?fail=` as command -> the error kind its calls reject with, and how
 *  many of them still will. */
const failures = new Map(
  (params.get("fail") ?? "")
    .split(",")
    .filter(Boolean)
    .map((entry) => entry.split(":") as [string, string?, string?])
    .map(([cmd, kind, times]) => [cmd, { kind: kind ?? "state", left: Number(times ?? 1) }]),
);

const configErrors = params.has("configerror")
  ? [{ file: "recurring.yml", line: 3, message: "e2e: unknown field `cronn`" }]
  : [];

// Typed against `Commands`: an answer of the wrong shape, or a handler
// for a command the core does not have, fails the typecheck. Plugin
// calls are answered separately (`plugin`).
const handlers: { [K in keyof Commands]?: (args: Args) => Commands[K]["result"] } = {
  // vault and configuration
  vault_status: () => state.vault,
  vault_select: (a) => {
    state.vault = String(a.path);
    seed();
    return state.config;
  },
  vault_create_example: (a) => {
    state.vault = String(a.path);
    seed();
    return state.config;
  },
  vault_browse: () => ({
    path: "C:\\Users\\e2e",
    parent: null,
    entries: [],
    readable: true,
    writable: true,
    has_vault: false,
    shortcuts: [],
  }),
  platform_is_mobile: () => params.has("mobile"),
  config_get: () => state.config,
  config_default: () => defaultConfig,
  settings_backup: () => undefined,
  config_update: (a) => {
    state.config = { ...state.config, ...(a.patch as Partial<AppConfig>) };
    return state.config;
  },
  config_file_get: (a) => (a.file === "scheduled.yml" ? state.scheduled : ""),
  config_file_set: (a) => {
    if (a.file === "scheduled.yml") state.scheduled = String(a.content);
    return [];
  },
  engine_run: () => ({ ...emptyOutcome, errors: configErrors }),

  // tasks and lists
  lists_all: () => state.lists.filter((l) => !l.archived),
  lists_archived: () => state.lists.filter((l) => l.archived),
  list_groups_all: () => state.groups,
  inbox_list: () => state.lists.find((l) => l.auto) ?? state.lists[0],
  tasks_snapshot: () => state.tasks,
  tasks_search: (a) => {
    const q = String(a.query).toLowerCase();
    return state.tasks.filter((t) => t.title.toLowerCase().includes(q));
  },
  task_get: (a) => findTask(a.id),
  task_create: (a) => {
    const task = homeListless(makeTask(a.new as NewTask));
    state.tasks.push(task);
    return task;
  },
  task_update: (a) => {
    const task = findTask(a.id);
    const patch = a.patch as TaskPatch;
    Object.assign(task, patch);
    if (patch.status) {
      task.completed_at = patch.status === "done" ? new Date().toISOString() : null;
    }
    return homeListless(task);
  },
  task_delete: (a) => {
    const removed = state.tasks.filter((t) => t.id === a.id || t.parent_task_id === a.id);
    state.tasks = state.tasks.filter((t) => !removed.includes(t));
    return { tasks: removed, rule_run: null };
  },
  task_delete_done_subtasks: (a) => {
    const removed = state.tasks.filter((t) => t.parent_task_id === a.id && t.status === "done");
    state.tasks = state.tasks.filter((t) => !removed.includes(t));
    return { tasks: removed, rule_run: null };
  },
  task_restore: (a) => {
    const back = (a.deleted as { tasks: Task[] }).tasks.map((t) => {
      // a list gone meanwhile is cleared, as the core does
      const listGone = t.list_id !== null && !state.lists.some((l) => l.id === t.list_id);
      return homeListless(listGone ? { ...t, list_id: null } : t);
    });
    state.tasks.push(...back);
    return back;
  },
  tasks_reorder: (a) => {
    (a.orderedIds as number[]).forEach((id, i) => {
      findTask(id).sort_order = i;
    });
  },
  tasks_delete_done: () => {
    const before = state.tasks.length;
    state.tasks = state.tasks.filter((t) => t.status !== "done");
    return before - state.tasks.length;
  },
  capture_task: (a) => {
    const task = makeTask({ title: String(a.title) });
    state.tasks.push(task);
    return task;
  },
  list_create: (a) => {
    const list = makeList(String(a.name), { color: (a.color as string | null) ?? null });
    state.lists.push(list);
    return list;
  },
  list_rename: (a) => {
    findList(a.id).name = String(a.name);
  },
  list_set_favorite: (a) => {
    findList(a.id).favorite = Boolean(a.favorite);
  },
  list_set_meta: (a) => {
    Object.assign(findList(a.id), {
      color: a.color ?? null,
      description: a.description ?? "",
      kind: a.kind ?? "todo",
    });
  },
  list_set_group: (a) => {
    findList(a.id).group_id = (a.groupId as number | null) ?? null;
  },
  list_set_all_statuses: (a) => {
    const status = a.done ? "done" : "todo";
    const tasks = state.tasks.filter((t) => t.list_id === a.id && t.status !== status);
    const previous = tasks.map((t) => ({
      id: t.id,
      status: t.status,
      completed_at: t.completed_at,
    }));
    tasks.forEach((t) => {
      t.status = status;
      t.completed_at = a.done ? new Date().toISOString() : null;
    });
    return previous;
  },
  task_uncheck_subtasks: (a) => {
    const subs = state.tasks.filter((t) => t.parent_task_id === a.id && t.status !== "todo");
    const previous = subs.map((t) => ({ id: t.id, status: t.status, completed_at: t.completed_at }));
    subs.forEach((t) => Object.assign(t, { status: "todo", completed_at: null }));
    return previous;
  },
  tasks_restore_statuses: (a) => {
    const states = a.states as { id: number; status: Task["status"]; completed_at: string | null }[];
    states.forEach((s) => Object.assign(findTask(s.id), { status: s.status, completed_at: s.completed_at }));
    return states.length;
  },
  list_archive: (a) => {
    findList(a.id).archived = true;
  },
  list_unarchive: (a) => {
    findList(a.id).archived = false;
  },
  list_group_create: (a) => {
    const group = { id: state.nextId++, name: String(a.name), sort_order: 0, color: null };
    state.groups.push(group);
    return group;
  },
  list_group_set_meta: () => undefined,
  list_group_delete: (a) => {
    state.groups = state.groups.filter((g) => g.id !== a.id);
  },

  // views the core computes
  dashboard_context: (a) => ({
    focus: DEMO ? "Finish one thing before starting the next" : "Ship the open-source release",
    days: (a.dates as string[]).map((date) => ({
      date,
      reminders: DEMO ? ["Step away from the screen for a walk"] : [],
    })),
    blocks: DEMO ? DEMO_BLOCKS : [],
    errors: [],
  }),
  calendar_outlook: () => [],
  habit_rates: () => [],
  metrics_overview: () => ({
    metrics: [
      {
        def: { id: "weight", name: "Weight", unit: "kg", decimals: 1, goal: 78, better: "down", rollup: "avg", line: "mean" },
        latest: { metric: "weight", date: isoDate(0), value: 81.2 },
        previous: { metric: "weight", date: isoDate(-1), value: 81.6 },
        mean: 81.4,
      },
    ],
    links: [],
    errors: [],
  }),
  metric_series: (args) => {
    const { unit, count } = args as { unit: "day" | "week" | "month"; count: number };
    // a slow fall with a fixed wobble, so screenshots stay put
    const wobble = [0.4, -0.3, 0.1, 0.6, -0.5, 0.2, -0.1];
    const at = (daysBack: number) => 84 - (90 - daysBack) * 0.03 + wobble[daysBack % 7];
    if (unit === "day") {
      const points = Array.from({ length: count }, (_, i) => count - 1 - i)
        .filter((back) => back % 5 !== 3)
        .map((back) => ({ date: isoDate(-back), value: at(back), avg: at(back) - wobble[back % 7] }));
      return { metric: "weight", start: isoDate(-(count - 1)), end: isoDate(0), points };
    }
    const step = unit === "week" ? 7 : 30;
    const points = Array.from({ length: count }, (_, i) => {
      const back = (count - 1 - i) * step;
      return { date: isoDate(-back), value: i % 6 === 2 ? null : 84 - (count - i) * 0.2, avg: null };
    });
    return { metric: "weight", start: points[0].date, end: points[points.length - 1].date, points };
  },
  measurement_on: (args) => {
    const back = [0, -1, -2, -4].map((d) => isoDate(d)).indexOf((args as { date: string }).date);
    return back < 0 ? null : 81.2 + back * 0.3;
  },
  measurements_since: () => [],
  measurement_set: () => undefined,
  measurement_delete: () => undefined,
  metric_add: () => undefined,
  metric_update: () => undefined,
  habit_trends: (args) => {
    const { unit, count } = args as { unit: "week" | "month"; count: number };
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const periods = Array.from({ length: count }, (_, i) => {
      const back = count - 1 - i;
      if (unit === "month") return iso(new Date(now.getFullYear(), now.getMonth() - back, 1));
      const monday = new Date(now);
      monday.setDate(now.getDate() - ((now.getDay() + 6) % 7) - back * 7);
      return iso(monday);
    });
    // fixed shapes, so a screenshot does not move between runs
    const series = (per: number, pattern: number[]) =>
      periods.map((_, i) => ({ done: Math.min(per, pattern[i % pattern.length]), total: per }));
    const rules = [
      { rule_key: "walk", title: "{Health} Evening walk", cadence: "daily", buckets: series(7, [3, 4, 2, 5, 3, 4]) },
      { rule_key: "inbox", title: "Empty the inbox", cadence: "weekly", buckets: series(1, [1, 0, 1, 1]) },
      { rule_key: "bills", title: "{Finance} Pay the bills", cadence: "monthly", buckets: series(1, [1]).map((b, i) => (i % 4 === 0 ? b : { done: 0, total: 0 })) },
    ].map((r) => ({
      ...r,
      sum: r.buckets.reduce((a, b) => ({ done: a.done + b.done, total: a.total + b.total }), { done: 0, total: 0 }),
    }));
    const overall = periods.map((_, i) =>
      rules.reduce((a, r) => ({ done: a.done + r.buckets[i].done, total: a.total + r.buckets[i].total }), { done: 0, total: 0 }),
    );
    return { periods, overall, rules };
  },
  daily_streaks: () => [],
  upcoming_events: () => ({
    events: DEMO
      ? [
          { date: isoDate(3), title: "Dentist check-up", time: "08:45", source: "scheduled.yml" },
          { date: isoDate(9), title: "Flight to Lisbon", time: "07:10", source: "scheduled.yml" },
          { date: isoDate(16), title: "Renew the car insurance", time: null, source: "scheduled.yml" },
          { date: isoDate(20), title: "Conference talk: plain files that outlive their apps", time: "14:00", source: "scheduled.yml" },
          { date: isoDate(34), title: "Book club: The Pragmatic Programmer", time: "19:00", source: "scheduled.yml" },
        ]
      : state.scheduled.includes("Conference talk")
        ? [{ date: isoDate(20), title: "Conference talk", time: "14:00", source: "scheduled.yml" }]
        : [],
    ...noErrors,
  }),
  scheduled_edit: (a) => {
    if (a.replacement === null) state.scheduled = "events: []\n";
  },
  // the edit itself is the core's (config_files.rs tests); the window's
  // part is sending the row it opened, checked through __e2eCalls
  recurring_edit: () => undefined,
  schedule_preview: (a) => schedulePreview(String(a.schedule), Number(a.count)),
  recurring_list: () => ({
    rules: DEMO ? demoRules() : [
      {
        schedule: "0 0 * * *",
        every: null,
        from: null,
        description: "Daily care",
        items: ["Water the plants"],
        threshold: 80,
        id: null,
        metrics: [],
        source: "recurring.yml",
        next_occurrence: "2026-10-15 00:00",
      },
    ],
    ...noErrors,
  }),
  birthdays_list: () => ({
    birthdays: [
      {
        name: "Ada",
        date: "12-10",
        year: 1990,
        next_occurrence: isoDate(57),
        days_until: 57,
        turns: 36,
        source: "birthdays.yml",
      },
    ],
    ...noErrors,
  }),
  reminders_overview: () =>
    DEMO
      ? {
          focus: "Finish one thing before starting the next",
          rotation: "cycle",
          every: "1w",
          from: isoDate(-9),
          phrases: [
            "Ship the open-source release",
            "Finish one thing before starting the next",
            "Say no to one meeting a day",
            "Leave the desk at six",
          ],
          // one week each, the 2nd phrase this week: the 3rd and 4th next, the 1st after them
          phrase_spans: [3, 0, 1, 2].map((weeks) => {
            const monday = -((new Date().getDay() + 6) % 7) + weeks * 7;
            return { start: isoDate(monday), end: isoDate(monday + 6) };
          }),
          reminders: [
            { schedule: "0 0 * * 1-5", text: "Step away from the screen for a walk" },
            { schedule: "0 0 * * 1", text: "Plan the week before opening mail" },
            { schedule: "0 0 * * 5", text: "Clear the desk and the downloads folder" },
            { schedule: "0 0 1 * *", text: "Back up the vault to the external drive" },
          ],
          blocks: DEMO_BLOCKS,
          today: isoDate(0),
          today_reminders: ["Step away from the screen for a walk"],
          errors: [],
        }
      : {
          focus: "Ship the open-source release",
          rotation: "weekly",
          every: null,
          from: null,
          phrases: ["Ship the open-source release"],
          phrase_spans: [null],
          reminders: [{ day_type: "workday", text: "Plan the first hour before opening mail" }],
          blocks: [{ from: "09:00", to: "10:00", label: "Deep work" }],
          today: isoDate(0),
          today_reminders: [],
          errors: [],
        },

  // journal and notes
  // newest first, as journal::list_entries returns them
  journal_list: () => [...state.journal.keys()].sort().reverse(),
  journal_open: (a) => ({ date: String(a.date), content: state.journal.get(String(a.date)) ?? "" }),
  journal_save: (a) => {
    state.journal.set(String(a.date), String(a.content));
    return String(a.content);
  },
  journal_search: () => [],
  kb_status: () => ({ root: VAULT, configured: "", unreachable: false }),
  kb_tree: () => kbTree(),
  kb_read: (a) => state.notes.get(String(a.path)) ?? "",
  kb_write: (a) => {
    // ?stamp: the core keeps a header on a saved note, new at every save
    const text = params.has("stamp")
      ? `Last edited: save ${++stamps}\n${String(a.content).replace(/^Last edited: .*\n/, "")}`
      : String(a.content);
    state.notes.set(String(a.path), text);
    return text;
  },
  kb_create: (a) => {
    state.notes.set(String(a.path), "");
    return String(a.path);
  },
  // ?demo: Welcome.md links Ideas, and the journal mentions it, so the
  // note's backlinks panel shows what it does
  kb_backlinks: (a) =>
    DEMO && String(a.path).endsWith("Ideas.md")
      ? {
          links: [{ path: `${VAULT}\\Welcome.md`, name: "Welcome.md", line: 10, preview: "- Link notes with [[Ideas]] and [[Reading notes]]" }],
          mentions: [],
          journal: [{ date: isoDate(-2), line: 3, preview: "Two new [[Ideas]] on the walk: a calmer weekly review, one focus phrase per week", is_link: true }],
          tasks: [],
        }
      : { links: [], mentions: [], journal: [], tasks: [] },
  // the core's search: the first matching line of each note
  kb_search: (a) => {
    const query = String(a.query).trim().toLowerCase();
    if (!query) return [];
    return [...state.notes.entries()].sort().flatMap(([path, content]) => {
      const lines = content.split("\n");
      const index = lines.findIndex((l) => l.toLowerCase().includes(query));
      if (index < 0) return [];
      return [
        {
          path,
          name: path.split("/").pop() ?? path,
          line: index + 1,
          preview: lines[index].trim().slice(0, 120),
        },
      ];
    });
  },

  // sync, backups, about
  google_status: () =>
    params.has("signedin")
      ? { available: true, signed_in: true, email: "e2e@example.com", name: "E2E" }
      : { available: false, signed_in: false, email: null, name: null },
  sync_now: () => ({
    downloaded: 2,
    merged: 0,
    uploaded: 1,
    removed_locally: 0,
    removed_remotely: 0,
    conflicts: 0,
    conflicted_copies: [],
    failed: [],
  }),
  sync_reset_space: () => undefined,
  sync_standing: () => ({ pending: 0, last_pass_at: null, last_error: null }),
  sync_conflicts_list: () => [],
  backups_list: () => ({ db: [], config: [] }),
  third_party_licenses: () => "e2e: no license text",
  diagnostics: () => "e2e diagnostics",
  log_write: () => undefined,
  vault_local_path: () => VAULT,
  widget_launch_target: () => null,
};

/** Plugin commands the window makes on its own (theme, notifications,
 *  updater, app version): answered with what an idle desktop says. */
function plugin(cmd: string): unknown {
  if (cmd === "plugin:app|version") return "0.0.0-e2e";
  if (cmd === "plugin:notification|is_permission_granted") return false;
  // the folder picker answers with ?pick=<path>, or as if cancelled
  if (cmd === "plugin:dialog|open") return params.get("pick");
  return null;
}

/** Every command the page made, for tests that assert a call happened. */
const calls: { cmd: string; args: Args }[] = [];
(window as unknown as { __e2eCalls: typeof calls }).__e2eCalls = calls;

if (state.vault) seed();
mockWindows("main");
mockIPC(
  (cmd, payload) => {
    const args = (payload ?? {}) as Args;
    calls.push({ cmd, args });
    if (cmd.startsWith("plugin:")) return plugin(cmd);
    const failure = failures.get(cmd);
    if (failure !== undefined) {
      if (--failure.left <= 0) failures.delete(cmd);
      throw { kind: failure.kind, message: `e2e: ${cmd} refused (${failure.kind})` };
    }
    const handler = handlers[cmd as keyof Commands] as ((args: Args) => unknown) | undefined;
    if (!handler) throw new Error(`e2e backend: no handler for command "${cmd}"`);
    // the real IPC hands over a serialized copy: returning the fake's own
    // objects would let a later push into `state` show up in the store's
    // snapshot too (a task added to a new list rendered twice)
    const result = handler(args);
    return result === undefined ? result : structuredClone(result);
  },
  { shouldMockEvents: true },
);
