import { describe, expect, it } from "vitest";
import {
  dowLabelParts,
  addDaysISO,
  cadenceColor,
  categoryBlockIndex,
  categoryChipColor,
  cadenceKeyOf,
  currentAndNextBlock,
  dayLabel,
  gridDates,
  groupByCadence,
  groupByRecurring,
  nextStatus,
  overdueLabel,
  overdueTimes,
  nextWeekTarget,
  indexRows,
  isoDate,
  orderGroups,
  orderLists,
  orderPanel,
  priorityPatch,
  scopePanel,
  compareListAlpha,
  sortClosedAlpha,
  sortSubtasks,
  splitCategory,
  splitDone,
  weekdayShort,
} from "./tasks";
import { defaultConfig } from "../test/fixtures";
import type {
  AppConfig,
  List,
  ListGroup,
  ScheduleBlock,
  Task,
  TaskStatus,
  ThemeColors,
} from "../types";

function list(overrides: Partial<List>): List {
  return {
    id: 1,
    name: "l",
    sort_order: 0,
    color: null,
    archived: false,
    auto: false,
    favorite: false,
    description: "",
    kind: "todo",
    group_id: null,
    ...overrides,
  };
}

function task(overrides: Partial<Task>): Task {
  return {
    id: 1,
    title: "t",
    description_md: "",
    list_id: null,
    scheduled_date: null,
    time: null,
    status: "todo",
    color: null,
    sort_order: 0,
    parent_task_id: null,
    created_at: "",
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
    ...overrides,
  };
}

describe("overdueTimes", () => {
  it("counts the overdue copy itself and the missed ones before it", () => {
    expect(overdueTimes(task({ overdue: true }))).toBe(1);
    expect(overdueTimes(task({ overdue: true, missed: 2 }))).toBe(3);
    expect(overdueLabel(task({ overdue: true, missed: 2 }))).toBe("Overdue, missed 3 times in a row");
  });
  it("is nothing on a task that is on time or closed", () => {
    expect(overdueTimes(task({}))).toBe(0);
    expect(overdueTimes(task({ overdue: true, missed: 2, status: "done" }))).toBe(0);
  });
});

describe("nextStatus", () => {
  it("cycles todo -> done -> postponed -> waiting -> todo", () => {
    expect(nextStatus("todo")).toBe("done");
    expect(nextStatus("done")).toBe("postponed");
    expect(nextStatus("postponed")).toBe("waiting");
    expect(nextStatus("waiting")).toBe("todo");
  });

  it("brings a dropped task back to todo, never drops by clicking", () => {
    expect(nextStatus("dropped")).toBe("todo");
    const reachable = (["todo", "done", "postponed", "waiting"] as const).map(
      (s) => nextStatus(s),
    );
    expect(reachable).not.toContain("dropped");
  });

  it("keeps checklists a plain toggle", () => {
    expect(nextStatus("todo", true)).toBe("done");
    expect(nextStatus("waiting", true)).toBe("todo");
    expect(nextStatus("dropped", true)).toBe("todo");
  });
});

describe("dayLabel", () => {
  it("writes the full weekday, the ISO date and a Today marker", () => {
    expect(dayLabel("2026-08-29", "2026-08-29")).toBe(
      "Saturday 2026-08-29 [Today]",
    );
    expect(dayLabel("2026-08-31", "2026-08-29")).toBe("Monday 2026-08-31");
    expect(weekdayShort("2026-08-29")).toBe("Sat");
  });
});

describe("splitCategory", () => {
  it("splits a {Category} prefix into a chip label and the text", () => {
    expect(splitCategory("{Home} water plants")).toEqual({
      category: "Home",
      text: "water plants",
    });
    expect(splitCategory("no prefix")).toEqual({
      category: null,
      text: "no prefix",
    });
    expect(splitCategory("{} empty")).toEqual({
      category: null,
      text: "{} empty",
    });
  });
});

