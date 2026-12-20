import { useAppStore } from "../store";
import { addDaysISO, daysBetweenISO } from "../lib/tasks";
import { DatePick } from "./dateFields";

/** The date field beside the ‹ / › arrows of a page that steps through
 *  days (the day grid, the Journal): the app's one DatePick, small. */
export const DATE_JUMP_FIELD = "input w-28 px-1.5 py-0.5 text-xs";

/**
 * Date picker in the grid header (Dashboard and Days): picking a date
 * jumps the grid so that date becomes the first visible column, past or
 * future. Its value always mirrors the current first column.
 */
export default function DateJump() {
  const today = useAppStore((s) => s.today);
  const gridOffset = useAppStore((s) => s.gridOffset);
  const setGridOffset = useAppStore((s) => s.setGridOffset);

  return (
    <DatePick
      className={DATE_JUMP_FIELD}
      title="Jump to a date"
      value={addDaysISO(today, gridOffset)}
      onChange={(date) => date && setGridOffset(daysBetweenISO(today, date))}
    />
  );
}
