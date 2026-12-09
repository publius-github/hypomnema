/** What a plugin page is told about the app's look, read from the
 *  document the app has already themed (store/theme.ts), so a page
 *  follows the theme, the colors.yml overrides and the font size alike. */
export interface PluginTheme {
  dark: boolean;
  /** CSS colors, `rgb(r g b)` */
  colors: Record<string, string>;
  fontFamily: string;
  /** the root font size, e.g. "16px" */
  fontSize: string;
  /** how much of the accent a filled button keeps (the rest is black), e.g. "70%" */
  fillMix: string;
  /** the phone's layout: what the app's own screens switch on there (the
   *  Tracker's `compact`, html.mobile) - less padding, the shorter chart,
   *  text a weight heavier - so a plugin page can follow the same rules */
  compact: boolean;
}

const TOKENS = {
  surface: "--rgb-surface",
  surfaceAlt: "--rgb-surface-alt",
  content: "--rgb-content",
  contentMuted: "--rgb-content-muted",
  accent: "--rgb-accent",
  line: "--rgb-line",
  danger: "--rgb-danger",
  warn: "--rgb-warn",
  info: "--rgb-info",
} as const;

export function readTheme(): PluginTheme {
  const root = document.documentElement;
  const style = getComputedStyle(root);
  const colors: Record<string, string> = {};
  for (const [key, token] of Object.entries(TOKENS)) {
    const triplet = style.getPropertyValue(token).trim();
    if (triplet) colors[key] = `rgb(${triplet})`;
  }
  // the "done" green is a hex (Settings > Appearance can change it), not a triplet
  const done = style.getPropertyValue("--hex-done").trim();
  if (done) colors.done = done;
  return {
    dark: root.classList.contains("dark"),
    colors,
    fontFamily: getComputedStyle(document.body).fontFamily,
    fontSize: style.fontSize,
    fillMix: style.getPropertyValue("--accent-fill-mix").trim() || "100%",
    compact: root.classList.contains("mobile"),
  };
}
