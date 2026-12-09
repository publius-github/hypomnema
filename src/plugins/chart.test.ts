// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { goalDate, mountChart, pace, periodStarts, seriesOf, type ChartDef } from "../../plugins/_sdk/chart.js";
import { mountMetricCard, periodRow } from "../../plugins/_sdk/metric-card.js";
import kitSource from "../../plugins/_sdk/kit.js?raw";

describe("plugin chart: the metric chart for plugins", () => {
  it("starts periods the way the backend does: weeks on Monday, months on the 1st", () => {
    expect(periodStarts("day", 3, "2026-12-08")).toEqual(["2026-12-06", "2026-12-07", "2026-12-08"]);
    // 2026-12-08 is a Tuesday
    expect(periodStarts("week", 2, "2026-12-08")).toEqual(["2026-11-30", "2026-12-07"]);
    expect(periodStarts("month", 3, "2026-01-15")).toEqual(["2025-11-01", "2025-12-01", "2026-01-01"]);
  });

  it("builds the day view with a seven-day mean and the week view with gaps", () => {
    const rows = [
      { date: "2026-12-01", value: 80 },
      { date: "2026-12-04", value: 82 },
      { date: "2026-12-08", value: 81 },
    ];
    const days = seriesOf(rows, { unit: "day", count: 14, today: "2026-12-08" });
    expect(days.start).toBe("2026-11-25");
    expect(days.points.map((p) => p.value)).toEqual([80, 82, 81]);
    // 12-08's window is 12-02..12-08: 82 and 81
    expect(days.points[2].avg).toBeCloseTo(81.5);
    const weeks = seriesOf(rows, { unit: "week", count: 3, today: "2026-12-08" });
    expect(weeks.points.map((p) => [p.date, p.value])).toEqual([
      ["2026-11-23", null],
      ["2026-11-30", 81],
      ["2026-12-07", 81],
    ]);
    expect(weeks.end).toBe("2026-12-07");
  });

  it("paces the line from its first point to its last and says when the goal is reached", () => {
    const s = seriesOf(
      [
        { date: "2026-11-01", value: 80 },
        { date: "2026-11-29", value: 78 },
      ],
      { unit: "day", count: 60, today: "2026-11-29" },
    );
    expect(pace(s, false)?.rate).toBeCloseTo(-0.5);
    expect(goalDate("2026-11-29", 78, 76, -0.5)).toBe("2026-12-27");
    expect(goalDate("2026-11-29", 78, 80, -0.5)).toBeNull();
    expect(pace(seriesOf([{ date: "2026-11-01", value: 80 }, { date: "2026-11-03", value: 79 }], { unit: "day", count: 30, today: "2026-11-03" }), false)).toBeNull();
  });

  it("draws the line, the goal and the extra lines, and tints a point", () => {
    const host = document.createElement("div");
    const series = seriesOf([{ date: "2026-12-07", value: 2100 }, { date: "2026-12-08", value: 2600 }], { unit: "day", count: 7, today: "2026-12-08" });
    const picks: string[] = [];
    const chart = mountChart(host, {
      series,
      def: { id: "calories", name: "Calories", unit: "kcal", decimals: 0, goal: 2000 },
      unit: "day",
      height: 200,
      lines: [{ value: 2400, label: "maintenance", color: "red" }],
      dotColor: (p) => (p.value !== null && p.value > 2400 ? "red" : undefined),
      onPick: (d) => picks.push(d),
    });
    const svg = host.querySelector("svg") as SVGSVGElement;
    expect(svg.getAttribute("aria-label")).toBe("Calories: 2 values from 2100 kcal on 7 Dec 2026 to 2600 kcal on 8 Dec 2026");
    expect(host.textContent).toContain("maintenance 2400");
    expect(host.textContent).toContain("8 Dec 2026: 2600 kcal");
    expect([...svg.querySelectorAll("circle")].some((c) => c.getAttribute("fill") === "red")).toBe(true);
    svg.dispatchEvent(new MouseEvent("click", { clientX: 10_000 }));
    expect(picks).toEqual(["2026-12-08"]);
    chart.destroy();
    expect(host.children.length).toBe(0);
  });

  it("draws a metric that says chart: bars as columns, a negative one hanging from zero", () => {
    const host = document.createElement("div");
    const series = seriesOf([{ date: "2026-12-07", value: 5 }, { date: "2026-12-08", value: -3 }], { unit: "day", count: 7, today: "2026-12-08" });
    mountChart(host, { series, def: { id: "balance", chart: "bars" }, unit: "day", height: 200 });
    const rects = [...host.querySelectorAll("svg rect")].map((r) => [Number(r.getAttribute("y")), Number(r.getAttribute("height"))]);
    expect(rects).toHaveLength(2);
    // the positive column ends on the baseline, the negative one starts from it
    expect(rects[0][0] + rects[0][1]).toBeCloseTo(rects[1][0]);
    expect(host.querySelector("svg path")).toBeNull();
  });

  it("draws columns from zero when asked, one per measured day, tinted", () => {
    const host = document.createElement("div");
    const series = seriesOf([{ date: "2026-12-07", value: 2100 }, { date: "2026-12-08", value: 2600 }], { unit: "day", count: 7, today: "2026-12-08" });
    mountChart(host, { series, def: { id: "calories", unit: "kcal", decimals: 0 }, unit: "day", height: 200, bars: true, dotColor: (p) => (p.value !== null && p.value > 2400 ? "red" : undefined) });
    const rects = [...host.querySelectorAll("svg rect")];
    expect(rects).toHaveLength(2);
    expect(rects[1].getAttribute("fill")).toBe("red");
    // the taller column is the taller value, both standing on the same baseline
    const [a, b] = rects.map((r) => [Number(r.getAttribute("y")), Number(r.getAttribute("height"))]);
    expect(b[0]).toBeLessThan(a[0]);
    expect(a[0] + a[1]).toBeCloseTo(b[0] + b[1]);
    expect(host.querySelector("svg path")).toBeNull();
  });
});

