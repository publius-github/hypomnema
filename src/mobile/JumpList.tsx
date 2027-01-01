import type { ReactNode } from "react";
import { TEXT } from "./controls";

export type JumpRow = {
  key: string;
  label: ReactNode;
  /** where the screen stands now: lit */
  active?: boolean;
  onSelect: () => void;
};

export type JumpGroup = {
  key: string;
  /** the head over the rows; without one the rows stand at the edge themselves */
  title?: ReactNode;
  /** the group is a place too: its head is a button like the rows */
  onSelect?: () => void;
  rows: JumpRow[];
};

/**
 * The phone's tree of places to jump to (the Tracker's Jump to, the Lists
 * index's Go to): the group heads are no smaller than their rows and sit
 * at the edge, the rows indented under them; a rule parts each group from
 * what is above it.
 */
export default function JumpList({ groups }: { groups: JumpGroup[] }) {
  return (
    <div className={TEXT}>
      {groups.map((group) => (
        <div key={group.key} className="border-t border-line pb-2 pt-1">
          {group.title !== undefined &&
            (group.onSelect ? (
              <button
                className="flex min-h-12 w-full items-center px-4 text-left font-semibold active:bg-line/40"
                onClick={group.onSelect}
              >
                {group.title}
              </button>
            ) : (
              <div className="px-4 pb-1 pt-2 font-semibold">{group.title}</div>
            ))}
          {group.rows.map((row) => (
            <button
              key={row.key}
              aria-current={row.active ? "location" : undefined}
              className={`flex min-h-12 w-full items-center pr-4 text-left active:bg-line/40 ${
                group.title !== undefined ? "pl-8" : "pl-4"
              } ${row.active ? "bg-accent/15 text-accent" : ""}`}
              onClick={row.onSelect}
            >
              {row.label}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
