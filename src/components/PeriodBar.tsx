import { CHOICE, choiceTone } from "../mobile/controls";

/**
 * The period switch over the Tracker's charts: days, weeks or months as one
 * segmented control with buttons of one width, and how many of them in a
 * dropdown beside it. On the phone (`compact`) the pair spans the row, the
 * dropdown taking what the buttons leave. Mirror: plugins/_sdk/base.css
 * `.period-bar` (the Calories charts use it). On the phone the words wear
 * the phone's one switch look (controls.tsx CHOICE), as Lists/Checklists.
 */
export default function PeriodBar<U extends string>({
  label,
  units,
  unit,
  unitLabel,
  onUnit,
  ranges,
  count,
  rangeLabel,
  onCount,
  compact,
}: {
  /** names the pair for a screen reader: "Metric" gives "Metric period", "Metric range" */
  label: string;
  units: readonly U[];
  unit: U;
  unitLabel: (u: U) => string;
  onUnit: (u: U) => void;
  ranges: readonly number[];
  count: number;
  rangeLabel: (n: number) => string;
  onCount: (n: number) => void;
  compact: boolean;
}) {
  return (
    <div className={`touch-controls flex items-center gap-2 ${compact ? "w-full" : ""}`}>
      {/* a grid of equal columns: the three words take one width, the selected fill keeps the rounded ends */}
      <div
        className={`grid shrink-0 auto-cols-fr grid-flow-col ${compact ? "gap-1" : "overflow-hidden rounded-md border border-line"}`}
        role="group"
        aria-label={`${label} period`}
      >
        {units.map((u) => (
          <button
            key={u}
            aria-pressed={unit === u}
            className={
              compact
                ? `px-3 py-1.5 text-center ${CHOICE} ${choiceTone(unit === u)}`
                : `px-3 py-1 text-center text-xs ${unit === u ? "bg-accent-fill text-white" : "text-content-muted"}`
            }
            onClick={() => onUnit(u)}
          >
            {unitLabel(u)}
          </button>
        ))}
      </div>
      <select
        aria-label={`${label} range`}
        className={`input text-xs ${compact ? "min-w-0 flex-1" : "w-36"}`}
        value={count}
        onChange={(e) => onCount(Number(e.target.value))}
      >
        {ranges.map((n) => (
          <option key={n} value={n}>
            {rangeLabel(n)}
          </option>
        ))}
      </select>
    </div>
  );
}
