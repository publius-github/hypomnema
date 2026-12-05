import type { StateCreator } from "zustand";
import { invoke } from "../lib/ipc";
import type { PluginInfo } from "../types";
import type { AppState } from "../store";

/** The plugins this build carries (`plugin_list`), manifest problems
 *  included. Which of them are on is `config.plugins_enabled`. */
export interface PluginsSlice {
  plugins: PluginInfo[];
  loadPlugins: () => Promise<void>;
}

export const createPluginsSlice: StateCreator<AppState, [], [], PluginsSlice> = (
  set,
) => ({
  plugins: [],
  loadPlugins: async () => {
    try {
      set({ plugins: await invoke("plugin_list") });
    } catch {
      // logged by invoke; no plugins is a usable app
      set({ plugins: [] });
    }
  },
});
