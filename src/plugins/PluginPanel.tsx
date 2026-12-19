import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBackStep } from "../mobile/back";
import { onKeyboard } from "../mobile/keyboard";
import { invoke, type Commands } from "../lib/ipc";
import { useAppStore } from "../store";
import type { PluginInfo } from "../types";
import { answer, CHANNEL, type BridgeDeps, type PluginNav } from "./bridge";
import { readTheme } from "./theme";
import { pluginUrl } from "./url";

/**
 * A plugin's page: its own `index.html` in a sandboxed iframe filling
 * the content area. `sandbox="allow-scripts"` without `allow-same-origin`
 * gives the page an opaque origin, so it cannot reach the app's DOM,
 * storage or IPC; everything it can do goes through the postMessage
 * bridge (`bridge.ts`). A message is heard only from this frame's own
 * window.
 */
/** The page of the plugin `id`: its panel, when it is on here and its
 *  manifest is sound, nothing otherwise (the rail drops the entry). */
/** On the phone the app draws the page's sections in its own bar: `onNav`
 *  hears them, and a new `select` (a section picked there, with a count
 *  so the same one can be picked twice) is passed to the page. */
/** The metric commands that change what the Tracker shows. */
const WRITES_METRICS = new Set(["measurement_set", "measurement_delete", "metric_add", "metric_update"]);

export type NavHooks = {
  onNav: (nav: PluginNav) => void;
  select: { id: string; seq: number } | null;
  /** the page's back steps (an open sheet or screen), as they change */
  onDepth?: (depth: number) => void;
};

export function PluginPage({ id, nav }: { id: string; nav?: NavHooks }) {
  const plugin = useAppStore((s) => s.plugins.find((p) => p.id === id));
  const enabled = useAppStore((s) => s.config?.plugins_enabled.includes(id));
  if (!plugin || plugin.error || !enabled) return null;
  return <PluginPanel plugin={plugin} nav={nav} />;
}

function PluginPanel({ plugin, nav }: { plugin: PluginInfo; nav?: NavHooks }) {
  const onNav = useRef(nav?.onNav);
  onNav.current = nav?.onNav;
  const onDepth = useRef(nav?.onDepth);
  onDepth.current = nav?.onDepth;
  const hasNav = !!nav;
  const frame = useRef<HTMLIFrameElement>(null);
  // the theme moves with these: the document is re-themed whenever the
  // config changes, before this effect runs
  const config = useAppStore((s) => s.config);
  // the page's own back steps (an open sheet, a sub-screen, sdk.js
  // hypomnema.back): while it has any, the phone's back press is handed
  // to the page, one step a press; only the phone has a back button
  const [depth, setDepth] = useState(0);
  const phone = document.documentElement.classList.contains("mobile");

  const post = useCallback((message: Record<string, unknown>) => {
    frame.current?.contentWindow?.postMessage({ channel: CHANNEL, ...message }, "*");
  }, []);

  const deps = useMemo<BridgeDeps>(() => {
    const id = plugin.id;
    return {
      read: (path) => invoke("plugin_storage_read", { id, path }),
      write: (path, content) => invoke("plugin_storage_write", { id, path, content }),
      list: (dir) => invoke("plugin_storage_list", { id, dir }),
      remove: (path) => invoke("plugin_storage_remove", { id, path }),
      theme: readTheme,
      metric: async (command, args) => {
        const result = await invoke(command as keyof Commands, args as never);
        // a value or a definition the plugin wrote shows in the Tracker at once
        if (WRITES_METRICS.has(command)) useAppStore.getState().bumpMetrics();
        return result;
      },
      back: (d) => {
        setDepth(d);
        onDepth.current?.(d);
      },
      nav: hasNav ? (n) => onNav.current?.(n) : undefined,
    };
  }, [plugin.id, hasNav]);

  const select = nav?.select;
  useEffect(() => {
    if (select) post({ type: "nav", id: select.id });
  }, [select, post]);

  useBackStep(phone && depth > 0, () => post({ type: "back" }));

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      void answer(plugin, event.data, deps).then((reply) => {
        if (!reply) return;
        post(reply);
      });
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [plugin, deps, post]);

  useEffect(() => {
    post({ type: "theme", theme: readTheme() });
  }, [config, post]);

  // the keyboard's height: the page's sheets stand on it (keyboard.ts, sdk.js)
  const keyboard = useRef(0);
  useEffect(() => {
    if (!phone) return;
    return onKeyboard((inset) => {
      // measured from the window's bottom; the page ends above the tab bar
      const bottom = frame.current?.getBoundingClientRect().bottom ?? window.innerHeight;
      keyboard.current = Math.max(0, Math.round(inset - (window.innerHeight - bottom)));
      post({ type: "keyboard", inset: keyboard.current });
    });
  }, [phone, post]);

  return (
    <iframe
      ref={frame}
      title={plugin.name}
      sandbox="allow-scripts"
      src={pluginUrl(plugin.id, plugin.entry)}
      onLoad={() => {
        // a page that (re)loaded holds no back steps yet: a depth left from
        // the page before would keep the phone's back press on this page
        setDepth(0);
        onDepth.current?.(0);
        post({ type: "theme", theme: readTheme() });
        post({ type: "keyboard", inset: keyboard.current });
      }}
      className="block h-full w-full border-0"
    />
  );
}
