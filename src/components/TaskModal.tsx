import MetricValues from "./MetricValues";
import { lazy, Suspense, useEffect, useRef, useState } from "react";

// react-markdown (and its remark/rehype tree) only renders the preview
const ReactMarkdown = lazy(() => import("react-markdown"));
import { useAppStore } from "../store";
import { useTaskTextDraft } from "../hooks/useTaskTextDraft";
import { GrowingTextarea } from "./form";
import {
  priorityPatch,
  sortSubtasks,
  isClosed,
  STATUS_LABEL,
} from "../lib/tasks";
import { isExternalUrl } from "../lib/links";
import { wikiTargetFromHref, wikiToMarkdownLinks } from "../lib/wiki";
import type { Task, TaskStatus } from "../types";
import { pressable } from "../lib/a11y";
import { useDialogFocus } from "../hooks/useDialogFocus";
import { SWATCHES } from "../lib/palette";

const TASK_STATUSES: TaskStatus[] = [
  "todo",
  "done",
  "postponed",
  "waiting",
  "dropped",
];


const ORIGIN_CONFIG: Record<string, string> = {
  recurring: "recurring.yml",
  scheduled: "scheduled.yml",
  birthday: "birthdays.yml",
};

export default function TaskModal({
  task,
  onClose,
}: {
  task: Task;
  onClose: () => void;
}) {
  const dialogRef = useDialogFocus();
  const lists = useAppStore((s) => s.lists);
  const config = useAppStore((s) => s.config);
  const updateTask = useAppStore((s) => s.updateTask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const createTask = useAppStore((s) => s.createTask);
  const tasks = useAppStore((s) => s.tasks);
  // generated tasks mirror their config file exactly: title, text, date
  // and list are locked here - the config is the only place to change
  // them. Status, priority and color stay local to the instance.
  const generated = task.origin !== "manual";
  // checklist lists have no postponed state; a leftover postponed row
  // (from before the type switch) still renders truthfully
  const checklist =
    task.list_id !== null &&
    lists.find((l) => l.id === task.list_id)?.kind === "checklist";
  const {
    title,
    setTitle,
    description,
    setDescription,
    commitTitle,
    commitDescription,
    commit,
    discard,
  } = useTaskTextDraft(task, updateTask);
  const [preview, setPreview] = useState(
    generated || task.description_md.length > 0,
  );
  const [subtaskTitle, setSubtaskTitle] = useState("");
  // Date/time are drafts, not directly bound to the task: committing
  // every change reset the store row to null on a half-typed date, and
  // the re-render wiped the segments mid-typing (the "year eats six
  // digits then the fields clear" bug). A complete plausible value
  // commits immediately (so the calendar picker still applies at
  // once); clearing commits on blur.
  const [dateDraft, setDateDraft] = useState(task.scheduled_date ?? "");
  const [timeDraft, setTimeDraft] = useState(task.time ?? "");
  useEffect(() => {
    setDateDraft(task.scheduled_date ?? "");
  }, [task.scheduled_date]);
  useEffect(() => {
    setTimeDraft(task.time ?? "");
  }, [task.time]);

  // grow the title box to fit its content on every change
  const titleRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [title]);

  const subtasksDoneLast = config?.subtasks_done_last ?? true;
  // a checklist's ticked subtasks always sink to the end
  const inChecklist = useAppStore(
    (s) =>
      task.list_id !== null &&
      s.lists.find((l) => l.id === task.list_id)?.kind === "checklist",
  );
  const subtasks = sortSubtasks(
    tasks.filter((t) => t.parent_task_id === task.id),
    subtasksDoneLast || inChecklist,
    config?.subtasks_sort_alpha ?? false,
  );

  // Backdrop and Escape both close through here: the backdrop mousedown
  // fires before the input's blur handler, so closing without an
  // explicit commit would drop an edited title or description.
  const commitAndClose = () => {
    commit();
    onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // a subtask field handles its own Escape (cancel the edit) and
      // marks the event; that keystroke must not also close the dialog
      if (e.key === "Escape" && !e.defaultPrevented) commitAndClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, description]);

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) commitAndClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-label="Task"
        aria-modal="true"
        className="flex max-h-full w-[560px] flex-col gap-4 overflow-y-auto rounded-xl border border-line bg-surface p-5 shadow-xl"
      >
        <div className="flex items-start gap-3">
          {/* the title is one logical line, but long ones wrap here so
              the whole text is visible; Enter commits and closes the
              dialog instead of inserting a newline */}
          <textarea
            ref={titleRef}
            rows={1}
            aria-label="Title"
            className={`input flex-1 resize-none overflow-hidden text-base font-medium ${
              generated ? "opacity-70" : ""
            }`}
            value={title}
            readOnly={generated}
            onChange={(e) => setTitle(e.target.value.replace(/\n/g, " "))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                commitAndClose();
              }
            }}
            onBlur={commitTitle}
          />
          <button
            aria-label="Close"
            className="text-lg text-content-muted hover:text-content"
            onClick={commitAndClose}
          >
            ×
          </button>
        </div>

        {generated && (
          <div className="rounded-md border border-info/40 bg-info/10 px-3 py-2 text-xs text-info">
            Generated from{" "}
            <button
              className="font-medium underline"
              onClick={() => {
                discard();
                onClose();
                useAppStore
                  .getState()
                  .openConfigFile(ORIGIN_CONFIG[task.origin] ?? "recurring.yml");
              }}
            >
              {ORIGIN_CONFIG[task.origin] ?? "config"}
            </button>
            . Title, text, date and list follow the config; edit it there.
            <div className="mt-1 select-text text-[0.6875rem] text-info/70">
              origin {task.origin}
              {task.cadence ? ` · cadence ${task.cadence}` : ""}
              {task.dow_label ? ` · day ${task.dow_label}` : ""}
              {task.rule_key ? ` · rule ${task.rule_key.slice(0, 8)}` : ""}
              {task.period_key ? ` · period ${task.period_key}` : ""}
            </div>
          </div>
        )}

        <MetricValues task={task} />

        <div className="grid grid-cols-2 gap-3 text-sm">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-content-muted">Status</span>
            <select
              className="input"
              value={task.status}
              onChange={(e) =>
                void updateTask(task.id, {
                  status: e.target.value as TaskStatus,
                })
              }
            >
              {/* a checklist is a plain todo <-> done toggle; a leftover
                  row in another state keeps its option so it can be reset */}
              {TASK_STATUSES.filter(
                (status) =>
                  !checklist ||
                  status === "todo" ||
                  status === "done" ||
                  status === task.status,
              ).map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABEL[status]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-content-muted">List</span>
            <select
              className="input"
              value={task.list_id ?? ""}
              disabled={generated}
              onChange={(e) =>
                void updateTask(task.id, {
                  list_id: e.target.value === "" ? null : Number(e.target.value),
                })
              }
            >
              <option value="">No list</option>
              {lists
                // engine-created lists ({List} YAML prefixes, Birthdays)
                // are not assignment targets; keep the current one so
                // the value still renders on generated tasks
                .filter((l) => !l.auto || l.id === task.list_id)
                .sort((a, b) =>
                  a.name.localeCompare(b.name, undefined, {
                    sensitivity: "base",
                    numeric: true,
                  }),
                )
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-content-muted">Date</span>
            <input
              className="input"
              type="date"
              // the max caps the year segment at 4 digits
              min="1970-01-01"
              max="9999-12-31"
              value={dateDraft}
              disabled={generated}
              onChange={(e) => {
                const v = e.target.value;
                setDateDraft(v);
                // mid-typing the year passes through 0002-.., 0020-..:
                // only a believable complete date commits on change
                if (v && Number(v.slice(0, 4)) >= 1970) {
                  void updateTask(task.id, { scheduled_date: v });
                }
              }}
              onBlur={() => {
                if (!dateDraft && task.scheduled_date !== null) {
                  void updateTask(task.id, { scheduled_date: null });
                }
              }}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-content-muted">Time</span>
            <input
              className="input"
              type="time"
              value={timeDraft}
              disabled={generated}
              onChange={(e) => {
                const v = e.target.value;
                setTimeDraft(v);
                if (v) void updateTask(task.id, { time: v });
              }}
              onBlur={() => {
                if (!timeDraft && task.time !== null) {
                  void updateTask(task.id, { time: null });
                }
              }}
            />
          </label>
        </div>

        <div className="flex items-center gap-4">
          {/* priority is instance-local, so generated tasks take it too */}
          <label
            className="flex items-center gap-1.5 text-sm"
            title="Priority pins the task to today's column"
          >
            <input
              type="checkbox"
              checked={task.priority}
              onChange={(e) =>
                void updateTask(
                  task.id,
                  priorityPatch(
                    task,
                    e.target.checked,
                    useAppStore.getState().today,
                  ),
                )
              }
            />
            <span className="text-priority">★</span> Priority
          </label>
          <span className="text-xs text-content-muted">Color</span>
          {SWATCHES.map(({ hex, name }) => (
            <button
              key={hex}
              className={`h-5 w-5 rounded-full border-2 ${
                task.color === hex ? "border-content" : "border-transparent"
              }`}
              style={{ backgroundColor: hex }}
              title={`Color: ${name}`}
              aria-label={`Color: ${name}`}
              aria-pressed={task.color === hex}
              onClick={() => void updateTask(task.id, { color: hex })}
            />
          ))}
          {/* = OptionalColorField: "clear" while a color is set, else "none" */}
          {task.color ? (
            <button
              className="text-xs text-content-muted hover:text-content"
              onClick={() => void updateTask(task.id, { color: null })}
            >
              clear
            </button>
          ) : (
            <span className="text-xs text-content-muted">none</span>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="text-xs text-content-muted">
              Description (Markdown)
            </span>
            {!generated && (
              <button
                className="text-xs text-accent"
                onClick={() => {
                  if (!preview) commitDescription();
                  setPreview((v) => !v);
                }}
              >
                {preview ? "Edit" : "Preview"}
              </button>
            )}
          </div>
          {preview ? (
            <div
              className="prose-sm min-h-[80px] max-w-none select-text rounded-md border border-line bg-surface-alt px-3 py-2 text-sm [&_a]:text-accent [&_code]:rounded-sm [&_code]:bg-line/50 [&_code]:px-1 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:text-base [&_h2]:font-semibold [&_li]:ml-4 [&_ol_li]:list-decimal [&_p]:my-1 [&_ul_li]:list-disc"
              onDoubleClick={() => !generated && setPreview(false)}
            >
              <Suspense fallback={null}>
                <ReactMarkdown
                  components={{
                    // [[note]] links jump to the note; the modal closes
                    // (committing pending edits) since Notes takes over
                    a: ({ href, children }) => {
                      const wiki = href ? wikiTargetFromHref(href) : null;
                      if (wiki) {
                        return (
                          <a
                            href={href}
                            className="text-accent underline"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              commitAndClose();
                              void useAppStore
                                .getState()
                                .openKbNoteByName(wiki);
                            }}
                          >
                            {children}
                          </a>
                        );
                      }
                      // a plain web link must leave the app: navigating
                      // the webview would replace the app itself
                      return (
                        <a
                          href={href}
                          className="text-accent underline"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (href && isExternalUrl(href)) {
                              void useAppStore.getState().openExternal(href);
                            }
                          }}
                        >
                          {children}
                        </a>
                      );
                    },
                  }}
                >
                  {wikiToMarkdownLinks(description || "*No description*")}
                </ReactMarkdown>
              </Suspense>
            </div>
          ) : (
            <textarea
              aria-label="Description (Markdown)"
              className="input min-h-[80px] resize-y font-mono text-xs"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onBlur={commitDescription}
            />
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-content-muted">Subtasks</span>
            {/* clears a worked-through step list; Undo brings it back */}
            {subtasks.some((s) => s.status === "done") && (
              <button
                className="text-xs text-content-muted hover:text-danger"
                title="Delete the checked subtasks (Undo brings them back)"
                onClick={() =>
                  void useAppStore.getState().deleteDoneSubtasks(task.id)
                }
              >
                Delete checked
              </button>
            )}
          </div>
          {/* the add field sits above the rows: with a long subtask
              list it stays in view instead of scrolling away. It grows
              with the text, so a long subtask is written in full view
              instead of scrolling inside a one-line box. */}
          <GrowingTextarea
            className="input w-full text-xs"
            placeholder="+ Add subtask"
            value={subtaskTitle}
            commitOnBlur={false}
            onChange={setSubtaskTitle}
            onCancel={() => setSubtaskTitle("")}
            onCommit={() => {
              if (!subtaskTitle.trim()) return;
              void createTask({
                title: subtaskTitle.trim(),
                parent_task_id: task.id,
              });
              setSubtaskTitle("");
            }}
          />
          {/* rows are separated by a rule in the border color: a long
              list of wrapped subtasks otherwise reads as one block */}
          {subtasks.length > 0 && (
            <div className="divide-y divide-line rounded-md border border-line">
              {subtasks.map((sub) => (
                <SubtaskRow key={sub.id} sub={sub} checklist={checklist} />
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-between border-t border-line pt-3">
          <button
            className="text-sm text-danger hover:underline"
            onClick={() => {
              discard();
              void deleteTask(task.id);
              onClose();
            }}
          >
            Delete task
          </button>
          <button
            className="btn-primary"
            onClick={commitAndClose}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function SubtaskRow({ sub, checklist }: { sub: Task; checklist: boolean }) {
  const updateTask = useAppStore((s) => s.updateTask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(sub.title);

  const commit = () => {
    setEditing(false);
    const trimmed = title.trim();
    if (trimmed && trimmed !== sub.title) {
      void updateTask(sub.id, { title: trimmed });
    }
  };

  return (
    <div className="flex items-start gap-2 px-2 py-1.5 text-sm">
      <input
        type="checkbox"
        aria-label={`Done: ${sub.title}`}
        className="mt-1"
        style={{ accentColor: "var(--hex-done)" }}
        checked={sub.status === "done"}
        onChange={() =>
          void updateTask(sub.id, {
            status: sub.status === "done" ? "todo" : "done",
          })
        }
      />
      {editing ? (
        /* the box wraps and grows with the text: editing a multiline
           subtask in a one-line field meant arrowing along to find the
           spot to change */
        <GrowingTextarea
          className="input w-full flex-1 py-0.5 text-sm"
          value={title}
          autoFocus
          onChange={setTitle}
          onCommit={commit}
          onCancel={() => {
            setTitle(sub.title);
            setEditing(false);
          }}
        />
      ) : (
        <span
          className={`flex-1 cursor-text whitespace-pre-wrap wrap-break-word ${
            isClosed(sub.status)
              ? "text-content-muted line-through"
              : sub.status === "postponed"
                ? "text-warn"
                : sub.status === "waiting"
                  ? "text-waiting"
                  : ""
          }`}
          title="Click to edit"
          {...pressable(() => {
            setTitle(sub.title);
            setEditing(true);
          })}
        >
          {sub.title}
        </span>
      )}
      {/* both controls are real hit targets (text-base + padding): at
          text-xs the arrow and the cross were a few pixels wide.
          A checklist's sub-checkboxes cannot be postponed; the button
          stays only on a leftover postponed row, to un-postpone it. */}
      {(!checklist || sub.status === "postponed") && (
        <button
          className={`shrink-0 px-1 text-base leading-none ${
            sub.status === "postponed"
              ? "text-warn"
              : "text-content-muted hover:text-warn"
          }`}
          title={sub.status === "postponed" ? "Back to To Do" : "Postpone"}
          aria-label={sub.status === "postponed" ? "Back to To Do" : "Postpone"}
          onClick={() =>
            void updateTask(sub.id, {
              status: sub.status === "postponed" ? "todo" : "postponed",
            })
          }
        >
          →
        </button>
      )}
      <button
        className="shrink-0 px-1 text-base leading-none text-content-muted hover:text-danger"
        title="Delete subtask"
        aria-label="Delete subtask"
        onClick={() => void deleteTask(sub.id)}
      >
        ×
      </button>
    </div>
  );
}
