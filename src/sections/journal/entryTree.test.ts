import { describe, expect, it } from "vitest";
import { groupEntries, onThisDay } from "./entryTree";

describe("groupEntries", () => {
  it("groups newest-first dates into years and months with counts", () => {
    const years = groupEntries([
      "2026-11-27",
      "2026-11-02",
      "2026-10-15",
      "2025-12-31",
    ]);
    expect(years).toEqual([
      {
        year: "2026",
        count: 3,
        months: [
          { month: "2026-11", dates: ["2026-11-27", "2026-11-02"] },
          { month: "2026-10", dates: ["2026-10-15"] },
        ],
      },
      { year: "2025", count: 1, months: [{ month: "2025-12", dates: ["2025-12-31"] }] },
    ]);
  });

  it("keeps earlier years' same-day entries only", () => {
    expect(
      onThisDay(["2026-11-27", "2025-11-27", "2025-11-26", "2024-11-27"], "2026-11-27"),
    ).toEqual(["2025-11-27", "2024-11-27"]);
  });
});
