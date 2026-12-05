import { useEffect, useRef } from "react";
import { errorMessage, invoke } from "../lib/ipc";

// Spike for the plugin sandbox (see .claude-context/plugins-plan.md,
// stage 0). Ctrl+Alt+P opens plugins/_spike in a sandboxed iframe over
// the window; it is the host half of the postMessage bridge, reduced to
// one method. Replaced by the real PluginPanel in stage 1.

const SPIKE_ID = "_spike";

/** WebView2 serves a custom scheme as http://<scheme>.localhost. */
function pluginUrl(path: string): string {
  const base = /Windows/i.test(navigator.userAgent)
    ? "http://hyplugin.localhost"
    : "hyplugin://localhost";
  return `${base}/${path}`;
}

export default function PluginSpike({ onClose }: { onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      const m = e.data as {
        channel?: string;
        id?: number;
        method?: string;
        args?: { path?: string; content?: string };
      } | null;
      if (!m || m.channel !== "hypomnema-plugin") return;
      const reply = (body: { ok: boolean; error?: string }) =>
        frame.current?.contentWindow?.postMessage(
          { channel: "hypomnema-plugin", id: m.id, ...body },
          "*",
        );
      if (m.method !== "storage.write") {
        reply({ ok: false, error: "unknown method" });
        return;
      }
      invoke("plugin_storage_write", {
        id: SPIKE_ID,
        path: String(m.args?.path ?? ""),
        content: String(m.args?.content ?? ""),
      })
        .then(() => reply({ ok: true }))
        .catch((err) => reply({ ok: false, error: errorMessage(err) }));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-surface">
      <div className="flex items-center justify-between border-b border-line px-4 py-2 text-sm">
        <span>Plugin sandbox spike (Ctrl+Alt+P closes)</span>
        <button className="font-semibold" onClick={onClose}>
          Close
        </button>
      </div>
      <iframe
        ref={frame}
        title="Plugin spike"
        sandbox="allow-scripts"
        src={pluginUrl(`${SPIKE_ID}/index.html`)}
        className="min-h-0 flex-1 border-0"
      />
    </div>
  );
}
