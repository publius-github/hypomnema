import type { DayReminder } from "../types";
import {
  buildEvery,
  buildSchedule,
  describeSchedule,
  parseSchedule,
  type BuilderState,
} from "../components/ScheduleBuilder";

/** The weekdays an older `day_type` means, as cron day-of-week numbers. */
const DAY_TYPE_DAYS: Record<string, number[]> = {
  workday: [1, 2, 3, 4, 5],
  weekend: [0, 6],
  mon: [1],
  tue: [2],
  wed: [3],
  thu: [4],
  fri: [5],
  sat: [6],
  sun: [0],
};

/** The builder state for a reminder: its schedule, or what its older
 *  day_type means (so opening one shows the same days as chips, and
 *  saving it writes a schedule). */
export function reminderState(entry: DayReminder): BuilderState {
  if (entry.schedule) return parseSchedule(entry.schedule, entry.every, entry.from);
  const days = DAY_TYPE_DAYS[(entry.day_type ?? "").toLowerCase()] ?? [1, 2, 3, 4, 5];
  return parseSchedule(`0 0 * * ${[...days].sort((a, b) => a - b).join(",")}`);
}

/** A new reminder starts on weekdays: the most common choice. */
export const NEW_REMINDER = () => parseSchedule("0 0 * * 1,2,3,4,5");

/** The entry the builder state and the text make; null when incomplete. */
export function reminderOf(state: BuilderState, text: string): DayReminder | null {
  const schedule = buildSchedule(state);
  if (!schedule || !text.trim()) return null;
  return { schedule, ...buildEvery(state), text: text.trim() };
}

/** When a reminder shows, in words ("Weekly on Mon, Wed"). */
export function reminderWhen(entry: DayReminder): string {
  return describeSchedule(reminderState(entry)) ?? entry.schedule ?? entry.day_type ?? "";
}
