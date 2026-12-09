import { todayISO } from "./tasks";

/** A rule's "every N weeks / months" thinning, as the forms edit it. The
 *  rule holds it as `every: "2w"` plus `from: "YYYY-MM-DD"` (the week or
 *  month the count starts from); n = 1 is "no thinning". */
export type EveryUnit = "w" | "m";

export interface Every {
  n: number;
  unit: EveryUnit;
  from: string;
}

export const NO_EVERY: Every = { n: 1, unit: "w", from: "" };

export function parseEvery(
  every: string | null | undefined,
  from: string | null | undefined,
): Every {
  const m = every?.trim().match(/^(\d{1,2})([wm])$/);
  if (!m) return { ...NO_EVERY };
  return { n: Number(m[1]), unit: m[2] as EveryUnit, from: from ?? "" };
}

/** The rule keys for an Every; nothing for n <= 1. A missing `from`
 *  becomes today, so the count starts from the week or month the rule
 *  was made in. */
export function everyFields(e: Every): { every?: string; from?: string } {
  if (e.n <= 1) return {};
  return { every: `${e.n}${e.unit}`, from: e.from || todayISO() };
}

export function clampEvery(raw: string): number {
  return Math.min(52, Math.max(1, Math.round(Number(raw)) || 1));
}

/** "every 2 weeks from 2026-12-09", or "" when the rule does not thin. */
export function everyText(
  every: string | null | undefined,
  from: string | null | undefined,
): string {
  const e = parseEvery(every, from);
  if (e.n <= 1) return "";
  const unit = e.unit === "w" ? "week" : "month";
  return `every ${e.n} ${unit}s${e.from ? ` from ${e.from}` : ""}`;
}
