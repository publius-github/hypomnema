import type { ReactNode } from "react";
import { useAppStore } from "../store";
import { readable } from "../lib/color";
import {
  categoryChipColor,
  isClosed,
  LIST_GAP_STRIPES,
  listViewPlateStyle,
  tintStyle,
} from "../lib/tasks";
import type { ColumnRow, ColumnSection } from "../hooks/useColumnSections";
import type { AppConfig } from "../types";
import GapFill from "./GapFill";

/** The closed sections: their count is a plain total, never done/total. */
const CLOSED_KEYS = new Set(["postponed", "waiting", "done", "dropped"]);

/**
 * One column section, shared by the desktop columns and the phone's day
 * and list screens: the break before it, the plate - its cadence /
 * closed-section color, the priority tone for Priority, else the neutral
 * fill, its label bold - grown to `list_view_plate_scale` %, then its
 * rows. A plateless section (a list's backlog) gets only the break.
 *
 * The plate can carry the section's count (`section_plate_count`) and
 * stick to the top of the scrolling column (`section_plate_sticky`); a
 * click on it folds the section to the plate, in every column, and the
 * fold is remembered (`folded_sections`) - Done and Dropped start
 * folded. On the phone (`card`) the section is a card instead.
 */
export default function SectionBlock({
  section,
  children,
  card = false,
}: {
  section: ColumnSection;
  children: ReactNode;
  /**
   * The phone's look: the section as a card like the Lists cards -
   * a coloured dot, its label and count over its rows, no plate or
   * stripes (the gap between the cards is the break). A labelled card
   * marks itself as a dash for the side `Scrubber`.
   */
  card?: boolean;
}) {
  const config = useAppStore((s) => s.config);
  const folded = useAppStore(
    (s) =>
      section.label !== null &&
      (s.config?.folded_sections ?? []).includes(section.key),
  );
  const setSectionFold = useAppStore((s) => s.setSectionFold);
  const { label, color, tone, stripes, rows } = section;
  const closedCount = rows.filter((r) => isClosed(r.task.status)).length;
  const count =
    closedCount > 0 && !CLOSED_KEYS.has(section.key)
      ? `${closedCount}/${rows.length}`
      : `${rows.length}`;

  const plate = label !== null && (
    <div
      className={`${
        config?.section_plate_sticky ? "sticky top-0 z-10 bg-surface-alt" : ""
      }`}
    >
      <button
        type="button"
        className={`flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left font-bold ${
          tone === "priority"
            ? "bg-priority-plate text-priority"
            : color
              ? ""
              : "bg-plate text-content"
        }`}
        style={{
          ...(tone === null && color ? tintStyle(color) : {}),
          ...listViewPlateStyle(config),
        }}
        title={folded ? "Show the section" : "Fold the section"}
        onClick={() => setSectionFold(section.key, !folded)}
      >
        <span>{label}</span>
        {(config?.section_plate_count ?? true) && (
          <span className="font-normal tabular-nums">· {count}</span>
        )}
        <span
          className={`h-px flex-1 ${
            tone === "priority" ? "bg-priority/30" : "bg-current opacity-30"
          }`}
        />
        <span className="font-normal opacity-70" aria-hidden>
          {folded ? "▸" : "▾"}
        </span>
      </button>
    </div>
  );

  if (card) {
    // the dot carries the plate's colour; a neutral section (General
    // without a cadence colour) gets a grey one, as its plate is grey
    const dot =
      tone === "priority"
        ? "var(--color-priority)"
        : color
          ? readable(color, "mark")
          : "var(--color-content-muted)";
    return (
      // a labelled card is a dash on the side scrubber, in its colour
      <div
        data-card={label !== null ? "" : undefined}
        data-color={dot}
        className="mb-2 flex flex-col overflow-hidden rounded-xl border border-line bg-surface-alt"
      >
        {label !== null && (
          <button
            type="button"
            onClick={() => setSectionFold(section.key, !folded)}
            title={folded ? "Show the section" : "Fold the section"}
            // pb-1 open: the rows under it bring their own padding; folded,
            // nothing does, so the header pads its bottom as its top
            className={`flex w-full items-center gap-2 px-3 pt-3 text-left ${
              folded ? "pb-3" : "pb-1"
            }`}
          >
            <span
              aria-hidden
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: dot }}
            />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">
              {label}
            </span>
            <span className="shrink-0 text-xs tabular-nums text-content-muted">
              {count}
              {folded ? " ▸" : ""}
            </span>
          </button>
        )}
        {!folded && (
          <div className={label !== null ? "pb-1.5" : "py-1.5"}>
            {children}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      {stripes > 0 && <GapFill stripes={stripes} />}
      {plate}
      {!folded && children}
    </div>
  );
}

/**
 * The colour a section's rows share, when it has one: an open section
 * coloured by its cadence (Daily, Weekly...). Closed blocks wear a plate
 * colour their rows do not carry, Priority its own tone, and a neutral
 * section none - all null. The phone's `section` stripe draws it as one
 * line down the card.
 */
export function sectionLineColor(section: ColumnSection): string | null {
  if (CLOSED_KEYS.has(section.key) || section.tone === "priority") return null;
  return section.color;
}

/**
 * What goes ahead of a row inside a section: the category break, and
 * under `category_headers` the block's category
 * named once over its first row.
 */
export function RowLead({ row }: { row: ColumnRow }) {
  const config = useAppStore((s) => s.config);
  const hue = useAppStore((s) =>
    row.header && !row.headerBlank
      ? categoryChipColor(row.header, s.lists, s.config, row.blockIndex)
      : null,
  );
  const headers = config?.category_headers ?? true;
  return (
    <>
      {row.gapBefore && (
        <GapFill stripes={LIST_GAP_STRIPES.category} />
      )}
      {headers && row.header && row.headerBlank && (
        // no category is not a category: muted, without a chip color
        <div className="truncate px-2 pt-1 text-sm font-bold text-content-muted">
          {row.header}
        </div>
      )}
      {headers && row.header && hue && (
        <div
          className="truncate px-2 pt-1 text-sm font-bold"
          style={{ color: readable(hue, "text") }}
        >
          {row.header}
        </div>
      )}
    </>
  );
}

/**
 * The row's own category chip is redundant when its block header
 * already names it.
 */
export function labelInHeader(
  config: AppConfig | null,
  row: Pick<ColumnRow, "blocks" | "label">,
): boolean {
  return (config?.category_headers ?? true) && row.blocks && row.label !== null;
}
