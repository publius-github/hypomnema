import { describe, expect, it } from "vitest";
import { buildEvery, buildSchedule, describeSchedule, parseSchedule } from "./ScheduleBuilder";
import { reminderOf, reminderState, reminderWhen } from "../lib/reminderSchedule";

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

  it("reads a weekday range as chips", () => {
    const s = parseSchedule("0 0 * * 1-5");
    expect(s.mode).toBe("simple");
    expect([...s.weekdays].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it("says what a schedule means", () => {
    expect(describeSchedule(parseSchedule("0 0 * * *"))).toBe("Every day");
    expect(describeSchedule(parseSchedule("0 0 * * 1,2,3,4,5"))).toBe("Weekly on weekdays");
    expect(describeSchedule(parseSchedule("0 0 * * 3"))).toBe("Weekly on Wed");
    expect(describeSchedule(parseSchedule("0 0 * * 1,3", "2w", "2026-12-14"))).toMatch(
      /^Every 2 weeks on Mon, Wed, counting from /,
    );
    expect(describeSchedule(parseSchedule("0 0 15 * *"))).toBe("Monthly on day 15");
    expect(describeSchedule(parseSchedule("0 0 * * 1#1,1#3"))).toBe("Monthly on the 1st and 3rd Mon");
    expect(describeSchedule(parseSchedule("0 0 * * 5L", "3m", "2026-12-01"))).toMatch(
      /^Every 3 months on the last Fri/,
    );
    expect(describeSchedule({ ...parseSchedule("0 0 * * 1"), weekdays: new Set() })).toBeNull();
  });
});

describe("day reminders on the shared schedule", () => {
  it("opens an older day_type as its weekdays and saves it as a schedule", () => {
    const old = { day_type: "weekend", text: "Rest" };
    expect(reminderWhen(old)).toBe("Weekly on weekends");
    expect(reminderOf(reminderState(old), "Rest")).toEqual({ schedule: "0 0 * * 0,6", text: "Rest" });
    expect(reminderWhen({ day_type: "wed", text: "x" })).toBe("Weekly on Wed");
    expect(reminderWhen({ schedule: "0 0 * * 3", every: "2w", from: "2026-12-14", text: "x" })).toMatch(
      /^Every 2 weeks on Wed/,
    );
  });
});