describe("plugin metric card: the Tracker's card for a plugin", () => {
  const tick = () => new Promise((r) => setTimeout(r, 0));
  function fakeApi() {
    const defs: Record<string, ChartDef> = { weight: { id: "weight", name: "Weight", unit: "kg", decimals: 1, line: "mean" } };
    const values: Record<string, number> = { "2026-12-01": 80, "2026-12-07": 79 };
    const calls: [string, ...unknown[]][] = [];
    return {
      calls,
      defs,
      values,
      overview: async () => {
        const days = Object.keys(values).sort();
        const last = days[days.length - 1];
        return { metrics: [{ def: defs.weight, latest: last ? { metric: "weight", date: last, value: values[last] } : null, previous: null, mean: last ? values[last] : null }] };
      },
      series: async () => seriesOf(Object.entries(values).map(([date, value]) => ({ date, value })), { unit: "day", count: 30, today: "2026-12-08" }),
      on: async (_m: string, date: string) => values[date] ?? null,
      set: async (m: string, date: string, v: number) => { calls.push(["set", m, date, v]); values[date] = v; },
      delete: async (m: string, date: string) => { calls.push(["delete", m, date]); delete values[date]; },
      update: async (id: string, def: ChartDef) => { calls.push(["update", id, def]); defs[id] = def; },
    };
  }

  it("shows the metric, takes a value, and changes the goal in the form", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const api = fakeApi();
    const changes: string[] = [];
    mountMetricCard(host, { api, id: "weight", unit: "day", count: 30, onChange: (k: string) => changes.push(k) });
    await tick();
    await tick();
    expect(host.textContent).toContain("79.0 kg");
    expect(host.querySelector("svg[role=img]")).toBeTruthy();
    // a value typed with a comma, added
    const value = host.querySelector('input[aria-label="Weight value"]') as HTMLInputElement;
    value.value = "78,5";
    value.dispatchEvent(new Event("input"));
    (host.querySelector("form button[type=submit]") as HTMLButtonElement).click();
    await tick();
    await tick();
    expect(api.calls.filter((c) => c[0] === "set")).toHaveLength(1);
    expect(api.calls[0]).toEqual(["set", "weight", expect.stringMatching(/^\d{4}-\d\d-\d\d$/), 78.5]);
    expect(changes).toContain("values");
    // the form: a goal, and no way to remove the metric
    (host.querySelector('button[aria-label="Edit Weight"]') as HTMLButtonElement).click();
    expect(host.textContent).not.toContain("Remove metric");
    (host.querySelector('input[aria-label="Goal"]') as HTMLInputElement).value = "75";
    host.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
    await tick();
    await tick();
    expect(api.defs.weight.goal).toBe(75);
    expect(changes).toContain("def");
    expect(host.textContent).toContain("goal 75.0 kg");
  });

  it("takes a value on the phone through the Day's add row and a sheet, and deletes it there", async () => {
    document.documentElement.dataset.compact = "";
    new Function(kitSource)();
    try {
      const host = document.createElement("div");
      document.body.append(host);
      const api = fakeApi();
      mountMetricCard(host, { api, id: "weight", unit: "day", count: 30 });
      await tick();
      await tick();
      expect(host.querySelector('input[aria-label="Weight value"]')).toBeNull();
      (host.querySelector(".hk-add-button") as HTMLButtonElement).click();
      const input = document.querySelector(".hk-sheet .hk-input") as HTMLInputElement;
      input.value = "78,5";
      input.dispatchEvent(new Event("input"));
      input.form!.requestSubmit();
      await tick();
      await tick();
      expect(api.calls.filter((c) => c[0] === "set")).toHaveLength(1);
      // today has a value now: the row says so, and the sheet offers to delete it
      expect(host.querySelector(".hk-add-field")?.textContent).toBe("Today: 78.5 kg");
      (host.querySelector(".hk-add-button") as HTMLButtonElement).click();
      const del = [...document.querySelectorAll<HTMLButtonElement>(".hk-sheet .hk-row")].find((b) => b.textContent?.includes("Delete this day's value"))!;
      del.click();
      await tick();
      await tick();
      expect(api.calls.filter((c) => c[0] === "delete")).toHaveLength(1);

      const picked = vi.fn();
      const row = periodRow({ unit: "day", count: 30, onChange: picked });
      expect(row.textContent).toContain("Last 30 days");
      row.click();
      [...document.querySelectorAll<HTMLButtonElement>(".hk-sheet [role=radio]")].find((b) => b.textContent === "Last 26 weeks")!.click();
      expect(picked).toHaveBeenCalledWith("week", 26);
    } finally {
      delete document.documentElement.dataset.compact;
    }
  });
});
