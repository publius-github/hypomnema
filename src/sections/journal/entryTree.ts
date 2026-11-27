import { useEffect, useState } from "react";

/** "2026-10-03" -> "October" */
export const monthName = (date: string) =>
  new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, 1)
    .toLocaleDateString("en-US", { month: "long" });

export type EntryYear = {
  year: string;
  count: number;
  months: { month: string; dates: string[] }[];
};

/** Newest-first dates grouped into years and their months, same order. */
export function groupEntries(dates: string[]): EntryYear[] {
  const years: EntryYear[] = [];
  for (const date of dates) {
    const year = date.slice(0, 4);
    const month = date.slice(0, 7);
    let y = years[years.length - 1];
    if (y?.year !== year) {
      y = { year, count: 0, months: [] };
      years.push(y);
    }
    let m = y.months[y.months.length - 1];
    if (m?.month !== month) {
      m = { month, dates: [] };
      y.months.push(m);
    }
    m.dates.push(date);
    y.count++;
  }
  return years;
}

/** Earlier years' entries written on the anchor's calendar day. */
export const onThisDay = (dates: string[], anchor: string) =>
  dates.filter((d) => d.slice(5) === anchor.slice(5) && d < anchor);

/**
 * Which years and months of the entry index are unfolded: the current
 * ones and the open entry's start unfolded - years of daily entries make
 * a flat list endless - and opening an entry of a folded one unfolds it.
 * One set for both levels: a year key is "2026", a month key "2026-10".
 */
export function useEntryFolds(today: string, current: string | null) {
  const [expanded, setExpanded] = useState(() => {
    const keys = new Set([today.slice(0, 4), today.slice(0, 7)]);
    if (current) keys.add(current.slice(0, 4)).add(current.slice(0, 7));
    return keys;
  });
  useEffect(() => {
    if (!current) return;
    const year = current.slice(0, 4);
    const month = current.slice(0, 7);
    setExpanded((prev) =>
      prev.has(year) && prev.has(month)
        ? prev
        : new Set(prev).add(year).add(month),
    );
  }, [current]);
  const toggle = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  return { expanded, toggle };
}
