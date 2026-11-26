import { useSyncExternalStore } from "react";

/**
 * How a phone row shows its colour, while the two looks are compared on
 * the device (Settings > Tasks > Colour stripe). Kept on the device, not
 * in the config: it is a trial, and one of the two goes once chosen.
 *
 * - `short`: the desktop's mark - a bar the checkbox's height beside it,
 *   not the row's full height.
 * - `section`: one unbroken line down a coloured section (Daily, Weekly
 *   and the like), category headers included; a row whose colour is not
 *   the section's, or a row in a section with none, gets the short bar.
 */
export type StripeStyle = "short" | "section";

const KEY = "hypomnema.phone.stripeStyle";
const listeners = new Set<() => void>();

function read(): StripeStyle {
  try {
    return localStorage.getItem(KEY) === "section" ? "section" : "short";
  } catch {
    return "short";
  }
}

export function setStripeStyle(next: StripeStyle) {
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // storage unavailable: the choice lasts this session only
  }
  listeners.forEach((l) => l());
}

export function useStripeStyle(): StripeStyle {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => "short",
  );
}
