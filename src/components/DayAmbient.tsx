import { useAppStore } from "../store";
import { readable, themeColors } from "../lib/color";
import { currentAndNextBlock } from "../lib/tasks";

/**
 * A day's ambient context from the dashboard context: its day-type
 * reminders and, for today only, the day schedule's current and next
 * block, plus the week's focus phrase. One source for the desktop day
 * column and the phone's day.
 */
export function useDayAmbient(date: string) {
  const dashboard = useAppStore((s) => s.dashboard);
  const today = useAppStore((s) => s.today);
  const reminders =
    dashboard?.days.find((d) => d.date === date)?.reminders ?? [];
  const schedule =
    date === today && dashboard
      ? currentAndNextBlock(dashboard.blocks, new Date())
      : null;
  return { reminders, schedule, focus: dashboard?.focus ?? null };
}

/**
 * The week's focus phrase in a day-grid header (the Dashboard's and the
 * Days page's): centered in the room the header's controls leave, cut
 * short before it would run under them; a click opens weekly-focus.yml.
 */
export function WeekFocus() {
  const focus = useAppStore((s) => s.dashboard?.focus ?? null);
  const focusColor = useAppStore((s) => themeColors(s.config)?.weekly_focus_color);
  return (
    <div className="flex min-w-0 flex-1 justify-center px-3">
      {focus && (
        <button
          className="min-w-0 truncate text-sm font-medium italic text-accent hover:underline"
          style={focusColor ? { color: readable(focusColor, "text") } : undefined}
          title={`${focus} - edit weekly-focus.yml`}
          onClick={() => useAppStore.getState().openConfigFile("weekly-focus.yml")}
        >
          {focus}
        </button>
      )}
    </div>
  );
}

/** The reminder and Now / Next lines of `useDayAmbient`; the caller
 *  owns the box around them (its padding and text size). */
export function DayAmbientLines({
  reminders,
  schedule,
}: Omit<ReturnType<typeof useDayAmbient>, "focus">) {
  const reminderColor = useAppStore((s) => themeColors(s.config)?.reminder_color);
  return (
    <>
      {reminders.map((text, i) => (
        <div
          key={i}
          className="italic"
          style={
            reminderColor
              ? { color: readable(reminderColor, "text") }
              : undefined
          }
        >
          {text}
        </div>
      ))}
      {schedule?.current && (
        <div>
          <span className="font-medium text-accent">Now:</span>{" "}
          {schedule.current.label} (until {schedule.current.to})
        </div>
      )}
      {schedule?.next && (
        <div>
          <span className="font-medium">Next:</span> {schedule.next.label}{" "}
          at {schedule.next.from}
        </div>
      )}
    </>
  );
}
