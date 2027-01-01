import { useLayoutEffect, useRef, useState } from "react";

/** A textarea holds \n only: a \r\n text would never equal what it shows. */
const asShown = (text: string) => text.replace(/\r\n?/g, "\n");

/** Puts `text` in by changing only the part that differs. */
function show(el: HTMLTextAreaElement, text: string) {
  const before = el.value;
  const after = asShown(text);
  if (before === after) return;
  const shorter = Math.min(before.length, after.length);
  let head = 0;
  while (head < shorter && before[head] === after[head]) head++;
  let tail = 0;
  while (
    tail < shorter - head &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  ) {
    tail++;
  }
  el.setRangeText(
    after.slice(head, after.length - tail),
    head,
    before.length - tail,
    "preserve",
  );
}

/**
 * The phone's writing surface: the textarea of the Journal and a note.
 *
 * Its text also changes from outside while it is being written: every
 * autosave comes back with the note's "Last edited" line stamped, and a
 * sync merges in another device's edit. Setting a textarea's `value`
 * throws the caret to the end of the text, so a change from outside is
 * put in as an edit of the part that differs, which leaves the caret and
 * the scroll where they are. Hence uncontrolled: React must not set
 * `value` itself.
 */
export default function WritingArea({
  value,
  onChange,
  className,
  placeholder,
}: {
  value: string;
  /** false: the edit is refused (its entry is still loading) and taken back */
  onChange: (text: string) => void | boolean;
  className: string;
  placeholder?: string;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [initial] = useState(value);

  useLayoutEffect(() => {
    if (area.current) show(area.current, value);
  }, [value]);

  return (
    <textarea
      ref={area}
      defaultValue={initial}
      onChange={(e) => {
        if (onChange(e.target.value) === false) show(e.target, value);
      }}
      // textarea checks spelling by default in the WebView, hence the
      // explicit false. No red underline: tapping one opened Android's
      // suggestion popup over the keyboard, so the word could not be
      // fixed by hand. The keyboard's own suggestions still work.
      spellCheck={false}
      className={`resize-none bg-transparent px-4 py-3 leading-relaxed outline-hidden ${className}`}
      placeholder={placeholder}
    />
  );
}
