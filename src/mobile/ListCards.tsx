import { useRef, type ReactNode } from "react";
import { useListSections } from "../hooks/useColumnSections";
import {
  StatusIcon,
  statusBoxClass,
  statusBoxStyle,
} from "../components/StatusMark";
import ListKindMark from "../components/ListKindMark";
import Icon from "../components/icons";
import {
  cadenceColor,
  cadenceKeyOf,
  clampStyle,
  isClosed,
  isListExact,
  listExactDate,
  splitCategory,
  tintStyle,
  weekdayShort,
} from "../lib/tasks";
import { readable, themeColors } from "../lib/color";
import { useAppStore } from "../store";
import Scrubber, { SCRUB_PAD, useScrubber } from "./Scrubber";
import type { List } from "../types";

/**
 * One list as a card, Google Keep style - the name and
 * count over the first few tasks, the rest cut off as "+N". Only a
 * preview: a tap opens the list, nothing on the card is edited in place.
 * Its tasks are the list screen's, in its order, without the section
 * plates.
 */
export default function ListCard({
  list,
  count,
  rows,
  lines,
  onOpen,
}: {
  list: List;
  /** the index's right-hand figure: open tasks, or ticked/all */
  count: string | number;
  /** how many tasks the card shows before cutting */
  rows: number;
  /** how many lines one task's title may take */
  lines: number;
  onOpen: () => void;
}) {
  const sections = useListSections(list);
  const config = useAppStore((s) => s.config);
  // every status, in the list screen's section order (Priority, the
  // rest, then Postponed / Done, waiting / Done / Dropped), but with no
  // plates: the mark in the box tells the status
  const tasks = sections.flatMap((s) => s.rows.map((r) => r.task));
  const shown = tasks.slice(0, rows);
  // as in the open list (TaskRow): the theme's list date colour, else
  // the task's cadence colour
  const dateColor = (task: (typeof tasks)[number]) =>
    themeColors(config)?.list_date_chip_color ||
    cadenceColor(config, cadenceKeyOf(task));
  const hidden = tasks.length - shown.length;
  return (
    <button
      data-card={list.name}
      // the scrubber's dash in the list's colour, as the Day's sections
      data-color={list.color ? readable(list.color, "mark") : undefined}
      onClick={onOpen}
      className="mb-2 block w-full break-inside-avoid overflow-hidden rounded-xl border border-line bg-surface-alt text-left"
    >
      <span className="flex items-center gap-2 px-3 pb-1.5 pt-3">
        {list.color && (
          <span
            aria-hidden
            style={{ background: readable(list.color, "mark") }}
            className="h-2.5 w-2.5 shrink-0 rounded-full"
          />
        )}
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">
          {list.favorite && <span className="text-accent">★ </span>}
          {list.name}
        </span>
        <ListKindMark list={list} compact phone />
        <span className="shrink-0 text-xs text-content-muted">{count}</span>
      </span>
      <span className="flex flex-col gap-1.5 px-3 pb-3">
        {shown.map((task) => (
          <span key={task.id} className="flex items-start gap-1.5">
            <span
              aria-hidden
              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${statusBoxClass(
                task.status,
              )}`}
              style={statusBoxStyle(task.status)}
            >
              <StatusIcon status={task.status} />
            </span>
            <span
              // a 20px line, so the 16px box at 2px down sits on its middle
              className={`min-w-0 flex-1 wrap-break-word text-[0.8125rem] leading-5 ${
                isClosed(task.status) ? "text-content-muted line-through" : ""
              }`}
              style={clampStyle(lines)}
            >
              {task.priority && (
                <Icon
                  name="star"
                  className="relative -top-px mr-1 inline-block h-3 w-3 align-middle text-priority"
                />
              )}
              {isListExact(task) && listExactDate(task) && (
                <DateChip
                  date={listExactDate(task)!}
                  color={dateColor(task)}
                />
              )}
              {splitCategory(task.title).text}
            </span>
          </span>
        ))}
        {tasks.length === 0 && (
          <span className="text-xs text-content-muted">Nothing open</span>
        )}
        {hidden > 0 && (
          <span className="text-xs text-content-muted">+{hidden} more</span>
        )}
      </span>
    </button>
  );
}

/**
 * What the cards scroll in, with the side scrubber: the Lists index and a
 * group's screen. `deps` re-measures the scrubber when the cards, their
 * folds or their tasks change; a `key` per screen, or the next one would
 * start with the marks of the last.
 */
export function CardScroll({
  deps,
  children,
}: {
  deps: unknown[];
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { scrub, onScroll } = useScrubber(box, deps);
  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={box}
        onScroll={onScroll}
        // 8px each side; with the scrubber, 8px off its strip instead
        className={`h-full overflow-auto pl-2 ${
          scrub.scrollable ? SCRUB_PAD : "pr-2"
        }`}
      >
        {children}
      </div>
      <Scrubber box={box} scrub={scrub} />
    </div>
  );
}

/**
 * The open list's date chip (TaskRow), scaled to the card's 13px type:
 * a dated task looks dated on the card too, not only inside the list.
 */
function DateChip({ date, color }: { date: string; color: string | null }) {
  return (
    <span
      className={`relative -top-px mr-1 inline-block rounded-sm border border-current/50 px-1 align-middle text-[0.6875rem] font-medium leading-[14px] ${
        color ? "" : "bg-info/15 text-info"
      }`}
      style={color ? tintStyle(color) : undefined}
    >
      {weekdayShort(date)} {date}
    </span>
  );
}
