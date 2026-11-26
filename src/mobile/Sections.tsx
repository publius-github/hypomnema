import { Fragment, useRef, type ComponentProps } from "react";
import type { ColumnSection } from "../hooks/useColumnSections";
import SectionBlock, {
  labelInHeader,
  RowLead,
  sectionLine,
} from "../components/ColumnSection";
import { useStripeStyle } from "./stripeStyle";
import { useAppStore } from "../store";
import TaskRow from "./TaskRow";
import Scrubber, { SCRUB_PAD, useScrubber } from "./Scrubber";

type RowExtras = Omit<
  ComponentProps<typeof TaskRow>,
  "task" | "blockIndex" | "lineAbove" | "labelInHeader" | "inCard"
>;

/**
 * A desktop column's sections as phone cards: the same sections, blocks
 * and rows (`useDaySections` / `useListSections`), each section a card
 * like the Lists cards on the page's ground, with the Lists side
 * scrubber - a card is a dash there as in Lists, in its section's
 * colour, and its tasks are dots under it. `extras` adds
 * per-row props the screen owns - a list's Up/Down neighbours, its
 * hidden list chip.
 */
export default function Sections({
  sections,
  extras,
  baseColor = null,
}: {
  sections: ColumnSection[];
  /** an open list's colour: its uncoloured sections' `section` line */
  baseColor?: string | null;
  extras?: (section: ColumnSection, index: number) => RowExtras;
}) {
  const config = useAppStore((s) => s.config);
  const box = useRef<HTMLDivElement>(null);
  const { scrub, onScroll } = useScrubber(box, [sections]);
  const stripeStyle = useStripeStyle();
  return (
    <div className="relative min-h-0 flex-1 bg-surface">
      <div
        ref={box}
        onScroll={onScroll}
        // 8px round the cards; with the scrubber, 8px off its strip
        className={`absolute inset-0 overflow-auto pb-2 pl-2 pt-2 ${
          scrub.scrollable ? SCRUB_PAD : "pr-2"
        }`}
      >
        {sections.map((section) => {
          const line =
            stripeStyle === "section" ? sectionLine(section, baseColor) : null;
          return (
          <SectionBlock
            key={section.key}
            section={section}
            card
            line={line?.css}
          >
            <ul>
              {section.rows.map((row, i) => (
                <Fragment key={row.task.id}>
                  {(row.gapBefore || row.header) && (
                    // px-1 puts a category name on the card's 12px inner edge;
                    // beside a section line it steps 4px right with the boxes
                    <li aria-hidden className={line ? "pl-2 pr-1" : "px-1"}>
                      <RowLead row={row} />
                    </li>
                  )}
                  <TaskRow
                    task={row.task}
                    blockIndex={row.blockIndex}
                    lineAbove={row.lineAbove}
                    labelInHeader={labelInHeader(config, row)}
                    inCard
                    line={line}
                    {...extras?.(section, i)}
                  />
                </Fragment>
              ))}
            </ul>
          </SectionBlock>
          );
        })}
      </div>
      <Scrubber box={box} scrub={scrub} />
    </div>
  );
}
