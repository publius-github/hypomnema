import { useState } from "react";
import { errorMessage, invoke } from "../lib/ipc";
import { useAppStore } from "../store";
import { everyFields, parseEvery, type Every } from "../lib/every";
import { EveryControl } from "./ScheduleBuilder";

/**
 * How the weekly focus moves through its phrases: one per week in order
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
  const field = touch ? "px-3 py-2 text-sm" : "";

  const save = async () => {
    try {
      const fields = mode === "cycle" ? everyFields(step) : {};
      await invoke("focus_options_set", {
        rotation: mode,
        every: fields.every ?? null,
        from: fields.from ?? null,
      });
      await onSaved();
    } catch (e) {
      useAppStore.getState().setError(errorMessage(e));
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line p-3">
      <div className="flex flex-wrap items-center gap-2">
        <select
          className={`input w-64 ${field}`}
          aria-label="Rotation"
          value={mode}
          onChange={(e) => setMode(e.target.value as typeof mode)}
        >
          <option value="cycle">In order, each phrase lasts…</option>
          <option value="week_of_month">By week of the month</option>
        </select>
        <button type="button" className="btn-primary py-0" onClick={() => void save()}>
          Apply
        </button>
      </div>
      {mode === "cycle" ? (
        <EveryControl
          value={step}
          onChange={setStep}
          size={size}
          label="Each phrase lasts"
        />
      ) : (
        <p className={`text-content-muted ${touch ? "text-sm" : "text-xs"}`}>
          The 1st week of every month shows the 1st phrase, the 2nd week the
          2nd, and so on; a 5th week wraps to the 1st phrase. A week belongs to
          the month its Thursday is in.
        </p>
      )}
    </div>
  );
}
