import { setDevicePref, useDevicePref } from "./devicePrefs";

/**
 * The desktop day column's second look (Settings > Tasks > Section cards):
 * every section a card with the phone's section line, as on the phone's
 * day screen, instead of plates and stripes. Off by default: plates and
 * stripes stay the first look. Kept on the device, not in the config.
 */
const KEY = "hypomnema.desktop.dayCards";

export function setDayCards(next: boolean) {
  setDevicePref(KEY, next ? "1" : "0");
}

export function useDayCards(): boolean {
  return useDevicePref(KEY) === "1";
}