describe("priorityPatch", () => {
  it("starring an unscheduled task pins it to today", () => {
    expect(priorityPatch(task({}), true, "2026-08-29")).toEqual({
      priority: true,
      scheduled_date: "2026-08-29",
    });
    expect(
      priorityPatch(task({ scheduled_date: "2026-09-01" }), true, "2026-08-29"),
    ).toEqual({ priority: true });
  });

  it("un-starring a manual list task returns it to its list", () => {
    expect(
      priorityPatch(
        task({ list_id: 5, scheduled_date: "2026-08-29" }),
        false,
        "2026-08-29",
      ),
    ).toEqual({ priority: false, scheduled_date: null });
    // a dated list task goes back to the day it was planned for
    expect(
      priorityPatch(
        task({
          list_id: 5,
          scheduled_date: "2026-12-07",
          origin_date: "2026-12-03",
        }),
        false,
        "2026-12-07",
      ),
    ).toEqual({ priority: false, scheduled_date: "2026-12-03" });
    expect(
      priorityPatch(
        task({ scheduled_date: "2026-08-29" }),
        false,
        "2026-08-29",
      ),
    ).toEqual({ priority: false });
  });
});

describe("date helpers", () => {
  it("adds days across month boundaries", () => {
    expect(addDaysISO("2026-08-30", 3)).toBe("2026-09-02");
  });

  it("names a calendar cell with a 0-based month, zero-padded", () => {
    expect(isoDate(2026, 0, 5)).toBe("2026-01-05");
    expect(isoDate(2026, 11, 31)).toBe("2026-12-31");
  });

  it("builds the rolling window from today", () => {
    expect(gridDates("2026-08-28", 3)).toEqual([
      "2026-08-28",
      "2026-08-29",
      "2026-08-30",
    ]);
  });
});

describe("scopePanel", () => {
  const group = (id: number): ListGroup => ({
    id,
    name: `g${id}`,
    sort_order: id,
    color: null,
  });
  it("keeps one kind of list and the groups holding one, or nothing", () => {
    const lists = [
      list({ id: 1, kind: "todo", group_id: 10 }),
      list({ id: 2, kind: "checklist", group_id: 10 }),
      list({ id: 3, kind: "checklist", group_id: 11 }),
      list({ id: 4, kind: "todo", group_id: null }),
    ];
    const groups = [group(10), group(11), group(12)];
    const todo = scopePanel(lists, groups, "todo");
    expect(todo.lists.map((l) => l.id)).toEqual([1, 4]);
    // 11 holds only a checklist; 12 is empty and shows on both
    expect(todo.groups.map((g) => g.id)).toEqual([10, 12]);
    const checklists = scopePanel(lists, groups, "checklist");
    expect(checklists.lists.map((l) => l.id)).toEqual([2, 3]);
    expect(checklists.groups.map((g) => g.id)).toEqual([10, 11, 12]);
  });
});

describe("groupByRecurring", () => {
  it("merges the cadences into one Recurring section by category, then cadence", () => {
    const groups = groupByRecurring([
      task({ id: 1, cadence: "yearly", title: "{Home} taxes" }),
      task({ id: 2, cadence: "daily", title: "{Home} dishes" }),
      task({ id: 3, cadence: null, title: "call back" }),
      task({ id: 4, cadence: "weekly", title: "{Gym} legs" }),
      task({ id: 5, cadence: "monthly", title: "{Home} filters" }),
      task({ id: 6, cadence: "daily", title: "stretch" }),
      task({ id: 7, origin: "scheduled" }),
    ]);
    expect(groups.map((g) => g.key)).toEqual(["exact", "general", "recurring"]);
    expect(groups[1].tasks.map((t) => t.id)).toEqual([3]);
    // uncategorized first, then Gym, then Home daily -> monthly -> yearly
    expect(groups[2].tasks.map((t) => t.id)).toEqual([6, 4, 2, 5, 1]);
  });

  it("stands where the first cadence stands in the order", () => {
    const groups = groupByRecurring(
      [task({ id: 1, cadence: "monthly" }), task({ id: 2 })],
      ["weekly", "general", "exact", "daily", "monthly", "yearly"],
    );
    expect(groups.map((g) => g.key)).toEqual(["recurring", "general"]);
  });

  it("has no Recurring section without rule tasks", () => {
    expect(groupByRecurring([task({ id: 1 })]).map((g) => g.key)).toEqual([
      "general",
    ]);
  });
});

