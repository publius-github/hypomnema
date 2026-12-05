import type { Section } from "../types";

/** A section id of a plugin's page: `plugin:<id>`. */
export const PLUGIN_SECTION_PREFIX = "plugin:";

export function isPluginSection(section: string): section is `plugin:${string}` {
  return section.startsWith(PLUGIN_SECTION_PREFIX);
}

export function pluginSection(id: string): Section {
  return `${PLUGIN_SECTION_PREFIX}${id}`;
}

export function pluginIdOf(section: string): string {
  return section.slice(PLUGIN_SECTION_PREFIX.length);
}

/** Where a plugin's file is served from (`hyplugin://`, plugins.rs).
 *  WebView2 serves a custom scheme as http://<scheme>.localhost. */
export function pluginUrl(id: string, file: string): string {
  const base = /Windows/i.test(navigator.userAgent)
    ? "http://hyplugin.localhost"
    : "hyplugin://localhost";
  return `${base}/${id}/${file}`;
}
