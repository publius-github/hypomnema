import { useCallback, useEffect, useState } from "react";
import { useAppStore } from "../store";
import { addDaysISO, daysBetweenISO } from "../lib/tasks";
import { DayAmbientLines, useDayAmbient } from "../components/DayAmbient";
import { useBackStep } from "./back";
import DayHeader, {
  dayLabel,
  HeaderButton,
  SearchIcon,
  SyncIcon,
} from "./DayHeader";
import { useSyncButton } from "./sync";
import { useDaySections } from "../hooks/useColumnSections";
import { useMobileNav } from "./nav";
import Sections from "./Sections";
import { AddBar, Empty } from "./controls";

/**
 * The phone's main screen: one day at a time, swipeable by buttons and a
 * date picker rather than a week-wide grid. The day drives the store's
 * grid offset - the same mechanism the desktop's date jump uses - so the
 * snapshot window follows wherever the day goes, past days included.
 *
 * The task list is the desktop day column's own layout
 * (`useDaySections`): the same cadence sections, plates, separator
 * stripes and Postponed / Done blocks, so a day reads the same on both.
 */
export default function MobileDay() {
  const today = useAppStore((s) => s.today);
  const createTask = useAppStore((s) => s.createTask);
  const offset = useAppStore((s) => s.gridOffset);
  const setGridOffset = useAppStore((s) => s.setGridOffset);
  const { openSearch } = useMobileNav();
  const sync = useSyncButton();

  const date = addDaysISO(today, offset);
  const sections = useDaySections(date);

  // the home-screen widget landed here: today (openDay reset the
  // offset already), and for its + the add field
  const dayOpen = useAppStore((s) => s.dayOpen);
  const [addNow, setAddNow] = useState(false);
  const addOpened = useCallback(() => setAddNow(false), []);
  useEffect(() => {
    if (!dayOpen) return;
    if (dayOpen.add) setAddNow(true);
    useAppStore.setState({ dayOpen: null });
  }, [dayOpen]);
  // hardware back from another day returns to today before the press
  // that closes the app
  useBackStep(offset !== 0, () => setGridOffset(0));

  // the day's ambient context, same sources as the desktop column:
  // weekly focus, this day's reminders, and (today only) the schedule
  const { reminders, schedule, focus } = useDayAmbient(date);

  return (
    <div className="flex h-full flex-col">
      <DayHeader
        date={date}
        today={today}
        onDate={(d) => setGridOffset(daysBetweenISO(today, d))}
        left={
          <HeaderButton label="Search" onClick={openSearch}>
            <SearchIcon />
          </HeaderButton>
        }
        right={
          // a pass on demand, with the last pass's time under the icon:
          // the one place a phone needs to say "am I up to date" is the
          // screen it opens on
          sync.shown && (
            <button
              onClick={sync.run}
              disabled={sync.running}
              aria-label={sync.running ? "Syncing" : "Sync now"}
              title={sync.label}
              className={`flex h-11 w-[3.25rem] flex-col items-center justify-center gap-0.5 ${
                sync.error ? "text-warn" : "text-content-muted"
              } disabled:opacity-50`}
            >
              <span className={sync.running ? "animate-spin" : ""}>
                <SyncIcon />
              </span>
              <span className="text-[0.625rem] leading-none">{sync.label}</span>
            </button>
          )
        }
      />

      {(focus || reminders.length > 0 || schedule) && (
        <div className="flex flex-col gap-0.5 border-b border-line px-4 py-2 text-xs text-content-muted">
          {focus && (
            <div>
              <span className="font-semibold uppercase tracking-wide text-accent">
                Focus{" "}
              </span>
              {focus}
            </div>
          )}
          <DayAmbientLines reminders={reminders} schedule={schedule} />
        </div>
      )}

      {sections.length === 0 ? (
        // flex-1 keeps the foot pinned to the bottom, where it sits
        // whenever the day has tasks - a button that jumps to mid-screen
        // on an empty day moves the one control this screen always has
        <Empty as="p" className="min-h-0 flex-1">
          Nothing scheduled.
        </Empty>
      ) : (
        <Sections sections={sections} />
      )}

      <AddBar
        kinds={[
          {
            id: "task",
            label: "Task",
            placeholder: `New task for ${dayLabel(date, today).toLowerCase()}`,
          },
        ]}
        keepOpen
        openNow={addNow}
        onOpened={addOpened}
        onAdd={(title) => createTask({ title, scheduled_date: date })}
      />
    </div>
  );
}
