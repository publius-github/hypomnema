import { errorMessage } from "../lib/ipc";
import type { PluginInfo } from "../types";
import type { PluginTheme } from "./theme";

/** The one tag every message between the host and a plugin page carries. */
export const CHANNEL = "hypomnema-plugin";

/** The bridge's version (`HOST_API` in plugins.rs). */
export const API_VERSION = 1;

/** What the bridge needs from the app: the plugin's storage, bound to
 *  the plugin's id by the caller, and the current look. */
export interface BridgeDeps {
  read: (path: string) => Promise<string | null>;
  write: (path: string, content: string) => Promise<void>;
  list: (dir: string) => Promise<string[]>;
  remove: (path: string) => Promise<void>;
  theme: () => PluginTheme;
  /** One of the Tracker's metric commands (`metric_series`, ...), by its Rust name. */
  metric: (command: string, args: Record<string, unknown>) => Promise<unknown>;
  /** How many steps the page can go back by itself (an open sheet, a sub-screen):
   *  while it is above 0 the phone's back press goes to the page instead of the app. */
  back?: (depth: number) => void;
  /** The page's sections for the app's bar; absent where the app keeps the page's own
   *  tabs (the desktop), and the page is told so. */
  nav?: (nav: PluginNav) => void;
}

function navOf(args: Record<string, unknown>): PluginNav {
  const raw = args.sections;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 6) throw new Error("sections must be a list of 1 to 6");
  const sections = raw.map((s, i) => {
    const o = obj(s, `sections[${i}]`);
    const label = text(o.label, `sections[${i}].label`);
    if (!label.trim() || label.length > 24) throw new Error(`sections[${i}].label must be 1 to 24 characters`);
    return { id: text(o.id, `sections[${i}].id`), label };
  });
  const current = text(args.current, "current");
  if (!sections.some((s) => s.id === current)) throw new Error("current must be one of the sections");
  return { sections, current };
}

/** A page's own sections (Dashboard, Library...), which the phone draws in its bar. */
export interface PluginNav {
  sections: { id: string; label: string }[];
  current: string;
}

export type BridgeReply =
  | { channel: typeof CHANNEL; id: number; ok: true; result: unknown }
  | { channel: typeof CHANNEL; id: number; ok: false; error: string };

function text(value: unknown, what: string): string {
  if (typeof value !== "string") throw new Error(`${what} must be a string`);
  return value;
}

function num(value: unknown, what: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${what} must be a number`);
  return value;
}

function obj(value: unknown, what: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${what} must be an object`);
  return value as Record<string, unknown>;
}

/**
 * The Tracker's metrics a plugin with the `metrics` permission may use:
 * their definitions, values and series. It can add and change a metric,
 * never remove one (`metric_update` with no definition is refused), so a
 * plugin's metric stays the user's to delete in the Tracker.
 */
const METRICS: Record<string, [string, (a: Record<string, unknown>) => Record<string, unknown>]> = {
  "metrics.overview": ["metrics_overview", () => ({})],
  "metrics.series": ["metric_series", (a) => ({ metric: text(a.metric, "metric"), unit: text(a.unit, "unit"), count: num(a.count, "count") })],
  "metrics.on": ["measurement_on", (a) => ({ metric: text(a.metric, "metric"), date: text(a.date, "date") })],
  "metrics.since": ["measurements_since", (a) => ({ from: text(a.from, "from") })],
  "metrics.set": ["measurement_set", (a) => ({ metric: text(a.metric, "metric"), date: text(a.date, "date"), value: num(a.value, "value") })],
  "metrics.delete": ["measurement_delete", (a) => ({ metric: text(a.metric, "metric"), date: text(a.date, "date") })],
  "metrics.add": ["metric_add", (a) => ({ def: obj(a.def, "def") })],
  "metrics.update": ["metric_update", (a) => ({ id: text(a.id, "id"), def: obj(a.def, "def (a plugin cannot remove a metric)") })],
};

/**
 * Answers one message from a plugin page. A message that is not a
 * well-formed request is ignored (null); a request the plugin may not
 * make, or that fails, is answered with the reason. Storage needs the
 * `storage` permission here as well as in the Rust commands, so a
 * plugin that did not ask for it is told so instead of getting a
 * generic failure.
 */
export async function answer(
  plugin: PluginInfo,
  message: unknown,
  deps: BridgeDeps,
): Promise<BridgeReply | null> {
  const m = message as {
    channel?: unknown;
    id?: unknown;
    method?: unknown;
    args?: unknown;
  } | null;
  if (!m || m.channel !== CHANNEL || typeof m.id !== "number" || typeof m.method !== "string") {
    return null;
  }
  const id = m.id;
  const args = (m.args && typeof m.args === "object" ? m.args : {}) as Record<string, unknown>;
  try {
    if (m.method.startsWith("storage.") && !plugin.permissions.includes("storage")) {
      throw new Error('the plugin did not ask for the "storage" permission');
    }
    if (m.method.startsWith("metrics.") && !plugin.permissions.includes("metrics")) {
      throw new Error('the plugin did not ask for the "metrics" permission');
    }
    let result: unknown;
    switch (m.method) {
      case "storage.read":
        result = await deps.read(text(args.path, "path"));
        break;
      case "storage.write":
        await deps.write(text(args.path, "path"), text(args.content, "content"));
        result = null;
        break;
      case "storage.list":
        result = await deps.list(args.dir === undefined ? "" : text(args.dir, "dir"));
        break;
      case "storage.remove":
        await deps.remove(text(args.path, "path"));
        result = null;
        break;
      case "theme.get":
        result = deps.theme();
        break;
      case "back.depth": {
        const depth = num(args.depth, "depth");
        if (depth < 0 || !Number.isInteger(depth)) throw new Error("depth must be a whole number, 0 or more");
        deps.back?.(depth);
        result = null;
        break;
      }
      case "nav.set": {
        const nav = navOf(args);
        deps.nav?.(nav);
        // whether the app draws them: the page hides its own tabs only then
        result = !!deps.nav;
        break;
      }
      case "host.info":
        result = { apiVersion: API_VERSION, locale: navigator.language };
        break;
      default: {
        // own keys only: "toString" and the like are not methods
        const metric = Object.hasOwn(METRICS, m.method) ? METRICS[m.method] : undefined;
        if (!metric) throw new Error(`unknown method ${m.method}`);
        result = await deps.metric(metric[0], metric[1](args));
      }
    }
    return { channel: CHANNEL, id, ok: true, result };
  } catch (e) {
    return {
      channel: CHANNEL,
      id,
      ok: false,
      error: errorMessage(e),
    };
  }
}