describe("groupByCadence", () => {
  it("orders groups exact, general, daily, weekly, monthly, yearly", () => {
    const groups = groupByCadence([
      task({ id: 1, cadence: "yearly" }),
      task({ id: 2, cadence: "daily" }),
      task({ id: 3, cadence: null }),
      task({ id: 4, cadence: "weekly" }),
      task({ id: 5, cadence: "monthly" }),
      task({ id: 6, origin: "scheduled" }),
      task({ id: 7, origin: "birthday", cadence: "yearly" }),
    ]);
    expect(groups.map((g) => g.label)).toEqual([
      "Exact date",
      "General",
      "Daily",
      "Weekly",
      "Monthly",
      "Yearly",
    ]);
    expect(groups[0].tasks.map((t) => t.id)).toEqual([6, 7]);
    expect(groups.slice(1).map((g) => g.tasks[0].id)).toEqual([3, 2, 4, 5, 1]);
  });

  it("skips empty groups and puts manual/unknown-cadence tasks in General", () => {
    const groups = groupByCadence([
      task({ id: 1, cadence: "hourly" }),
      task({ id: 2, cadence: "daily" }),
    ]);
    expect(groups.map((g) => g.key)).toEqual(["general", "daily"]);
  });

  it("respects a custom section order and ignores junk in it", () => {
    const groups = groupByCadence(
      [
        task({ id: 1, cadence: "daily" }),
        task({ id: 2 }),
        task({ id: 3, origin: "scheduled" }),
      ],
      ["daily", "typo", "general"],
    );
    expect(groups.map((g) => g.key)).toEqual(["daily", "general", "exact"]);
  });

  it("sorts timed tasks first inside a group, by time then sort_order", () => {
    const groups = groupByCadence([
      task({ id: 1, sort_order: 0 }),
      task({ id: 2, time: "14:00" }),
      task({ id: 3, time: "09:00" }),
    ]);
    expect(groups[0].tasks.map((t) => t.id)).toEqual([3, 2, 1]);
  });
});

describe("cadence colors", () => {
  const config = {
    ...defaultConfig,
    cadence_colors: true,
    dark: {
      ...defaultConfig.dark,
      cadence_color_daily: "#111111",
      cadence_color_weekly: "#222222",
      cadence_color_monthly: "#333333",
      cadence_color_yearly: "#444444",
      cadence_color_exact: "#555555",
    },
  } as AppConfig;

  it("maps scheduled and birthday tasks to the exact key", () => {
    expect(cadenceKeyOf(task({ origin: "scheduled" }))).toBe("exact");
    expect(cadenceKeyOf(task({ origin: "birthday" }))).toBe("exact");
    expect(cadenceKeyOf(task({ origin: "recurring", cadence: "weekly" }))).toBe(
      "weekly",
    );
    expect(cadenceKeyOf(task({ origin: "manual" }))).toBe(null);
  });

  it("resolves configured colors and honors the master toggle", () => {
    expect(cadenceColor(config, "daily")).toBe("#111111");
    expect(cadenceColor(config, "exact")).toBe("#555555");
    expect(cadenceColor(config, "general")).toBe(null);
    expect(cadenceColor(null, "daily")).toBe(null);
    expect(cadenceColor({ ...config, cadence_colors: false }, "daily")).toBe(
      null,
    );
  });
});

