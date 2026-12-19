import { SWATCHES, swatchName } from "../lib/palette";

/**
 * The phone's color pick (a task, a list, a group): "no color" and the
 * palette's five as 36px dots, the chosen one ringed in the accent - one
 * mark for every choice, "no color" included. A color set on the desktop
 * that is not in the palette shows as a dot of its own, chosen, so the
 * row says what the item has and a tap elsewhere is the only way to lose
 * it.
 */
export default function ColorSwatches({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (color: string | null) => void;
}) {
  const custom = value !== null && swatchName(value) === null ? value : null;
  const dot = (
    color: string | null,
    label: string,
    selected: boolean,
  ) => (
    <button
      key={color ?? "none"}
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={label}
      onClick={() => !selected && onChange(color)}
      style={color ? { background: color } : undefined}
      className={`h-9 w-9 rounded-full ${color ? "" : "border border-line"} ${
        selected ? "ring-2 ring-accent ring-offset-2 ring-offset-surface" : ""
      }`}
    />
  );
  return (
    <div role="radiogroup" aria-label="Color" className="flex flex-wrap gap-3">
      {dot(null, "No color", value === null)}
      {SWATCHES.map((s) =>
        dot(s.hex, `Color: ${s.name}`, value?.toLowerCase() === s.hex),
      )}
      {custom && dot(custom, `Color: ${custom}`, true)}
    </div>
  );
}
