import { useSyncExternalStore } from "react";
import { invoke } from "./ipc";

/**
 * This device's own view choices, kept in the app's private config dir
 * (`device-prefs.json`, src-tauri/src/device_prefs.rs) rather than in the
 * webview's localStorage alone: WebView2 loses localStorage writes when
 * the Windows updater ends the process to run the installer, so a choice
 * kept only there came back as the default after an update.
 *
 * localStorage stays as a synchronous first guess, so the first frame
 * already shows the last choice; `loadDevicePrefs()` then replaces it
 * with the file's word, and a key the file lacks but localStorage has
 * (a choice made before this file existed) is written through to it.
 */

/** Every key that lives here, with its pre-file localStorage name. */
export const DEVICE_PREF_KEYS = [
  "hypomnema.desktop.dayCards",
  "hypomnema.lists.hideChecked",
  "kb-tree-width",
] as const;
export type DevicePrefKey = (typeof DEVICE_PREF_KEYS)[number];

const values = new Map<DevicePrefKey, string>();
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((l) => l());
}

function fromLocalStorage(key: DevicePrefKey): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function toLocalStorage(key: DevicePrefKey, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage unavailable: the file still has it
  }
}

/** The stored value (as the string localStorage used to hold), or null. */
export function getDevicePref(key: DevicePrefKey): string | null {
  return values.has(key) ? values.get(key)! : fromLocalStorage(key);
}

export function setDevicePref(key: DevicePrefKey, value: string) {
  values.set(key, value);
  toLocalStorage(key, value);
  notify();
  void invoke("device_pref_set", { key, value }).catch(() => {
    // logged by invoke; the choice still lasts this session
  });
}

export function subscribeDevicePrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Reads the file once at start; see the module comment. */
export async function loadDevicePrefs(): Promise<void> {
  let stored: Record<string, unknown>;
  try {
    const result: unknown = await invoke("device_prefs_get");
    if (!result || typeof result !== "object") return;
    stored = result as Record<string, unknown>;
  } catch {
    return;
  }
  for (const key of DEVICE_PREF_KEYS) {
    const value = stored[key];
    if (typeof value === "string") {
      values.set(key, value);
      toLocalStorage(key, value);
    } else {
      const legacy = fromLocalStorage(key);
      if (legacy !== null) {
        void invoke("device_pref_set", { key, value: legacy }).catch(() => {});
      }
    }
  }
  notify();
}

export function useDevicePref(key: DevicePrefKey): string | null {
  return useSyncExternalStore(
    subscribeDevicePrefs,
    () => getDevicePref(key),
    () => null,
  );
}
