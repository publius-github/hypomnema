import {
  groupEntries,
  monthName,
  onThisDay as entriesOnThisDay,
  useEntryFolds,
} from "./entryTree";

/**
 * The Journal's entry index: years and months that fold (the open
 * entry's and the current ones start unfolded - years of daily entries
 * make a flat list endless), each level indented under the one above,
 * and above them the entries written on this calendar day in earlier
 * years.
 */
export default function EntryList({
  dates,
  current,
  today,
  onOpen,
}: {
  /** newest first */
  dates: string[];
  current: string | null;
  today: string;
  onOpen: (date: string) => void;
}) {
  const { expanded, toggle } = useEntryFolds(today, current);
  const anchor = current ?? today;
  const onThisDay = entriesOnThisDay(dates, anchor);
  const years = groupEntries(dates);

  const row = (date: string, label?: string) => (
    <button
      key={date}
      className={`block w-full rounded px-2 py-1 text-left text-sm ${
        current === date
          ? "bg-accent/15 text-accent"
          : "text-content hover:bg-line/40"
      }`}
      onClick={() => onOpen(date)}
    >
      {label ?? date}
      {date === today && " (today)"}
    </button>
  );

  // a year or month row: chevron, label, count of its entries
  const fold = (
    key: string,
    label: string,
    count: number,
    weight: string,
  ) => {
    const open = expanded.has(key);
    return (
      <button
        className={`flex w-full items-center gap-1 rounded-sm px-1 py-1 text-left text-sm ${weight} hover:bg-line/40`}
        aria-expanded={open}
        onClick={() => toggle(key)}
      >
        <span className="w-3 text-content-muted">{open ? "▾" : "▸"}</span>
        {label}
        <span className="ml-auto text-xs font-normal text-content-muted">
          {count}
        </span>
      </button>
    );
  };

  const heading = "pb-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-content-muted";

  return (
    <>
      {onThisDay.length > 0 && (
        <div className="pb-3">
          <div className={heading}>On this day</div>
          {onThisDay.map((date) => {
            const ago = Number(anchor.slice(0, 4)) - Number(date.slice(0, 4));
            return row(date, `${date.slice(0, 4)} · ${ago} yr ago`);
          })}
        </div>
      )}
      <div className={heading}>Entries</div>
      {years.map(({ year, count, months }) => {
        return (
          <div key={year}>
            {fold(year, year, count, "font-semibold")}
            {expanded.has(year) &&
              months.map(({ month, dates: inMonth }) => (
                <div key={month} className="pl-4">
                  {fold(month, monthName(`${month}-01`), inMonth.length, "font-medium")}
                  {expanded.has(month) && (
                    <div className="pb-1 pl-4">
                      {inMonth.map((date) => row(date))}
                    </div>
                  )}
                </div>
              ))}
          </div>
        );
      })}
    </>
  );
}
