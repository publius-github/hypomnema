import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useAppStore } from "../store";
import {
  orderGroups,
  orderLists,
  scopePanel,
  sinksInPanel,
} from "../lib/tasks";
import { checklistProgress, useListSections } from "../hooks/useColumnSections";
import ChecklistStrip from "../components/ChecklistStrip";
import ListKindMark from "../components/ListKindMark";
import Sections from "./Sections";
import ListCard, { type ListsView } from "./ListCards";
import { useBackStep } from "./back";
import { Toggle } from "./controls";
import type { List } from "../types";
import { readable } from "../lib/color";

const FOLDED_KEY = "hypomnema.lists.foldedGroups";
const SCOPE_KEY = "hypomnema.lists.scope";
const VIEW_KEY = "hypomnema.lists.view";
const CARDS_FOLDED_KEY = "hypomnema.lists.cardsFoldedGroups";

const COLORS = ["#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7"];

/**
 * Lists, one at a time. The desktop shows them side by side in a paged
 * column zone; a phone has room for one, so this picks one and shows it
 * whole rather than showing five in slivers.
 */
export default function MobileLists() {
  const lists = useAppStore((s) => s.lists);
  const groups = useAppStore((s) => s.groups);
  const tasks = useAppStore((s) => s.tasks);
  const createTask = useAppStore((s) => s.createTask);
  const createList = useAppStore((s) => s.createList);
  const renameList = useAppStore((s) => s.renameList);
  const archiveList = useAppStore((s) => s.archiveList);
  const toggleListFavorite = useAppStore((s) => s.toggleListFavorite);
  const updateListMeta = useAppStore((s) => s.updateListMeta);
  const setListStatuses = useAppStore((s) => s.setListStatuses);
  const hideChecked = useAppStore((s) => s.hideChecked);
  const setListGroup = useAppStore((s) => s.setListGroup);
  const createGroup = useAppStore((s) => s.createGroup);
  const updateGroupMeta = useAppStore((s) => s.updateGroupMeta);
  const deleteGroup = useAppStore((s) => s.deleteGroup);
  const [openId, setOpenId] = useState<number | null>(null);
  // the open group's id: the index shows groups instead of their member
  // lists, a tapped group shows its members on a screen of their own
  const [groupId, setGroupId] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [newList, setNewList] = useState("");
  // what the index's bottom field creates: another list, or a group to
  // file lists under. The phone had no way to make a group at all, which
  // left the group screens unreachable on a vault that had none yet.
  const [newKind, setNewKind] = useState<"list" | "group">("list");
  const [settingsOpen, setSettingsOpen] = useState(false);
  // which kind of list the screen is on: todo lists or checklists, the
  // desktop's two pages behind one tab (remembered on this phone)
  const [scope, setScopeState] = useState<List["kind"]>(() => {
    try {
      return localStorage.getItem(SCOPE_KEY) === "checklist"
        ? "checklist"
        : "todo";
    } catch {
      return "todo";
    }
  });
  const setScope = (next: List["kind"]) => {
    setScopeState(next);
    try {
      localStorage.setItem(SCOPE_KEY, next);
    } catch {
      // storage unavailable: the choice just lasts this session
    }
  };
  // TEST VARIANT: the index as rows, or as cards previewing each list
  // (remembered on this phone)
  const [view, setViewState] = useState<ListsView>(() => {
    try {
      const saved = localStorage.getItem(VIEW_KEY);
      return saved === "cards" || saved === "cards1" || saved === "cards2"
        ? "cards"
        : "index";
    } catch {
      return "index";
    }
  });
  const setView = (next: ListsView) => {
    setViewState(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // storage unavailable: the choice just lasts this session
    }
  };
  const noun = scope === "checklist" ? "checklist" : "list";
  const scopeTitle = scope === "checklist" ? "Checklists" : "Lists";
  // the open group's own settings fold, same shape as a list's
  const [groupSettings, setGroupSettings] = useState(false);

  // groups the user folded on the index; every group starts open, and
  // the choice is remembered on this phone
  const [collapsed, setCollapsed] = useState<Set<number>>(() => {
    try {
      const raw = localStorage.getItem(FOLDED_KEY);
      return new Set(raw ? (JSON.parse(raw) as number[]) : []);
    } catch {
      return new Set();
    }
  });
  const toggleGroup = (id: number) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      try {
        localStorage.setItem(FOLDED_KEY, JSON.stringify([...next]));
      } catch {
        // storage unavailable: the fold just lasts this session
      }
      return next;
    });
  // the cards' side scrubber, a scrollbar that draws the hierarchy as a
  // tree (like `tree`): a triangle marks each group, a trunk runs down
  // from it and each of its lists branches off that trunk; lists outside
  // groups are loose dashes at the root - all where they lie; a finger
  // dragged along it scrolls
  const cardsScroll = useRef<HTMLDivElement>(null);
  const [scrub, setScrub] = useState<{
    top: number;
    size: number;
    marks: {
      key: string;
      kind: "group" | "list";
      nested: boolean;
      at: number;
      // a group's fold, and where its trunk ends (its last list)
      folded?: boolean;
      end?: number;
    }[];
    scrollable: boolean;
  }>({ top: 0, size: 1, marks: [], scrollable: false });
  const [scrubbing, setScrubbing] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpQuery, setJumpQuery] = useState("");
  useBackStep(jumpOpen, () => setJumpOpen(false));
  const offsetIn = (el: HTMLElement, box: HTMLElement) =>
    el.getBoundingClientRect().top -
    box.getBoundingClientRect().top +
    box.scrollTop;
  const markAt = (el: HTMLElement, box: HTMLElement) => {
    if (el.dataset.toc === undefined) return offsetIn(el, box);
    const tri = el.querySelector<HTMLElement>("[data-tri]");
    return (
      offsetIn(el.parentElement ?? el, box) +
      (tri ? tri.offsetTop + tri.offsetHeight / 2 : 0)
    );
  };
  const onCardsScroll = () => {
    const box = cardsScroll.current;
    if (!box) return;
    const total = box.scrollHeight;
    const marks: (typeof scrub)["marks"] = [];
    box
      .querySelectorAll<HTMLElement>("[data-toc], [data-card]")
      .forEach((el, n) => {
        marks.push({
          key: `${n}`,
          kind: el.dataset.toc !== undefined ? "group" : "list",
          nested: el.closest("[data-nested]") !== null,
          folded: el.dataset.folded !== undefined,
          // a group's sticky header slides while it is stuck: measure
          // the wrapper that holds it, which stays put, down to the
          // header's own triangle, so the mark sits on the header's row
          at: total > 0 ? markAt(el, box) / total : 0,
        });
      });
    // a group's lists follow it in the document: its trunk reaches the last
    marks.forEach((m, i) => {
      if (m.kind !== "group") return;
      let j = i + 1;
      while (marks[j]?.kind === "list" && marks[j].nested) j++;
      if (j > i + 1) m.end = marks[j - 1].at;
    });
    setScrub({
      top: total > 0 ? box.scrollTop / total : 0,
      size: total > 0 ? box.clientHeight / total : 1,
      marks,
      scrollable: total > box.clientHeight,
    });
  };
  const seek = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = cardsScroll.current;
    if (!box) return;
    // the track inside the strip, inset 8px top and bottom
    const track =
      e.currentTarget.querySelector<HTMLElement>("[data-track]") ??
      e.currentTarget;
    const rect = track.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    // the thumb centres on the finger
    box.scrollTop = f * box.scrollHeight - box.clientHeight / 2;
  };
  // the cards keep their own folds: groups folded on the rows must not
  // arrive folded there - the cards open every group until it is folded
  const [cardsCollapsed, setCardsCollapsed] = useState<Set<number>>(() => {
    try {
      const raw = localStorage.getItem(CARDS_FOLDED_KEY);
      return new Set(raw ? (JSON.parse(raw) as number[]) : []);
    } catch {
      return new Set();
    }
  });
  // re-measure when the cards, their folds or their tasks change
  useEffect(() => {
    if (view === "cards") onCardsScroll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, cardsCollapsed, lists, tasks, scope]);
  const toggleCardsGroup = (id: number) =>
    setCardsCollapsed((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      try {
        localStorage.setItem(CARDS_FOLDED_KEY, JSON.stringify([...next]));
      } catch {
        // storage unavailable: the fold just lasts this session
      }
      return next;
    });

  const alpha = useAppStore((s) => s.config?.lists_sort_alpha ?? false);
  const active = useMemo(() => lists.filter((list) => !list.archived), [lists]);
  const current = active.find((list) => list.id === openId) ?? null;
  const currentGroup = groups.find((g) => g.id === groupId) ?? null;
  // the index and a group's screen show the scope's kind only; an open
  // list is looked up among all of them
  const scoped = useMemo(
    () => scopePanel(active, groups, scope),
    [active, groups, scope],
  );

  // hardware back retraces the screens: settings fold first, then the
  // open list, then the open group, then MobileApp's tab step takes over
  useBackStep(groupId !== null, () => {
    setGroupId(null);
    setGroupSettings(false);
  });
  useBackStep(openId !== null, () => {
    setOpenId(null);
    setSettingsOpen(false);
  });
  useBackStep(settingsOpen, () => setSettingsOpen(false));
  useBackStep(groupSettings, () => setGroupSettings(false));
  // the desktop list column's own layout: Priority, backlog, closed
  const sections = useListSections(current);

  // the home-screen widget landed here with a list to open; its + also
  // wants the add field, which exists only once the list screen is up
  const listOpen = useAppStore((s) => s.listOpen);
  const addField = useRef<HTMLInputElement>(null);
  const [focusAdd, setFocusAdd] = useState(false);
  useEffect(() => {
    if (!listOpen) return;
    const target = lists.find((l) => l.id === listOpen.id && !l.archived);
    if (target) {
      setScopeState(target.kind);
      setGroupId(null);
      setGroupSettings(false);
      setSettingsOpen(false);
      setOpenId(target.id);
      setFocusAdd(listOpen.add);
    }
    useAppStore.setState({ listOpen: null });
  }, [listOpen, lists]);
  useEffect(() => {
    if (!focusAdd || !current) return;
    addField.current?.focus();
    setFocusAdd(false);
  }, [focusAdd, current]);

  // a checklist reads as how far it is ticked off, a todo list as how
  // much is still open
  const countOf = (list: List) => {
    const progress =
      list.kind === "checklist" ? checklistProgress(tasks, list) : null;
    return progress
      ? progress.total > 0
        ? `${progress.done}/${progress.total}`
        : ""
      : tasks.filter(
          (t) =>
            t.list_id === list.id &&
            t.parent_task_id === null &&
            t.status === "todo",
        ).length;
  };

  const listRow = (list: List, nested = false) => {
    const open = countOf(list);
    return (
      <li key={list.id} className="border-b border-line/60">
        <button
          onClick={() => setOpenId(list.id)}
          // a member list's name starts one step right of its group's
          // (marker column + gap + the step), as in the desktop index
          className={`flex w-full items-center justify-between py-4 pr-4 text-left ${
            nested ? "pl-16" : "pl-4"
          }`}
        >
          <span className="flex min-w-0 items-center gap-2">
            {list.color && (
              <span
                aria-hidden
                style={{ background: readable(list.color, "mark") }}
                className="h-3 w-3 shrink-0 rounded-full"
              />
            )}
            <span className="min-w-0 wrap-break-word">
              {list.favorite && <span className="text-accent">★ </span>}
              {list.name}
            </span>
            <ListKindMark list={list} compact phone />
          </span>
          <span className="ml-3 shrink-0 text-sm text-content-muted">
            {open}
          </span>
        </button>
      </li>
    );
  };

  // a tapped group gets a screen of its own: its member lists stay off
  // the index, same as the desktop panel
  if (!current && currentGroup) {
    const members = orderLists(
      scoped.lists.filter((l) => l.group_id === currentGroup.id),
      tasks,
      alpha,
    );
    // alphabetical: a picker is read by looking for a name
    const outsiders = scoped.lists
      .filter((l) => !l.auto && l.group_id !== currentGroup.id)
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, {
          sensitivity: "base",
          numeric: true,
        }),
      );
    return (
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-2 border-b border-line px-2 py-3">
          <button
            onClick={() => {
              setGroupId(null);
              setGroupSettings(false);
            }}
            className="px-2 py-1 text-content-muted"
          >
            ‹ {scopeTitle}
          </button>
          <span className="flex min-w-0 flex-1 items-center gap-2 truncate font-semibold">
            {currentGroup.color && (
              <span
                aria-hidden
                style={{ background: readable(currentGroup.color, "mark") }}
                className="h-3 w-3 shrink-0 rounded-full"
              />
            )}
            {currentGroup.name}
          </span>
          <button
            onClick={() => setGroupSettings((v) => !v)}
            aria-label="Group settings"
            className="px-3 text-content-muted"
          >
            ⋯
          </button>
        </header>

        {groupSettings && (
          // inline for the same reason a list's settings are: a dialog
          // would cover the group it describes
          <div className="flex flex-col gap-3 border-b border-line bg-surface-alt px-4 py-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs uppercase tracking-wide text-content-muted">
                Name
              </span>
              <input
                defaultValue={currentGroup.name}
                onBlur={(e) => {
                  const trimmed = e.target.value.trim();
                  if (trimmed && trimmed !== currentGroup.name) {
                    void updateGroupMeta(currentGroup.id, {
                      name: trimmed,
                      color: currentGroup.color,
                    });
                  }
                }}
                className="rounded-lg border border-line bg-surface px-3 py-2"
              />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() =>
                  void updateGroupMeta(currentGroup.id, {
                    name: currentGroup.name,
                    color: null,
                  })
                }
                className={`h-8 w-8 rounded-full border ${
                  currentGroup.color ? "border-line" : "border-2 border-accent"
                }`}
                aria-label="No colour"
              />
              {COLORS.map((color) => (
                <button
                  key={color}
                  onClick={() =>
                    void updateGroupMeta(currentGroup.id, {
                      name: currentGroup.name,
                      color,
                    })
                  }
                  style={{ background: color }}
                  className={`h-8 w-8 rounded-full ${
                    currentGroup.color === color
                      ? "ring-2 ring-accent ring-offset-2"
                      : ""
                  }`}
                  aria-label={`Colour ${color}`}
                />
              ))}
            </div>
            <button
              onClick={() => {
                void deleteGroup(currentGroup.id);
                setGroupId(null);
                setGroupSettings(false);
              }}
              className="rounded-lg border border-danger/50 px-4 py-2 text-danger"
            >
              Delete group (its lists stay)
            </button>
          </div>
        )}

        <ul className="min-h-0 flex-1 overflow-auto">
          {members.length === 0 && (
            <li className="flex flex-col items-center gap-3 px-4 py-8 text-center text-sm text-content-muted">
              No {noun}s in this group yet - add one below.
              {/* an empty group's one other use: getting rid of it,
                  without a trip into its settings */}
              <button
                onClick={() => {
                  void deleteGroup(currentGroup.id);
                  setGroupId(null);
                  setGroupSettings(false);
                }}
                className="rounded-lg border border-danger/50 px-4 py-2 text-danger"
              >
                Delete this group
              </button>
            </li>
          )}
          {members.map((list) => listRow(list))}
        </ul>

        {/* filling a group from inside it: a new list lands here
            directly, and an existing one can be moved in without going
            back out to its own settings */}
        <div className="flex flex-col gap-2 border-t border-line p-3">
          <div className="flex gap-2">
            <input
              value={newList}
              onChange={(e) => setNewList(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                const trimmed = newList.trim();
                if (!trimmed) return;
                void createList(trimmed, currentGroup.id, scope);
                setNewList("");
              }}
              placeholder={`New ${noun} in ${currentGroup.name}`}
              className="min-w-0 flex-1 rounded-lg border border-line bg-surface-alt px-3 py-2"
            />
            <button
              onClick={() => {
                const trimmed = newList.trim();
                if (!trimmed) return;
                void createList(trimmed, currentGroup.id, scope);
                setNewList("");
              }}
              className="rounded-lg bg-accent-fill px-4 py-2 font-medium text-white"
            >
              Add
            </button>
          </div>
          {outsiders.length > 0 && (
            <select
              value=""
              onChange={(e) => {
                if (!e.target.value) return;
                void setListGroup(Number(e.target.value), currentGroup.id);
              }}
              className="rounded-lg border border-line bg-surface-alt px-3 py-2 text-sm"
            >
              <option value="">Move an existing list in…</option>
              {outsiders.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.name}
                  {list.group_id !== null ? " (in another group)" : ""}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
    );
  }

  const addFromIndex = () => {
    const trimmed = newList.trim();
    if (!trimmed) return;
    if (newKind === "list") void createList(trimmed, null, scope);
    else void createGroup(trimmed);
    setNewList("");
  };

  if (!current) {
    // same visibility rule as the desktop panel: an auto list ({Category},
    // Birthdays) earns a row only while something unscheduled or a starred
    // manual task lives in it - and the ordering (favorites first, then sort order or
    // the alphabet) matches the desktop too
    const ungrouped = orderLists(
      scoped.lists.filter((l) => l.group_id === null),
      tasks,
      alpha,
    );
    const orderedGroups = orderGroups(scoped.groups, alpha);
    // starred lists lead, above the groups, as on the desktop panel;
    // orderLists already put them first among the ungrouped
    const starred = ungrouped.filter(
      (l) => l.favorite && !sinksInPanel(l.name),
    );
    const plain = ungrouped.filter(
      (l) => !l.favorite && !sinksInPanel(l.name),
    );
    // a group's row with its members under it, unless folded
    const groupBlock = (group: (typeof groups)[number]) => {
      const members = orderLists(
        scoped.lists.filter((l) => l.group_id === group.id),
        tasks,
        alpha,
      );
      const folded = collapsed.has(group.id);
      return (
        <Fragment key={`g${group.id}`}>
          <li className="flex items-stretch border-b border-line/60">
            <button
              onClick={() => toggleGroup(group.id)}
              aria-expanded={!folded}
              className="flex min-w-0 flex-1 items-center gap-2 py-4 pl-4 text-left"
            >
              <span
                aria-hidden
                className="w-6 shrink-0 text-center text-lg leading-none text-content-muted"
              >
                {folded ? "▸" : "▾"}
              </span>
              {group.color && (
                <span
                  aria-hidden
                  style={{ background: readable(group.color, "mark") }}
                  className="h-3 w-3 shrink-0 rounded-full"
                />
              )}
              <span className="min-w-0 wrap-break-word font-medium">
                {group.name}
              </span>
              <span className="ml-auto shrink-0 pl-3 text-sm text-content-muted">
                {members.length}
              </span>
            </button>
            <button
              onClick={() => setGroupId(group.id)}
              aria-label={`Open group ${group.name}`}
              className="shrink-0 px-4 text-content-muted"
            >
              ⋯
            </button>
          </li>
          {!folded && members.map((list) => listRow(list, true))}
        </Fragment>
      );
    };
    // TEST VARIANT: the index as cards, one column
    // the jump sheet: every list by name, with its group under it
    const jumpItems = orderLists(scoped.lists, tasks, alpha).filter((l) =>
      l.name.toLowerCase().includes(jumpQuery.trim().toLowerCase()),
    );
    const cardGrid = (items: List[], key: string, nested = false) =>
      items.length > 0 && (
        // the first block keeps the same 8px off the top as the last
        // card's margin leaves under it (a group's header has its own)
        <div
          key={key}
          data-nested={nested ? "" : undefined}
          className="first:pt-2"
        >
          {items.map((list) => (
            <ListCard
              key={list.id}
              list={list}
              count={countOf(list)}
              rows={8}
              lines={2}
              onOpen={() => setOpenId(list.id)}
            />
          ))}
        </div>
      );
    const groupCards = (group: (typeof groups)[number]) => {
      const members = orderLists(
        scoped.lists.filter((l) => l.group_id === group.id),
        tasks,
        alpha,
      );
      const folded = cardsCollapsed.has(group.id);
      return (
        <div key={`g${group.id}`}>
          <div
            data-toc={group.id}
            data-folded={folded ? "" : undefined}
            className="sticky top-0 z-10 flex items-center bg-surface pt-2"
          >
            <button
              onClick={() => toggleCardsGroup(group.id)}
              aria-expanded={!folded}
              className="flex min-w-0 flex-1 items-center gap-2 px-1 pb-2 text-left text-sm font-medium"
            >
              <span
                data-tri
                aria-hidden
                className="w-4 text-center text-content-muted"
              >
                {folded ? "▸" : "▾"}
              </span>
              {group.color && (
                <span
                  aria-hidden
                  style={{ background: readable(group.color, "mark") }}
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                />
              )}
              <span className="min-w-0 flex-1 truncate">{group.name}</span>
              <span className="shrink-0 text-xs text-content-muted">
                {members.length}
              </span>
            </button>
            <button
              onClick={() => setGroupId(group.id)}
              aria-label={`Open group ${group.name}`}
              className="shrink-0 px-3 pb-2 text-content-muted"
            >
              ⋯
            </button>
          </div>
          {!folded && cardGrid(members, `gm${group.id}`, true)}
        </div>
      );
    };
    return (
      <div className="relative flex h-full flex-col">
        {jumpOpen && (
          <div className="absolute inset-0 z-30 flex flex-col bg-surface">
            <div className="flex items-center gap-2 border-b border-line p-2">
              <input
                autoFocus
                value={jumpQuery}
                onChange={(e) => setJumpQuery(e.target.value)}
                placeholder={`Go to a ${noun}`}
                className="min-w-0 flex-1 rounded-lg border border-line bg-surface-alt px-3 py-2"
              />
              <button
                onClick={() => setJumpOpen(false)}
                aria-label="Close"
                className="px-3 py-2 text-content-muted"
              >
                ✕
              </button>
            </div>
            <ul className="min-h-0 flex-1 overflow-auto">
              {jumpItems.map((list) => (
                <li key={list.id}>
                  <button
                    onClick={() => {
                      setJumpOpen(false);
                      setOpenId(list.id);
                    }}
                    className="flex w-full items-center gap-2 border-b border-line/60 px-4 py-3 text-left"
                  >
                    {list.color && (
                      <span
                        aria-hidden
                        style={{ background: readable(list.color, "mark") }}
                        className="h-3 w-3 shrink-0 rounded-full"
                      />
                    )}
                    <span className="min-w-0 flex-1 truncate">
                      {list.favorite && <span className="text-accent">★ </span>}
                      {list.name}
                    </span>
                    <span className="shrink-0 text-xs text-content-muted">
                      {groups.find((g) => g.id === list.group_id)?.name ?? ""}
                    </span>
                  </button>
                </li>
              ))}
              {jumpItems.length === 0 && (
                <li className="px-4 py-8 text-center text-sm text-content-muted">
                  Nothing matches.
                </li>
              )}
            </ul>
          </div>
        )}
        {/* the desktop's Lists and Checklists pages, behind one tab */}
        <div
          role="tablist"
          aria-label="Kind of list"
          className="flex gap-1 border-b border-line p-2"
        >
          {(["todo", "checklist"] as const).map((kind) => (
            <button
              key={kind}
              role="tab"
              aria-selected={scope === kind}
              onClick={() => setScope(kind)}
              className={`flex-1 rounded-lg py-2 text-sm font-medium ${
                scope === kind
                  ? "bg-accent/15 text-accent"
                  : "text-content-muted"
              }`}
            >
              {kind === "checklist" ? "Checklists" : "Lists"}
            </button>
          ))}
        </div>
        {view === "cards" ? (
          <div className="relative min-h-0 flex-1">
          <div
            ref={cardsScroll}
            onScroll={onCardsScroll}
            className="h-full overflow-auto pl-2 pr-[29px]"
          >
            {scoped.groups.length === 0 && ungrouped.length === 0 && (
              <p className="px-2 py-8 text-center text-sm text-content-muted">
                {scope === "checklist"
                  ? "No checklists yet - for things you pack or check again and again."
                  : "No lists yet."}
              </p>
            )}
            {cardGrid(starred, "s")}
            {orderedGroups.filter((g) => !sinksInPanel(g.name)).map(groupCards)}
            {cardGrid(plain, "u")}
            {orderedGroups.filter((g) => sinksInPanel(g.name)).map(groupCards)}
            {cardGrid(
              ungrouped.filter((l) => sinksInPanel(l.name)),
              "us",
            )}
          </div>
          {/* scrubber: drag along it to scroll; a tree of the cards -
              triangles are groups, branches off their trunk their lists,
              loose dashes the lists outside groups */}
          {scrub.scrollable && (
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
              {/* marks run 5px..16px across: the strip is 21px so they
                  keep 5px clear on either side; the track keeps 8px off
                  the fields above and below, as the cards do, while the
                  whole strip's height still takes the finger */}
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
                    {/* a drawn triangle, not a glyph: its left edge
                        lines up with the root lists' dashes, as groups
                        sit on the same level as those lists */}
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
                ) : (
                  <span
                    key={m.key}
                    aria-hidden
                    style={{ top: `${m.at * 100}%` }}
                    className={`absolute h-px -translate-y-1/2 bg-content-muted ${
                      m.nested ? "left-2 w-2" : "left-[5px] w-2"
                    }`}
                  />
                ),
              )}
              </div>
            </div>
          )}
          </div>
        ) : (
        <ul className="min-h-0 flex-1 overflow-auto">
          {scoped.groups.length === 0 && ungrouped.length === 0 && (
            <li className="px-4 py-8 text-center text-sm text-content-muted">
              {scope === "checklist"
                ? "No checklists yet - for things you pack or check again and again."
                : "No lists yet."}
            </li>
          )}
          {/* groups open in place, members indented under them, so
              the whole hierarchy reads at a glance; the triangle folds
              a group, the gear opens its own screen (settings, filing
              lists in) */}
          {/* groups, then the lists outside them - and a "~" name
              (sinksInPanel) parks a group or list under all of those */}
          {starred.map((list) => listRow(list))}
          {orderedGroups.filter((g) => !sinksInPanel(g.name)).map(groupBlock)}
          {plain.map((list) => listRow(list))}
          {orderedGroups.filter((g) => sinksInPanel(g.name)).map(groupBlock)}
          {ungrouped
            .filter((l) => sinksInPanel(l.name))
            .map((list) => listRow(list))}
        </ul>
        )}
        {/* 8px everywhere: over the chips, between them and the field,
            and under the field down to the tab bar */}
        <div className="flex flex-col gap-2 border-t border-line p-2">
          {/* the same field makes both: a phone with no way to create a
              group could only ever see the ones a desktop had made; the
              view's chips share the row, so the buttons live in one place */}
          <div className="flex gap-2 text-xs">
            {(["list", "group"] as const).map((kind) => (
              <button
                key={kind}
                onClick={() => setNewKind(kind)}
                className={`rounded-full px-3 py-1 ${
                  newKind === kind
                    ? "bg-accent/15 text-accent"
                    : "border border-line text-content-muted"
                }`}
              >
                {kind === "list" ? (scope === "checklist" ? "Checklist" : "List") : "Group"}
              </button>
            ))}
            {/* TEST VARIANT: rows, or cards previewing each list */}
            <div role="group" aria-label="View" className="ml-auto flex gap-2">
              {(
                [
                  ["index", "Rows"],
                  ["cards", "Cards"],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  onClick={() => setView(v)}
                  aria-pressed={view === v}
                  className={`rounded-full px-3 py-1 ${
                    view === v
                      ? "bg-accent/15 text-accent"
                      : "border border-line text-content-muted"
                  }`}
                >
                  {label}
                </button>
              ))}
              <button
                onClick={() => {
                  setJumpQuery("");
                  setJumpOpen(true);
                }}
                className="rounded-full border border-line px-3 py-1 text-content-muted"
              >
                Go to…
              </button>
            </div>
          </div>
          <div className="flex gap-2">
            <input
              value={newList}
              onChange={(e) => setNewList(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addFromIndex()}
              placeholder={newKind === "list" ? `New ${noun}` : "New group"}
              className="min-w-0 flex-1 rounded-lg border border-line bg-surface-alt px-3 py-2"
            />
            <button
              onClick={addFromIndex}
              className="rounded-lg bg-accent-fill px-4 py-2 font-medium text-white"
            >
              Add
            </button>
          </div>
        </div>
      </div>
    );
  }

  // a checklist hiding its ticked items has nothing left to show
  const hidingAll =
    current.kind === "checklist" &&
    hideChecked.includes(current.id) &&
    checklistProgress(tasks, current).total > 0;

  const submit = () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    // a refused add gives the text back unless something new was typed
    void createTask({ title: trimmed, list_id: current.id }).then((ok) => {
      if (!ok) setTitle((now) => now || trimmed);
    });
    setTitle("");
  };

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-2 border-b border-line px-2 py-3">
        <button
          onClick={() => {
            setOpenId(null);
            setSettingsOpen(false);
          }}
          className="px-2 py-1 text-content-muted"
        >
          ‹ {currentGroup ? currentGroup.name : scopeTitle}
        </button>
        <span className="min-w-0 flex-1 truncate font-semibold">
          {current.name}
        </span>
        <ListKindMark list={current} phone />
        <button
          onClick={() => setSettingsOpen((v) => !v)}
          aria-label="List settings"
          className="px-3 text-content-muted"
        >
          ⋯
        </button>
      </header>
      {current.kind === "checklist" && <ChecklistStrip list={current} phone />}

      {settingsOpen && (
        // Inline rather than a modal: on a phone a dialog would cover
        // the very list its settings describe.
        <div className="flex flex-col gap-3 border-b border-line bg-surface-alt px-4 py-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-wide text-content-muted">
              Name
            </span>
            <input
              defaultValue={current.name}
              onBlur={(e) => {
                const trimmed = e.target.value.trim();
                if (trimmed && trimmed !== current.name) {
                  void renameList(current.id, trimmed);
                }
              }}
              className="rounded-lg border border-line bg-surface px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-wide text-content-muted">
              Description
            </span>
            <textarea
              // no Android suggestion popup over the keyboard (see MobileJournal)
              spellCheck={false}
              defaultValue={current.description}
              rows={2}
              onBlur={(e) => {
                if (e.target.value !== current.description) {
                  void updateListMeta(current.id, {
                    color: current.color,
                    description: e.target.value,
                  });
                }
              }}
              className="resize-none rounded-lg border border-line bg-surface px-3 py-2"
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() =>
                void updateListMeta(current.id, {
                  color: null,
                  description: current.description,
                })
              }
              className={`h-8 w-8 rounded-full border ${
                current.color ? "border-line" : "border-2 border-accent"
              }`}
              aria-label="No colour"
            />
            {COLORS.map((color) => (
              <button
                key={color}
                onClick={() =>
                  void updateListMeta(current.id, {
                    color,
                    description: current.description,
                  })
                }
                style={{ background: color }}
                className={`h-8 w-8 rounded-full ${
                  current.color === color
                    ? "ring-2 ring-accent ring-offset-2"
                    : ""
                }`}
                aria-label={`Colour ${color}`}
              />
            ))}
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-wide text-content-muted">
              Type
            </span>
            <select
              value={current.kind}
              onChange={(e) =>
                void updateListMeta(current.id, {
                  color: current.color,
                  description: current.description,
                  kind: e.target.value as List["kind"],
                })
              }
              className="rounded-lg border border-line bg-surface px-3 py-2"
            >
              <option value="todo">Todo (done clears overnight)</option>
              <option value="checklist">Checklist (checked items stay)</option>
            </select>
          </label>
          {current.kind === "checklist" && (
            <div className="flex gap-2">
              <button
                onClick={() => void setListStatuses(current.id, true)}
                className="flex-1 rounded-lg border border-line px-4 py-2"
              >
                Check all
              </button>
              <button
                onClick={() => void setListStatuses(current.id, false)}
                className="flex-1 rounded-lg border border-line px-4 py-2"
              >
                Uncheck all
              </button>
            </div>
          )}
          {groups.length > 0 && (
            <label className="flex flex-col gap-1">
              <span className="text-xs uppercase tracking-wide text-content-muted">
                Group
              </span>
              <select
                value={current.group_id ?? ""}
                onChange={(e) =>
                  void setListGroup(
                    current.id,
                    e.target.value === "" ? null : Number(e.target.value),
                  )
                }
                className="rounded-lg border border-line bg-surface px-3 py-2"
              >
                <option value="">No group</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm">Favourite</span>
            <Toggle
              checked={current.favorite}
              onChange={() => void toggleListFavorite(current.id)}
              label="Favourite"
            />
          </div>
          <button
            onClick={() => {
              void archiveList(current.id);
              setOpenId(null);
              setSettingsOpen(false);
            }}
            className="rounded-lg border border-danger/50 px-4 py-2 text-danger"
          >
            Archive list
          </button>
        </div>
      )}

      {sections.length === 0 ? (
        <p className="min-h-0 flex-1 px-4 py-8 text-center text-sm text-content-muted">
          {hidingAll ? "Everything is checked." : "This list is empty."}
        </p>
      ) : (
        <Sections sections={sections} extras={() => ({ showList: false })} />
      )}
      <div className="flex gap-2 border-t border-line p-3">
        <input
          ref={addField}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder={`New task in ${current.name}`}
          className="min-w-0 flex-1 rounded-lg border border-line bg-surface-alt px-3 py-2"
        />
        <button
          onClick={submit}
          className="rounded-lg bg-accent-fill px-4 py-2 font-medium text-white"
        >
          Add
        </button>
      </div>
    </div>
  );
}