describe("sortSubtasks", () => {
  const open = task({ id: 1, sort_order: 2 });
  const done = task({ id: 2, sort_order: 1, status: "done" });

  it("sinks done subtasks when doneLast is on", () => {
    expect(sortSubtasks([done, open], true).map((t) => t.id)).toEqual([1, 2]);
  });

  it("keeps plain order otherwise", () => {
    expect(sortSubtasks([done, open], false).map((t) => t.id)).toEqual([2, 1]);
  });

  it("sorts by title when alpha is on, timed ones first", () => {
    const b = task({ id: 3, sort_order: 1, title: "bread" });
    const a = task({ id: 4, sort_order: 2, title: "Apples" });
    const timed = task({ id: 5, sort_order: 3, title: "zinc", time: "09:00" });
    expect(sortSubtasks([b, a, timed], false).map((t) => t.id)).toEqual([5, 3, 4]);
    expect(sortSubtasks([b, a, timed], false, true).map((t) => t.id)).toEqual([5, 4, 3]);
  });
});

describe("currentAndNextBlock", () => {
  const block = (from: string, to: string, label: string): ScheduleBlock => ({
    from,
    to,
    label,
  });
  const at = (h: number, m: number) => new Date(2026, 7, 28, h, m);

  it("finds the covering block and the next one", () => {
    const blocks = [
      block("09:00", "12:30", "Deep work"),
      block("14:00", "17:00", "Meetings"),
    ];
    const focus = currentAndNextBlock(blocks, at(10, 15));
    expect(focus?.current?.label).toBe("Deep work");
    expect(focus?.next?.label).toBe("Meetings");
    const gap = currentAndNextBlock(blocks, at(13, 0));
    expect(gap?.current).toBeNull();
    expect(gap?.next?.label).toBe("Meetings");
  });

  it("supports a block spanning midnight", () => {
    const blocks = [block("22:00", "06:00", "Night")];
    expect(currentAndNextBlock(blocks, at(23, 30))?.current?.label).toBe(
      "Night",
    );
    expect(currentAndNextBlock(blocks, at(5, 0))?.current?.label).toBe("Night");
    // the current block is not also the next one
    expect(currentAndNextBlock(blocks, at(5, 0))?.next ?? null).toBeNull();
    expect(currentAndNextBlock(blocks, at(12, 0))?.current ?? null).toBeNull();
    expect(currentAndNextBlock(blocks, at(12, 0))?.next?.label).toBe("Night");
  });
});

describe("splitDone", () => {
  const tasks = [
    task({ id: 1, status: "done" }),
    task({ id: 2, status: "todo" }),
    task({ id: 3, status: "postponed" }),
  ];

  it("keeps everything inline by default", () => {
    const { active, postponed, done } = splitDone(tasks, "inline");
    expect(active).toHaveLength(3);
    expect(postponed).toHaveLength(0);
    expect(done).toHaveLength(0);
  });

  it("separates postponed and done in separate mode", () => {
    const { active, postponed, done } = splitDone(tasks, "separate");
    expect(active.map((t) => t.id)).toEqual([2]);
    expect(postponed.map((t) => t.id)).toEqual([3]);
    expect(done.map((t) => t.id)).toEqual([1]);
  });

  it("gives waiting and dropped their own sections", () => {
    const { active, postponed, waiting, done, dropped } = splitDone(
      [
        ...tasks,
        task({ id: 4, status: "waiting" }),
        task({ id: 5, status: "dropped" }),
      ],
      "separate",
    );
    expect(active.map((t) => t.id)).toEqual([2]);
    expect(postponed.map((t) => t.id)).toEqual([3]);
    expect(waiting.map((t) => t.id)).toEqual([4]);
    expect(done.map((t) => t.id)).toEqual([1]);
    expect(dropped.map((t) => t.id)).toEqual([5]);
  });

  it("keeps just-clicked tasks in the section they were shown in", () => {
    // 1 is done but was clicked while shown as todo; 3 is postponed but
    // was clicked while shown in the Done section
    const { active, postponed, done } = splitDone(
      tasks,
      "separate",
      new Map<number, TaskStatus>([
        [1, "todo"],
        [3, "done"],
      ]),
    );
    expect(active.map((t) => t.id)).toEqual([1, 2]);
    expect(postponed).toHaveLength(0);
    expect(done.map((t) => t.id)).toEqual([3]);
  });
});

