import { describe, expect, it } from "vitest";
import { buildEvery, buildSchedule, parseSchedule } from "./ScheduleBuilder";

describe("schedule builder", () => {
  it("round-trips the simple patterns", () => {
    for (const cron of [
      "0 0 * * *",
      "0 0 * * 1,3",
      "0 0 15 * *",
      "0 0 * * 1#1",
      "0 0 * * 1#1,1#3,5#1,5#3",
      "0 0 * * 5L",
    ]) {
      const s = parseSchedule(cron);
      expect(s.mode, cron).toBe("simple");
      expect(buildSchedule(s), cron).toBe(cron);
    }
  });

  it("opens a pattern it cannot build in cron mode, unchanged", () => {
    for (const cron of ["0 0 * * 1#1,5#2", "30 8 * * 1-5"]) {
      const s = parseSchedule(cron);
      expect(s.mode).toBe("cron");
      expect(buildSchedule(s)).toBe(cron);
    }
  });

  it("carries every and from, and drops them for a daily rule", () => {
    const s = parseSchedule("0 0 * * 1", "2w", "2026-12-07");
    expect(s.mode).toBe("simple");
    expect(buildEvery(s)).toEqual({ every: "2w", from: "2026-12-07" });
    expect(buildEvery(parseSchedule("0 0 * * *"))).toEqual({});
    // a month step on a weekly cron has no Simple form
    expect(parseSchedule("0 0 * * 1", "3m", "2026-12-07").mode).toBe("cron");
  });
});
