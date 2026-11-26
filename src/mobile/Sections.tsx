import { Fragment, useRef, type ComponentProps } from "react";
import type { ColumnSection } from "../hooks/useColumnSections";
import SectionBlock, {
  labelInHeader,
  RowLead,
  sectionLineColor,
} from "../components/ColumnSection";
import { readable } from "../lib/color";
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
}: {
  sections: ColumnSection[];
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
            stripeStyle === "section" ? sectionLineColor(section) : null;
          return (
          <SectionBlock key={section.key} section={section} card>
            {/* the section's one line, on the rows' bar track from the
                first box's top to the last's bottom, unbroken by the
                category headers; a row of another colour lays its own
                bar over it */}
            <ul className="relative">
              {line && (
                <li
                  aria-hidden
                  className="absolute inset-y-2 left-1 w-1 rounded-full"
                  style={{ background: readable(line, "mark") }}
                />
              )}
              {section.rows.map((row, i) => (
                <Fragment key={row.task.id}>
                  {(row.gapBefore || row.header) && (
                    // px-1 puts a category name on the card's 12px inner edge
                    <li aria-hidden className="px-1">
                      <RowLead row={row} />
                    </li>
                  )}
                  <TaskRow
                    task={row.task}
                    blockIndex={row.blockIndex}
                    lineAbove={row.lineAbove}
                    labelInHeader={labelInHeader(config, row)}
                    inCard
                    sectionColor={line}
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