describe("categoryBlockIndex", () => {
  const cat = (t: Task) => splitCategory(t.title).category;

  it("advances once per category block and never restarts", () => {
    // as a column renders them: Daily block, then Weekly, then Done -
    // the counter runs straight through the section boundaries
    const cards = [
      task({ id: 1, title: "{Work} a" }),
      task({ id: 2, title: "{Work} b" }),
      task({ id: 3, title: "{Home} c" }),
      task({ id: 4, title: "{Errands} d" }),
      task({ id: 5, title: "{Errands} e" }),
    ];
    const index = categoryBlockIndex(cards, cat);
    expect(cards.map((t) => index.get(t.id))).toEqual([0, 0, 1, 2, 2]);
  });

  it("keeps a category's run going across a section boundary", () => {
    const cards = [
      task({ id: 1, title: "{Work} daily" }),
      task({ id: 2, title: "{Work} weekly" }),
    ];
    const index = categoryBlockIndex(cards, cat);
    expect(index.get(2)).toBe(0);
  });

  it("lets uncategorized cards pass without advancing the turn", () => {
    const cards = [
      task({ id: 1, title: "{Work} a" }),
      task({ id: 2, title: "no category" }),
      task({ id: 3, title: "{Work} b" }),
    ];
    const index = categoryBlockIndex(cards, cat);
    expect(index.get(3)).toBe(0);
  });
});

describe("categoryChipColor", () => {
  const config = (
    overrides: Partial<AppConfig>,
    colors: Partial<ThemeColors> = {},
  ) =>
    ({
      ...defaultConfig,
      category_color_mode: "varied",
      ...overrides,
      dark: {
        ...defaultConfig.dark,
        category_color: "#111111",
        category_color_a: "#aaaaaa",
        category_color_b: "#bbbbbb",
        ...colors,
      },
    }) as AppConfig;

  it("paints everything in one color in single mode", () => {
    const c = config({ category_color_mode: "single" });
    expect(categoryChipColor("Work", [], c, 3)).toBe("#111111");
  });

  it("takes turns between the two colors by block index", () => {
    const c = config({ category_color_mode: "alternate" });
    expect(categoryChipColor("Work", [], c, 0)).toBe("#aaaaaa");
    expect(categoryChipColor("Home", [], c, 1)).toBe("#bbbbbb");
    expect(categoryChipColor("Errands", [], c, 2)).toBe("#aaaaaa");
    // the name is irrelevant here: only the position in the column is
    expect(categoryChipColor("Work", [], c, 1)).toBe("#bbbbbb");
  });

  it("gives a name the same hue every time in varied mode", () => {
    const c = config({});
    expect(categoryChipColor("Work", [], c, 0)).toBe(
      categoryChipColor("Work", [], c, 7),
    );
  });

  it("keeps varied chips off the cadence hues", () => {
    const cadence = {
      cadence_color_general: "",
      cadence_color_daily: "#9ca3af",
      cadence_color_weekly: "#4c78e3",
      cadence_color_monthly: "#8b68db",
      cadence_color_yearly: "#c16403",
      cadence_color_exact: "#058a95",
    };
    const avoid = config(
      { cadence_colors: true, category_avoid_cadence_colors: true },
      cadence,
    );
    const names = Array.from({ length: 60 }, (_, i) => `Category ${i}`);
    const used = new Set(names.map((n) => categoryChipColor(n, [], avoid)));
    // the plate colors themselves
    for (const near of ["#4c78e3", "#8b68db", "#c16403", "#058a95"]) {
      expect(used.has(near)).toBe(false);
    }
    const all = config(
      { cadence_colors: true, category_avoid_cadence_colors: false },
      cadence,
    );
    expect(
      new Set(names.map((n) => categoryChipColor(n, [], all))).size,
    ).toBeGreaterThan(used.size);
  });

  it("keeps a list's own color even when it matches a cadence", () => {
    const c = config(
      { cadence_colors: true, category_avoid_cadence_colors: true },
      { cadence_color_monthly: "#a855f7" },
    );
    const lists = [list({ name: "Health", color: "#a855f7" })];
    expect(categoryChipColor("Health", lists, c)).toBe("#a855f7");
  });
});

