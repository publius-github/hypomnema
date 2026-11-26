import { Fragment, useEffect, useState, type RefObject } from "react";

/**
 * The phone's side scrubber: a scrollbar that draws what it scrolls as a
 * tree (like `tree`). A triangle marks each heading, a trunk runs down
 * from it and each of its items branches off that trunk; items outside
 * any heading are loose dashes at the root - all where they lie in the
 * content. A finger dragged along the strip scrolls.
 *
 * Below the items, finer content can show as dots: the day's tasks
 * under its section cards, so a long section reads as long.
 *
 * The content marks itself up and the scrubber reads it:
 * - `data-toc` on a heading (`data-folded` when it is folded), with an
 *   optional `data-tri` child the mark is lined up on - for a sticky
 *   header, which slides while stuck, the heading's parent is measured
 *   instead, so the mark stays on the heading's row;
 * - `data-card` on an item, with an optional `data-color` for its dash;
 * - `data-dot` on a piece of an item's content;
 * - `data-nested` on whatever holds a heading's items.
 *
 * Shared by the Lists cards (groups, and their lists as dashes) and the
 * day and list screens (section cards as dashes in the section's colour,
 * their tasks as dots).
 */

export type ScrubMark = {
  key: string;
  kind: "group" | "list" | "dot";
  nested: boolean;
  at: number;
  /** a dash's own colour (a section's), else the muted ink */
  color?: string;
  // a heading's fold, and where its trunk ends (its last item)
  folded?: boolean;
  end?: number;
};

export type ScrubState = {
  top: number;
  size: number;
  marks: ScrubMark[];
  scrollable: boolean;
};

const EMPTY: ScrubState = { top: 0, size: 1, marks: [], scrollable: false };

/** The strip's width; the content keeps 8px off it (`SCRUB_PAD`). */
export const SCRUB_PAD = "pr-[29px]";

function offsetIn(el: HTMLElement, box: HTMLElement) {
  return (
    el.getBoundingClientRect().top -
    box.getBoundingClientRect().top +
    box.scrollTop
  );
}

function markAt(el: HTMLElement, box: HTMLElement) {
  // a dot sits on its row's middle
  if (el.dataset.dot !== undefined)
    return offsetIn(el, box) + el.offsetHeight / 2;
  if (el.dataset.toc === undefined) return offsetIn(el, box);
  const tri = el.querySelector<HTMLElement>("[data-tri]");
  return (
    offsetIn(el.parentElement ?? el, box) +
    (tri ? tri.offsetTop + tri.offsetHeight / 2 : 0)
  );
}

function measure(box: HTMLElement): ScrubState {
  const total = box.scrollHeight;
  const marks: ScrubMark[] = [];
  box
    .querySelectorAll<HTMLElement>("[data-toc], [data-card], [data-dot]")
    .forEach((el, n) => {
      marks.push({
        key: `${n}`,
        kind:
          el.dataset.toc !== undefined
            ? "group"
            : el.dataset.dot !== undefined
              ? "dot"
              : "list",
        nested: el.closest("[data-nested]") !== null,
        folded: el.dataset.folded !== undefined,
        color: el.dataset.color,
        at: total > 0 ? markAt(el, box) / total : 0,
      });
    });
  // a heading's items follow it in the document: its trunk reaches the last
  marks.forEach((m, i) => {
    if (m.kind !== "group") return;
    let j = i + 1;
    while (marks[j]?.kind === "list" && marks[j].nested) j++;
    if (j > i + 1) m.end = marks[j - 1].at;
  });
  return {
    top: total > 0 ? box.scrollTop / total : 0,
    size: total > 0 ? box.clientHeight / total : 1,
    marks,
    scrollable: total > box.clientHeight,
  };
}

/**
 * The scrubber's state for a scrolling box: re-measured on scroll, when
 * `deps` change, and when the box or its content changes size (a fold,
 * subtasks opening).
 */
