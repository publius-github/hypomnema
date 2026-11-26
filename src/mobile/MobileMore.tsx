import { useState } from "react";
import { useBackStep } from "./back";
import MobileUpcoming from "./MobileUpcoming";
import MobileReminders from "./MobileReminders";
import MobileCalendar from "./MobileCalendar";
import MobileReview from "./MobileReview";
import { TrackerView } from "../sections/Tracker";
import MobileSettings from "./MobileSettings";
import { BAR, ROW } from "./controls";

type Screen = "upcoming" | "reminders" | "calendar" | "review" | "tracker" | "settings";

const SCREENS: { id: Screen; label: string; hint: string }[] = [
  {
    id: "upcoming",
    label: "Upcoming",
    hint: "Scheduled events, birthdays, recurring rules",
  },
  {
    id: "reminders",
    label: "Reminders",
    hint: "Weekly focus, day reminders, schedule blocks",
  },
  { id: "calendar", label: "Calendar", hint: "The month, to look at" },
  { id: "review", label: "Review", hint: "How the week went" },
  { id: "tracker", label: "Tracker", hint: "Completion trends by week or month" },
  { id: "settings", label: "Settings", hint: "Sync, tasks, notifications, data" },
];

/**
 * The fifth tab, holding the sections that do not earn a permanent seat
 * on a five-slot bar.
 *
 * Day, Lists, Journal and Notes are opened many times a day; a birthday
 * is added twice a year. Giving each its own tab would shrink all of
 * them to fit, which is the trade a phone cannot afford - so the rare
 * ones share one door.
 */
export default function MobileMore() {
  const [screen, setScreen] = useState<Screen | null>(null);
  // the header's right end, where a screen may put its own action
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  useBackStep(screen !== null, () => setScreen(null));

  // Settings draws its own header, so a panel inside it shows one back
  // step rather than two stacked bars
  if (screen === "settings") {
    return <MobileSettings onExit={() => setScreen(null)} />;
  }

  if (screen) {
    const entry = SCREENS.find((s) => s.id === screen);
    return (
      <div className="flex h-full flex-col">
        <header className={`flex items-center gap-2 px-2 ${BAR}`}>
          <button
            onClick={() => setScreen(null)}
            className="px-2 py-1 text-content-muted"
          >
            ‹ More
          </button>
          <span className="font-semibold">{entry?.label}</span>
          <div ref={setHeaderSlot} className="ml-auto flex items-center" />
        </header>
        <div className="min-h-0 flex-1 overflow-auto">
          {screen === "upcoming" && <MobileUpcoming />}
          {screen === "reminders" && <MobileReminders />}
          {screen === "calendar" && <MobileCalendar />}
          {screen === "review" && <MobileReview />}
          {screen === "tracker" && <TrackerView compact headerSlot={headerSlot} />}
        </div>
      </div>
    );
  }

  return (
    <ul>
      {SCREENS.map((entry) => (
        <li key={entry.id} className="border-b border-line/60">
          <button
            onClick={() => setScreen(entry.id)}
            className={`flex w-full items-center justify-between gap-3 text-left ${ROW}`}
          >
            <span className="min-w-0">
              <span className="block">{entry.label}</span>
              <span className="block wrap-break-word text-xs text-content-muted">
                {entry.hint}
              </span>
            </span>
            <span aria-hidden className="shrink-0 text-content-muted">
              ›
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
