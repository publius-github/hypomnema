// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { goalDate, mountChart, pace, periodStarts, seriesOf } from "../../plugins/_sdk/chart.js";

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
});
