import { useState } from "react";
import { errorMessage, invoke } from "../lib/ipc";
import { useAppStore } from "../store";
import { parseEvery, type Every } from "../lib/every";
import { todayISO } from "../lib/tasks";
import { EveryControl } from "./ScheduleBuilder";
import { SegmentedSwitch } from "./PeriodBar";
import type { PhraseSpan } from "../bindings/PhraseSpan";

/** By the week of the month: one phrase for each week, 5 at most
 *  (config_files.rs WEEKS_IN_MONTH). */
export const WEEKS_IN_MONTH = 5;

/** What a phrase row leads with: its place, or by the week of the month
 *  the week it stands for ("Week 2"; past the 5th, "unused"). */
export function phraseLead(rotation: string, index: number): string {
  if (rotation !== "week_of_month") return String(index + 1);
  return index < WEEKS_IN_MONTH ? `Week ${index + 1}` : "unused";
}

/** "13 Dec" from "2026-12-13". */
function dayMonth(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** When a phrase holds the focus, as its row says it: the current one
 *  "until 13 Dec", a coming one "14 Dec – 27 Dec"; null when it never
 *  comes up. `today` is ISO, as the overview gives it. */
export function spanText(span: PhraseSpan | null | undefined, today: string): string | null {
  if (!span) return null;
  if (span.start <= today) return `until ${dayMonth(span.end)}`;
  return `${dayMonth(span.start)} – ${dayMonth(span.end)}`;
}

const MODES = ["cycle", "week_of_month"] as const;
const MODE_LABEL = { cycle: "In order", week_of_month: "By week of month" } as const;

/**
 * How the focus moves through its phrases: one per week in order
 * (the default), each phrase held for N weeks or months counted from a
 * date, or by the week of the month (the 1st week of every month gets the
 * 1st phrase, the 2nd week the 2nd...). The count part is the same
 * control the recurring rules' schedule builder uses.
 */
export default function FocusRotation({
  rotation,
  every,
  from,
  onSaved,
  size = "normal",
}: {
  rotation: string;
  every: string | null;
  from: string | null;
  onSaved: () => void | Promise<void>;
  size?: "normal" | "touch";
}) {
  const [mode, setMode] = useState<"cycle" | "week_of_month">(
    rotation === "week_of_month" ? "week_of_month" : "cycle",
  );
  const [step, setStep] = useState<Every>(() => parseEvery(every, from));
  const touch = size === "touch";

  // a change is written at once, as a setting is: no Apply to forget. A
  // refused one (more phrases than weeks) puts the control back.
  const save = async (nextMode: typeof mode, nextStep: Every) => {
    const before = { mode, step };
    setMode(nextMode);
    setStep(nextStep);
    try {
      // in order, the step and its start day always go together: one week
      // each from a chosen Monday is as much a choice as two weeks each
      const fields =
        nextMode === "cycle"
          ? { every: `${nextStep.n}${nextStep.unit}`, from: nextStep.from || todayISO() }
          : {};
      await invoke("focus_options_set", {
        rotation: nextMode,
        every: fields.every ?? null,
        from: fields.from ?? null,
      });
      await onSaved();
    } catch (e) {
      setMode(before.mode);
      setStep(before.step);
      useAppStore.getState().setError(errorMessage(e));
    }
  };

  const hint = `text-content-muted ${touch ? "text-sm" : "text-xs"}`;
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line p-3">
      {/* both modes in view, the one in use filled: a dropdown hid which it was */}
      <div className={touch ? "flex flex-col" : "flex"}>
        <SegmentedSwitch
          label="Rotation"
          options={MODES}
          value={mode}
          optionLabel={(m) => MODE_LABEL[m]}
          onSelect={(m) => m !== mode && void save(m, step)}
          compact={touch}
        />
      </div>
      {mode === "cycle" ? (
        <>
          <EveryControl
            value={step}
            onChange={(next) => void save(mode, next)}
            size={size}
            label="Each phrase lasts"
            from="starting"
          />
          <p className={hint}>
            The list&apos;s first phrase starts with the{" "}
            {step.unit === "w" ? "week (from its Monday)" : "month"} of that day, then
            each next one in turn; move a phrase up or down to change what comes
            when.
          </p>
        </>
      ) : (
        <p className={hint}>
          Each phrase is a week of the month: the 1st week of every month shows
          the 1st phrase, the 2nd week the 2nd, up to 5. A week with no phrase
          of its own shows none. A week belongs to the month its Thursday is in.
        </p>
      )}
    </div>
  );
}
