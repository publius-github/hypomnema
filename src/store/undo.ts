import type { StateCreator } from "zustand";
import { errorMessage, invoke } from "../lib/ipc";
import type { DeletedTasks, TaskStatusState } from "../types";
import type { AppState } from "../store";
import { knowLists } from "./tasks";

export type UndoEntry =
  | { kind: "task"; label: string; deleted: DeletedTasks }
  | { kind: "list"; label: string; listId: number }
  /** a checklist's Check all / Uncheck all, with the rows as they were */
  | { kind: "statuses"; label: string; states: TaskStatusState[] }
  /** a row taken out of a rule file: the file's text before and after */
  | { kind: "config"; label: string; file: string; before: string; after: string };

/** The Undo toast: one destructive action offered back at a time. */
export interface UndoSlice {
  /// last destructive action, offered back through the Undo toast until
  /// the hold (undo_toast_seconds) expires or another delete replaces it
  undoEntry: UndoEntry | null;
  offerUndo: (entry: UndoEntry) => void;
  undoLast: () => Promise<void>;
  dismissUndo: () => void;
  /// runs a delete that takes a row out of a rule file (scheduled.yml,
  /// day-reminders.yml...) and offers it back. The file's text is what
  /// comes back, so the row returns to its place with its comments. Not
  /// for recurring.yml: a rule's task history goes with it and no text
  /// restores that, so it asks first instead (RULE_HISTORY_NOTE)
  deleteConfigRow: (
    file: string,
    name: string,
    remove: () => Promise<unknown>,
  ) => Promise<void>;
}

/** One pending undo at a time: a new delete replaces the previous offer
 *  and restarts the dismiss timer. */
let undoTimer: ReturnType<typeof setTimeout> | null = null;

export const createUndoSlice: StateCreator<AppState, [], [], UndoSlice> = (
  set,
  get,
) => ({
  undoEntry: null,

  offerUndo: (entry) => {
    const seconds = get().config?.undo_toast_seconds ?? 0;
    if (seconds <= 0) return;
    if (undoTimer) clearTimeout(undoTimer);
    set({ undoEntry: entry });
    undoTimer = setTimeout(() => {
      undoTimer = null;
      set({ undoEntry: null });
    }, seconds * 1000);
  },

  dismissUndo: () => {
    if (undoTimer) clearTimeout(undoTimer);
    undoTimer = null;
    set({ undoEntry: null });
  },

  deleteConfigRow: async (file, name, remove) => {
    const before = await invoke("config_file_get", { file });
    await remove();
    // the row is gone by now: a failed read only means no way back
    const after = await invoke("config_file_get", { file }).catch(() => null);
    if (after === null) return;
    get().offerUndo({ kind: "config", label: `Deleted "${name}"`, file, before, after });
  },

  undoLast: async () => {
    const entry = get().undoEntry;
    if (!entry) return;
    get().dismissUndo();
    try {
      if (entry.kind === "task") {
        const restored = await invoke("task_restore", {
          deleted: entry.deleted,
        });
        if (restored.length > 0) {
          set((s) => ({ tasks: [...s.tasks, ...restored] }));
          // a task whose list is gone comes back in the inbox
          await knowLists(get, set, restored);
        } else {
          // the engine regenerated the instance meanwhile; the card is
          // already back, just make sure we show the current state
          await get().refresh();
        }
      } else if (entry.kind === "statuses") {
        await invoke("tasks_restore_statuses", { states: entry.states });
        await get().refresh();
      } else if (entry.kind === "config") {
        // an edit or a sync since the delete must not be written over
        const now = await invoke("config_file_get", { file: entry.file });
        if (now !== entry.after) {
          throw new Error(`${entry.file} has changed since, so the deleted entry was not put back`);
        }
        const errors = await invoke("config_file_set", {
          file: entry.file,
          content: entry.before,
        });
        if (errors.length > 0) throw new Error(`${entry.file}: ${errors[0].message}`);
        // the open screen reads its file again
        set((s) => ({ vaultVersion: s.vaultVersion + 1 }));
        await get().runEngine();
        await get().refresh();
      } else {
        await invoke("list_unarchive", { id: entry.listId });
        await get().refresh();
      }
    } catch (e) {
      set({ error: errorMessage(e) });
    }
  },
});