export function useScrubber(
  box: RefObject<HTMLElement | null>,
  deps: unknown[],
): { scrub: ScrubState; onScroll: () => void } {
  const [scrub, setScrub] = useState<ScrubState>(EMPTY);
  const onScroll = () => {
    if (box.current) setScrub(measure(box.current));
  };
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    setScrub(measure(el));
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setScrub(measure(el)));
    observer.observe(el);
    for (const child of Array.from(el.children)) observer.observe(child);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { scrub, onScroll };
}

/** The strip itself, over the box's right edge; nothing when it fits. */
export default function Scrubber({
  box,
  scrub,
}: {
  box: RefObject<HTMLElement | null>;
  scrub: ScrubState;
}) {
  const [scrubbing, setScrubbing] = useState(false);
  const seek = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = box.current;
    if (!el) return;
    // the track inside the strip, inset 8px top and bottom
    const track =
      e.currentTarget.querySelector<HTMLElement>("[data-track]") ??
      e.currentTarget;
    const rect = track.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    // the thumb centres on the finger
    el.scrollTop = f * el.scrollHeight - el.clientHeight / 2;
  };
  if (!scrub.scrollable) return null;
  return (
    <div
      role="presentation"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setScrubbing(true);
        seek(e);
      }}
      onPointerMove={(e) => scrubbing && seek(e)}
      onPointerUp={() => setScrubbing(false)}
      onPointerCancel={() => setScrubbing(false)}
      className="absolute inset-y-0 right-0 w-[21px] touch-none"
    >
      {/* marks run 5px..16px across: the strip is 21px so they keep 5px
          clear on either side; the track keeps 8px off the fields above
          and below, as the content does, while the whole strip's height
          still takes the finger */}
      <div data-track className="absolute inset-x-0 inset-y-2">
        <span
          aria-hidden
          style={{
            top: `${scrub.top * 100}%`,
            height: `${scrub.size * 100}%`,
            minHeight: "1.5rem",
          }}
          className={`absolute inset-x-0 rounded-md ${
            scrubbing ? "bg-accent/30" : "bg-accent/15"
          }`}
        />
        {scrub.marks.map((m) =>
          m.kind === "group" ? (
            <Fragment key={m.key}>
              {/* a drawn triangle, not a glyph: its left edge lines up
                  with the root items' dashes, as headings sit on the
                  same level as those items */}
              <span
                aria-hidden
                style={{ top: `${m.at * 100}%` }}
                className={`absolute left-[5px] h-0 w-0 -translate-y-1/2 border-solid border-transparent ${
                  m.folded
                    ? "border-y-[3px] border-l-[5px] border-l-content"
                    : "border-x-[3px] border-t-[5px] border-t-content"
                }`}
              />
              {m.end !== undefined && (
                <span
                  aria-hidden
                  style={{
                    top: `calc(${m.at * 100}% + 3px)`,
                    height: `calc(${(m.end - m.at) * 100}% - 3px)`,
                  }}
                  className="absolute left-2 w-px bg-content-muted/35"
                />
              )}
            </Fragment>
          ) : m.kind === "dot" ? (
            // 2px and grey, centred under the dashes: finer than a
            // dash, and not the coloured dot a card's header carries
            <span
              key={m.key}
              aria-hidden
              style={{ top: `${m.at * 100}%` }}
              className="absolute left-2 h-0.5 w-0.5 -translate-y-1/2 rounded-full bg-content-muted/60"
            />
          ) : (
            <span
              key={m.key}
              aria-hidden
              style={{
                top: `${m.at * 100}%`,
                ...(m.color ? { background: m.color } : {}),
              }}
              className={`absolute h-px -translate-y-1/2 bg-content-muted ${
                m.nested ? "left-2 w-2" : "left-[5px] w-2"
              }`}
            />
          ),
        )}
      </div>
    </div>
  );
}