describe("sortClosedAlpha", () => {
  it("orders by category, then title text, uncategorized first", () => {
    const sorted = sortClosedAlpha([
      task({ id: 1, title: "{Work} zebra" }),
      task({ id: 2, title: "banana" }),
      task({ id: 3, title: "{Home} item 10" }),
      task({ id: 4, title: "{Work} Apple" }),
      task({ id: 5, title: "{Home} item 9" }),
    ]);
    expect(sorted.map((t) => t.id)).toEqual([2, 5, 3, 4, 1]);
  });

  it("uses the given category rule and leaves the input alone", () => {
    const input = [
      task({ id: 1, title: "b", list_id: 2 }),
      task({ id: 2, title: "a", list_id: 1 }),
    ];
    const names: Record<number, string> = { 1: "Zeta", 2: "Alpha" };
    const sorted = sortClosedAlpha(input, (t) => names[t.list_id!]);
    expect(sorted.map((t) => t.id)).toEqual([1, 2]);
    expect(input.map((t) => t.id)).toEqual([1, 2]);
  });
});

describe("nextWeekTarget", () => {
  it("lands on Monday of the following week when reviewing the current week", () => {
    // week of Mon 2026-09-07, reviewed mid-week on Wed
    expect(nextWeekTarget("2026-09-07", "2026-09-09")).toBe("2026-09-14");
  });

  it("clamps to tomorrow when reviewing a past week", () => {
    // week of Mon 2026-08-10 reviewed a month later: its "next Monday"
    // is long gone, the push must not reschedule into the past
    expect(nextWeekTarget("2026-08-10", "2026-09-09")).toBe("2026-09-10");
  });

  it("crosses a year boundary", () => {
    expect(nextWeekTarget("2026-12-28", "2026-12-30")).toBe("2027-01-04");
  });
});

describe("orderPanel", () => {
  const groups: ListGroup[] = [
    { id: 7, name: "Work", sort_order: 1, color: null },
  ];
  const lists = [
    list({ id: 1, name: "Inbox", sort_order: 0 }),
    list({ id: 2, name: "Specs", sort_order: 2, group_id: 7 }),
    list({ id: 3, name: "Bugs", sort_order: 3, group_id: 7 }),
  ];

  it("folds a group's lists behind its tile", () => {
    const panel = orderPanel(lists, groups, [], false);
    expect(
      panel.map((i) => (i.type === "list" ? i.list.name : i.group.name)),
    ).toEqual(["Inbox", "Work"]);
  });

  it("gives every list its own slot and no group slot when flat", () => {
    const panel = orderPanel(lists, groups, [], false, true);
    expect(panel.every((i) => i.type === "list")).toBe(true);
    expect(
      panel.map((i) => (i.type === "list" ? i.list.name : i.group.name)),
    ).toEqual(["Inbox", "Specs", "Bugs"]);
  });
});

describe("indexRows", () => {
  const groups: ListGroup[] = [
    { id: 7, name: "Work", sort_order: 1, color: null },
  ];
  const lists = [
    list({ id: 1, name: "Inbox", sort_order: 0 }),
    list({ id: 2, name: "Specs", sort_order: 2, group_id: 7 }),
    list({ id: 3, name: "Bugs", sort_order: 3, group_id: 7 }),
  ];
  const shape = (rows: ReturnType<typeof indexRows>) =>
    rows.map((r) =>
      r.type === "group"
        ? `> ${r.group.name}`
        : (r.nested ? "  " : "") + r.list.name,
    );

  it("mirrors the folded panel when folded", () => {
    expect(shape(indexRows(lists, groups, [], false, false))).toEqual([
      "Inbox",
      "> Work",
    ]);
  });

  it("hangs a group's members under it when flat", () => {
    expect(shape(indexRows(lists, groups, [], false, true))).toEqual([
      "Inbox",
      "> Work",
      "  Specs",
      "  Bugs",
    ]);
  });
});

