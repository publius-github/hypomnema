import { describe, expect, it } from "vitest";
import { everyFields, everyText, parseEvery, clampEvery } from "./every";

describe("every", () => {
  it("round-trips a rule's every and from", () => {
    const e = parseEvery("2w", "2026-12-09");
    expect(e).toEqual({ n: 2, unit: "w", from: "2026-12-09" });
    expect(everyFields(e)).toEqual({ every: "2w", from: "2026-12-09" });
    expect(everyText("3m", "2026-01-01")).toBe("every 3 months from 2026-01-01");
  });

  it("treats a missing or 1-step every as no thinning", () => {
    expect(everyFields(parseEvery(undefined, undefined))).toEqual({});
    expect(everyFields(parseEvery("1w", "2026-12-09"))).toEqual({});
    expect(everyText(null, null)).toBe("");
  });

  it("starts the count today when no date was given", () => {
    const out = everyFields({ n: 2, unit: "m", from: "" });
    expect(out.every).toBe("2m");
    expect(out.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("keeps the count in 1-52", () => {
    expect(clampEvery("0")).toBe(1);
    expect(clampEvery("99")).toBe(52);
    expect(clampEvery("abc")).toBe(1);
  });
});
