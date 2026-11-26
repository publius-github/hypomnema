import { useSyncExternalStore } from "react";

/**
 * The desktop day column's second look (Settings > Tasks > Section cards):
 * every section a card with the phone's section line, as on the phone's
 * day screen, instead of plates and stripes. Off by default: plates and
 * stripes stay the first look. Kept on the device, not in the config.
 */
const KEY = "hypomnema.desktop.dayCards";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setDayCards(next: boolean) {
  try {
    localStorage.setItem(KEY, next ? "1" : "0");
  } catch {
    // storage unavailable: the choice lasts this session only
  }
  listeners.forEach((l) => l());
}

export function useDayCards(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => false,
  );
}
