/**
 * The colors a task, a list or a group can be marked with from the
 * swatches: the desktop task dialog and the phone's editors offer these
 * five. A list or group colored on the desktop may hold any other color
 * (its dialog has a free picker); the phone's swatches keep and show it
 * rather than drop it.
 */
export const SWATCHES = [
  { hex: "#ef4444", name: "red" },
  { hex: "#f59e0b", name: "amber" },
  { hex: "#22c55e", name: "green" },
  { hex: "#3b82f6", name: "blue" },
  { hex: "#a855f7", name: "purple" },
] as const;

/** The swatch's name for a color, or null for one outside the palette. */
export function swatchName(hex: string | null): string | null {
  if (!hex) return null;
  return SWATCHES.find((s) => s.hex === hex.toLowerCase())?.name ?? null;
}