describe("dowLabelParts", () => {
  it("stresses the day a listed-days rule fired on", () => {
    // 2026-10-17 is a Saturday
    expect(dowLabelParts("MON,SAT", "2026-10-17")).toEqual([
      { text: "MON", hit: false },
      { text: ",", hit: false },
      { text: "SAT", hit: true },
    ]);
    expect(dowLabelParts("SAT#1,SUN", "2026-10-17")[0]).toEqual({
      text: "SAT#1",
      hit: true,
    });
  });

  it("leaves a single day, a range and EVERYDAY whole", () => {
    for (const label of ["SAT", "MON-FRI", "EVERYDAY"]) {
      expect(dowLabelParts(label, "2026-10-17")).toEqual([
        { text: label, hit: false },
      ]);
    }
    expect(dowLabelParts("MON,SAT", null)).toEqual([
      { text: "MON,SAT", hit: false },
    ]);
  });
});

describe("a ~ name sinks to the bottom of the panel", () => {
  const groups: ListGroup[] = [
    { id: 8, name: "~checklists", sort_order: 0, color: null },
    { id: 9, name: "Work", sort_order: 5, color: null },
  ];
  const lists = [
    list({ id: 1, name: "~Trip", sort_order: 0 }),
    list({ id: 2, name: "Inbox", sort_order: 1 }),
    list({ id: 3, name: "Zoo", sort_order: 2, favorite: true }),
  ];
  const names = (items: ReturnType<typeof orderPanel>) =>
    items.map((i) => (i.type === "list" ? i.list.name : i.group.name));

  it("under every other list and group, in manual and A-Z order alike", () => {
    for (const alpha of [false, true]) {
      // a favorite still leads
      expect(names(orderPanel(lists, groups, [], alpha))[0]).toBe("Zoo");
      expect(names(orderPanel(lists, groups, [], alpha)).slice(-2)).toEqual(
        alpha ? ["~checklists", "~Trip"] : ["~Trip", "~checklists"],
      );
      expect(orderLists(lists, [], alpha).map((l) => l.name).at(-1)).toBe("~Trip");
      expect(orderGroups(groups, alpha).map((g) => g.name)).toEqual([
        "Work",
        "~checklists",
      ]);
    }
  });
});

describe("compareListAlpha", () => {
  it("puts dated tasks first by date and time, then the rest by title", () => {
    const sorted = [
      task({ id: 1, title: "варикоз" }),
      task({ id: 2, title: "Записаться", scheduled_date: "2026-11-18" }),
      task({ id: 3, title: "Аптека", scheduled_date: "2026-11-20" }),
      task({ id: 4, title: "Банк", scheduled_date: "2026-11-18", time: "09:00" }),
      task({ id: 5, title: "Изжога" }),
      task({ id: 6, title: "Будильник", time: "07:00" }),
    ].sort(compareListAlpha);
    expect(sorted.map((t) => t.id)).toEqual([4, 2, 3, 6, 1, 5]);
  });
});

describe("orderLists: a star never pulls a generated task into an auto list", () => {
  const auto = list({ id: 7, name: "06 Self improvement", auto: true });
  const day = "2026-11-18";

  it("hides an auto list holding only starred generated tasks on their day", () => {
    const tasks = [
      task({
        list_id: 7,
        origin: "recurring",
        scheduled_date: day,
        priority: true,
      }),
    ];
    expect(orderLists([auto], tasks, false)).toEqual([]);
  });

  it("keeps an auto list that holds an undated task or a starred manual one", () => {
    const undated = task({ list_id: 7, origin: "recurring" });
    const starredManual = task({
      list_id: 7,
      origin: "manual",
      scheduled_date: day,
      priority: true,
    });
    expect(orderLists([auto], [undated], false)).toEqual([auto]);
    expect(orderLists([auto], [starredManual], false)).toEqual([auto]);
  });
});
