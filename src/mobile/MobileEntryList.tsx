import {
  groupEntries,
  monthName,
  onThisDay as entriesOnThisDay,
  useEntryFolds,
} from "../sections/journal/entryTree";
import { ROW, TEXT } from "./controls";

/**
 * The journal's entry browser on the phone: the desktop index's folding
 * years and months (the current ones and the shown entry's start open,
 * the rest folded - a flat list of every day ran off the screen), and the
 * entries written on this day in earlier years above them. Rows are the
 * phone's 44px touch targets.
 */
export default function MobileEntryList({
  dates,
  current,
  today,
  onOpen,
}: {
  /** newest first */
  dates: string[];
  current: string;
  today: string;
  onOpen: (date: string) => void;
}) {
  const { expanded, toggle } = useEntryFolds(today, current);
  const onThisDay = entriesOnThisDay(dates, current);
  const years = groupEntries(dates);

  const row = (date: string, indent: string, label?: string) => (
    <li key={date} className="border-b border-line/60">
      <button
        onClick={() => onOpen(date)}
        className={`w-full text-left ${ROW} ${indent} ${
          date === current ? "bg-accent/15 text-accent" : ""
        }`}
      >
        {label ?? date}
        {date === today && (
          <span className="ml-2 text-xs text-content-muted">today</span>
        )}
      </button>
    </li>
  );

  // a year or month row: chevron, label, count of its entries
  const fold = (
    key: string,
    label: string,
    count: number,
    style: string,
  ) => {
    const open = expanded.has(key);
    return (
      <li key={key} className="border-b border-line/60">
        <button
          aria-expanded={open}
          onClick={() => toggle(key)}
          className={`flex w-full items-center gap-2 text-left ${ROW} ${style}`}
        >
          <span className="w-3 text-content-muted">{open ? "▾" : "▸"}</span>
          {label}
          <span className="ml-auto text-xs font-normal text-content-muted">
            {count}
          </span>
        </button>
      </li>
    );
  };

  const heading =
    "px-4 pb-1 pt-4 text-[0.6875rem] font-semibold uppercase tracking-wider text-content-muted";

  if (dates.length === 0) {
    return (
      <p className={`px-4 py-8 text-center text-content-muted ${TEXT}`}>
        No entries yet.
      </p>
    );
  }

  return (
    <ul>
      {onThisDay.length > 0 && (
        <>
          <li className={heading}>On this day</li>
          {onThisDay.map((date) => {
            const ago = Number(current.slice(0, 4)) - Number(date.slice(0, 4));
            return row(date, "", `${date.slice(0, 4)} · ${ago} yr ago`);
          })}
          <li className={heading}>Entries</li>
        </>
      )}
      {years.map(({ year, count, months }) => [
        fold(year, year, count, "font-semibold"),
        ...(expanded.has(year)
          ? months.flatMap(({ month, dates: inMonth }) => [
              fold(month, monthName(`${month}-01`), inMonth.length, "pl-8 font-medium"),
              ...(expanded.has(month)
                ? inMonth.map((date) => row(date, "pl-14"))
                : []),
            ])
          : []),
      ])}
    </ul>
  );
}
