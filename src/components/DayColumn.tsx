import { useDroppable } from "@dnd-kit/core";
import { memo, useMemo } from "react";
import { useAppStore } from "../store";
import { dayLabel } from "../lib/tasks";
import { DayAmbientLines, useDayAmbient } from "./DayAmbient";
import { useDaySections } from "../hooks/useColumnSections";
import TaskCard from "./TaskCard";
import QuickAdd from "./QuickAdd";
import SectionBlock, {
  labelInHeader,
  RowLead,
  sectionLine,
} from "./ColumnSection";
import { useDayCards } from "../lib/dayCards";
import { readable, themeColors } from "../lib/color";

function DayColumn({
  date,
  onOpenTask,
}: {
  date: string;
  onOpenTask: (id: number) => void;
}) {
  // individual selectors: a whole-store subscribe would re-render every
  // column on unrelated state changes (toasts, palette, banners)
  const config = useAppStore((s) => s.config);
  const headerColor = themeColors(config)?.day_header_color;
  const today = useAppStore((s) => s.today);
  const { setNodeRef, isOver } = useDroppable({ id: `day:${date}` });

  const { reminders, schedule } = useDayAmbient(date);

  // cadence sections, then Postponed / Done, waiting / Done / Dropped; tasks are
  // hairline-separated rows sitting flush, the breaks between them are
  // whole separator stripes (GapFill) - the same layout the phone's day
  // screen renders
  const sections = useDaySections(date);
  // the second look: each section a card with the phone's section line
  // (Settings > Tasks); one line object per section, so memo holds on
  // the rows
  const cards = useDayCards();
  const lines = useMemo(
    () => (cards ? sections.map((s) => sectionLine(s)) : null),
    [cards, sections],
  );

  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-0 flex-col rounded-lg border ${
        isOver ? "border-accent" : "border-line"
      } ${
        // the whole column takes the card fill: rows and gaps share one
        // work surface the theme contrasts against the page; as cards,
        // the cards take it and the column is the page between them
        cards ? "bg-surface" : "bg-surface-alt"
      }`}
    >
      <h2
        // one color for every header, Today included: it follows the
        // main text tone (and the day_header_color override); Today is
        // marked by the [Today] suffix and the column tint instead of
        // its own accent color, so color settings behave uniformly
        className={`truncate px-2.5 py-2 text-base font-semibold text-content ${
          config?.day_header_centered ? "text-center" : ""
        }`}
        style={
          headerColor ? { color: readable(headerColor, "text") } : undefined
        }
        title={dayLabel(date, today)}
      >
        {dayLabel(date, today)}
      </h2>
      {(reminders.length > 0 || schedule) && (
        <div className="flex flex-col gap-0.5 px-2.5 pb-1.5 text-[0.6875rem] text-content-muted">
          <DayAmbientLines reminders={reminders} schedule={schedule} />
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-2">
        {sections.map((section, i) => (
          <SectionBlock
            key={section.key}
            section={section}
            card={cards}
            dense
            line={lines?.[i]?.css}
          >
            {section.rows.map((row, j) => (
              <div key={row.task.id}>
                {cards ? (
                  // px-1 puts a category name on the card's 12px inset
                  (row.gapBefore || row.header) && (
                    <div className="px-1">
                      <RowLead row={row} />
                    </div>
                  )
                ) : (
                  <RowLead row={row} />
                )}
                <TaskCard
                  task={row.task}
                  onOpen={onOpenTask}
                  blockIndex={row.blockIndex}
                  // every block is framed: its first row also gets
                  // the line above, not only the one below
                  lineAbove={cards ? false : row.lineAbove}
                  labelInHeader={labelInHeader(config, row)}
                  inCard={cards}
                  line={lines?.[i] ?? null}
                  lastInCard={cards && j === section.rows.length - 1}
                />
              </div>
            ))}
          </SectionBlock>
        ))}
        <QuickAdd target={{ scheduled_date: date }} />
      </div>
    </div>
  );
}

export default memo(DayColumn);
