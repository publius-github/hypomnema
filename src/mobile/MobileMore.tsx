import { useState } from "react";
import { useBackStep } from "./back";
import MobileUpcoming from "./MobileUpcoming";
import MobileReminders from "./MobileReminders";
import MobileCalendar from "./MobileCalendar";
import MobileReview from "./MobileReview";
import { TrackerView } from "../sections/Tracker";
import MobileSettings from "./MobileSettings";
import { BAR, ROW } from "./controls";
import { useAppStore } from "../store";
import { PluginPage } from "../plugins/PluginPanel";
import PluginsTab from "../sections/settings/PluginsTab";

type Screen =
  | "upcoming"
  | "reminders"
  | "calendar"
  | "review"
  | "tracker"
  | "plugins"
  | `plugin:${string}`
  | "settings";

const SCREENS: { id: Screen; label: string; hint: string }[] = [
  {
    id: "upcoming",
    label: "Upcoming",
    hint: "Scheduled events, birthdays, recurring rules",
  },
  {
    id: "reminders",
    label: "Reminders",
    hint: "Focus, day reminders, schedule blocks",
  },
  { id: "calendar", label: "Calendar", hint: "The month, to look at" },
  { id: "review", label: "Review", hint: "How the week went" },
  { id: "tracker", label: "Tracker", hint: "Completion trends by week or month" },
  { id: "plugins", label: "Plugins", hint: "Switch the bundled plugins on or off here" },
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
  // each plugin switched on here gets its own entry, above Settings
  const plugins = useAppStore((s) => s.plugins);
  const enabled = useAppStore((s) => s.config?.plugins_enabled);
  const pluginEntries = plugins
    .filter((p) => !p.error && enabled?.includes(p.id))
    .map((p) => ({
      id: `plugin:${p.id}` as Screen,
      label: p.name,
      hint: p.description || "Plugin",
    }));
  const entries = [...SCREENS.slice(0, -1), ...pluginEntries, SCREENS[SCREENS.length - 1]];

  // Settings draws its own header, so a panel inside it shows one back
  // step rather than two stacked bars
  if (screen === "settings") {
    return <MobileSettings onExit={() => setScreen(null)} />;
  }

  if (screen) {
    const entry = entries.find((s) => s.id === screen);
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
          {screen === "plugins" && (
            <div className="flex flex-col gap-3 px-4 py-4">
              <PluginsTab />
            </div>
          )}
          {screen.startsWith("plugin:") && (
            <div className="h-full">
              <PluginPage id={screen.slice("plugin:".length)} />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <ul>
      {entries.map((entry) => (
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
