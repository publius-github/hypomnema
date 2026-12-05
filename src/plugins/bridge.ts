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
}

export type BridgeReply =
  | { channel: typeof CHANNEL; id: number; ok: true; result: unknown }
  | { channel: typeof CHANNEL; id: number; ok: false; error: string };

function text(value: unknown, what: string): string {
  if (typeof value !== "string") throw new Error(`${what} must be a string`);
  return value;
}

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
      case "host.info":
        result = { apiVersion: API_VERSION, locale: navigator.language };
        break;
      default:
        throw new Error(`unknown method ${m.method}`);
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
