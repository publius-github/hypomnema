import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBackStep } from "../mobile/back";
import { invoke, type Commands } from "../lib/ipc";
import { useAppStore } from "../store";
import type { PluginInfo } from "../types";
import { answer, CHANNEL, type BridgeDeps } from "./bridge";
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
export function PluginPage({ id }: { id: string }) {
  const plugin = useAppStore((s) => s.plugins.find((p) => p.id === id));
  const enabled = useAppStore((s) => s.config?.plugins_enabled.includes(id));
  if (!plugin || plugin.error || !enabled) return null;
  return <PluginPanel plugin={plugin} />;
}

function PluginPanel({ plugin }: { plugin: PluginInfo }) {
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
      metric: (command, args) => invoke(command as keyof Commands, args as never),
      back: setDepth,
    };
  }, [plugin.id]);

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

  return (
    <iframe
      ref={frame}
      title={plugin.name}
      sandbox="allow-scripts"
      src={pluginUrl(plugin.id, plugin.entry)}
      onLoad={() => post({ type: "theme", theme: readTheme() })}
      className="block h-full w-full border-0"
    />
  );
}
