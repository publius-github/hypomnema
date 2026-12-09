import { Toggle } from "../../components/form";
import { useAppStore } from "../../store";
import type { PluginInfo } from "../../types";

/**
 * The plugins this build carries, each with its switch. A plugin that is
 * on adds a page to the left bar (`plugin:<id>` in the page order, where
 * it can be moved or hidden like any other); switching it off takes the
 * page away and keeps what the plugin saved. The switch is this device's:
 * the saved data is in the vault and syncs.
 */
export default function PluginsTab() {
  const plugins = useAppStore((s) => s.plugins);
  const enabled = useAppStore((s) => s.config?.plugins_enabled ?? []);
  const updateConfig = useAppStore((s) => s.updateConfig);

  const set = (plugin: PluginInfo, on: boolean) =>
    void updateConfig({
      plugins_enabled: on
        ? [...enabled, plugin.id]
        : enabled.filter((id) => id !== plugin.id),
    });

  return (
    <>
      <span className="text-xs text-content-muted">
        Plugins add a page: to the left bar on the desktop, to More on the
        phone. Each runs in a sandbox: it sees
        nothing of the app but what it asks for in its manifest, and keeps
        its data in its own folder of the vault (
        <code>.hypomnema/plugins-data/</code>), which syncs with the rest.
        Switching one on or off is a choice of this device.
      </span>
      {plugins.length === 0 && (
        <p className="text-sm text-content-muted">
          This build carries no plugins.
        </p>
      )}
      {plugins.map((plugin) => {
        const on = enabled.includes(plugin.id);
        return (
          <div
            key={plugin.id}
            className="flex flex-col gap-1 rounded-md border border-line px-3 py-2"
          >
            <Toggle
              checked={on}
              label={`${plugin.name}${plugin.version ? ` ${plugin.version}` : ""}`}
              hint={plugin.description || "No description."}
              // a plugin with a broken manifest can be switched off, never on
              onChange={(v) => (v && plugin.error ? undefined : set(plugin, v))}
            />
            {plugin.permissions.length > 0 && (
              <span className="pl-6 text-xs text-content-muted">
                Asks for: {plugin.permissions.join(", ")}
              </span>
            )}
            {plugin.error && (
              <span className="pl-6 text-xs text-danger">
                Cannot be used: {plugin.error}
              </span>
            )}
          </div>
        );
      })}
    </>
  );
}
