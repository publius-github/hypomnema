// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { goalDate, mountChart, trendOf, pace, periodStarts, seriesOf, type ChartDef } from "../../plugins/_sdk/chart.js";
import { mountMetricCard } from "../../plugins/_sdk/metric-card.js";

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
      legend: [{ color: "red", label: "over maintenance" }],
      onPick: (d) => picks.push(d),
    });
    const svg = host.querySelector("svg") as SVGSVGElement;
    expect(svg.getAttribute("aria-label")).toBe("Calories: 2 values from 2100 kcal on 7 Dec 2026 to 2600 kcal on 8 Dec 2026");
    // the lines and the colours are named in the legend under the chart, not over it
    expect(svg.querySelector("text")?.textContent).not.toContain("maintenance");
    const legend = host.querySelector("[data-chart-legend]")!;
    expect(legend.textContent).toBe("goal 2000 kcalmaintenance 2400 kcalover maintenance");
    expect(host.textContent).toContain("8 Dec 2026: 2600 kcal");
    expect([...svg.querySelectorAll("circle")].some((c) => c.getAttribute("fill") === "red")).toBe(true);
    svg.dispatchEvent(new MouseEvent("click", { clientX: 10_000 }));
    expect(picks).toEqual(["2026-12-08"]);
    // the picked point sits under the chart with the legend, not over it
    expect(host.firstElementChild!.firstElementChild!.querySelector("svg")).toBe(svg);
    // with onActive the card shows the picked point, the chart keeps only its keys
    const active: (string | null)[] = [];
    chart.update({
      series,
      def: { id: "calories", unit: "kcal", decimals: 0, goal: 2000 },
      unit: "day",
      height: 200,
      goalLabel: "goal 2000 kcal · at this pace ~1 Jan 2027",
      onActive: (p) => active.push(p ? p.date : null),
    });
    expect([...host.querySelectorAll("div")].find((d) => d.textContent === "8 Dec 2026: 2600 kcal")?.hidden).toBe(true);
    expect(host.querySelector("[data-chart-legend]")!.textContent).toBe("goal 2000 kcal · at this pace ~1 Jan 2027");
    const svg2 = host.querySelector("svg") as SVGSVGElement;
    svg2.dispatchEvent(new MouseEvent("click", { clientX: 10_000 }));
    // a second tap on the same point lets it go
    svg2.dispatchEvent(new MouseEvent("click", { clientX: 10_000 }));
    // the update lets go of the point picked before it, then a tap picks one and a second lets it go
    expect(active).toEqual([null, "2026-12-08", null]);
    expect(trendOf({ def: { id: "calories", unit: "kcal", decimals: 0, better: "down" }, latest: { date: "2026-12-08", value: 2600 }, previous: { date: "2026-12-07", value: 2100 } }, null))
      .toEqual({ text: "▲ 500 kcal", tone: "bad", title: "since 7 Dec 2026" });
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
});
