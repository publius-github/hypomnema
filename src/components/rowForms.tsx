// Shared atoms for the inline row-editing pattern used by the
// Scheduled/Birthdays/Recurring lists.

export function DeleteRowButton({
  onDelete,
}: {
  onDelete: (e: React.MouseEvent) => void;
}) {
  return (
    <button
      className="shrink-0 self-center rounded-sm px-2 py-1 text-lg leading-none text-content-muted opacity-0 hover:text-danger focus-visible:opacity-100 group-hover:opacity-100"
      title="Delete"
      aria-label="Delete"
      onClick={onDelete}
    >
      &#215;
    </button>
  );
}

/**
 * ↑ ↓ for a row of an ordered list (Settings' section and group order, the
 * focus phrases). The clicks do not reach the row, so a row that opens its
 * editor on click keeps doing so everywhere else.
 */
export function MoveButtons({
  index,
  count,
  onMove,
}: {
  index: number;
  count: number;
  onMove: (index: number, by: -1 | 1) => void;
}) {
  const button = (by: -1 | 1, label: string, glyph: string, disabled: boolean) => (
    <button
      type="button"
      className="btn-ghost px-2 py-0.5 text-xs disabled:opacity-30"
      disabled={disabled}
      title={label}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onMove(index, by);
      }}
    >
      {glyph}
    </button>
  );
  return (
    <>
      {button(-1, "Move up", "↑", index === 0)}
      {button(1, "Move down", "↓", index === count - 1)}
    </>
  );
}

export function EditFormButtons({ onCancel }: { onCancel: () => void }) {
  return (
    <span className="flex shrink-0 gap-1">
      <button type="submit" className="btn-primary px-3 py-1 text-xs">
        Save
      </button>
      <button
        type="button"
        className="rounded-md border border-line px-3 py-1 text-xs text-content-muted hover:text-content"
        onClick={onCancel}
      >
        Cancel
      </button>
    </span>
  );
}
