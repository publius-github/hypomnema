import { useListSections } from "../hooks/useColumnSections";
import {
  StatusIcon,
  statusBoxClass,
  statusBoxStyle,
} from "../components/StatusMark";
import ListKindMark from "../components/ListKindMark";
import Icon from "../components/icons";
import { clampStyle, isClosed, splitCategory } from "../lib/tasks";
import { readable } from "../lib/color";
import type { List } from "../types";

/** How the Lists tab shows its lists: the index of rows, or cards that
 * preview each list's tasks in one or two columns. */
export type ListsView = "index" | "cards1" | "cards2";

/**
 * TEST VARIANT: one list as a card, Google Keep style - the name and
 * count over the first few open tasks, the rest cut off as "+N". Only a
 * preview: a tap opens the list, nothing on the card is edited in place.
 * Its tasks are the ones the list screen shows as Priority and backlog,
 * in that order (a checklist's ticked items last, muted).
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
  const tasks = sections
    .filter((s) => s.key === "priority" || s.key === "rest")
    .flatMap((s) => s.rows.map((r) => r.task));
  const shown = tasks.slice(0, rows);
  const hidden = tasks.length - shown.length;
  return (
    <button
      onClick={onOpen}
      className="mb-2 block w-full break-inside-avoid overflow-hidden rounded-xl border border-line bg-surface-alt text-left"
    >
      <span className="flex items-center gap-2 px-3 pb-1.5 pt-2.5">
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
      <span className="flex flex-col gap-1.5 px-3 pb-2.5">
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
              className={`min-w-0 flex-1 wrap-break-word text-[0.8125rem] leading-snug ${
                isClosed(task.status) ? "text-content-muted line-through" : ""
              }`}
              style={clampStyle(lines)}
            >
              {task.priority && (
                <Icon
                  name="star"
                  className="mr-1 inline-block h-3 w-3 align-text-top text-priority"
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
