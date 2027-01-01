// @vitest-environment jsdom
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (cmd: string, args?: unknown) => invokeMock(cmd, args),
}));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async () => () => {}),
}));

import MobileApp from "./MobileApp";
import { useAppStore } from "../store";
import { baseHandlers, defaultConfig, makeTask } from "../test/fixtures";
import { dispatchCommands } from "../test/tauriMocks";
import { todayISO } from "../lib/tasks";

describe("MobileApp smoke", () => {
  it("shows today's tasks and completes one by tapping its box", async () => {
    const today = todayISO();
    const task = makeTask({ title: "water the plants", scheduled_date: today });
    dispatchCommands(
      invokeMock,
      baseHandlers({
        tasks_snapshot: () => [task],
        task_update: () => ({ ...task, status: "done" }),
      }),
    );
    useAppStore.setState({
      config: defaultConfig,
      vaultPath: "/vault",
      lists: [],
      tasks: [task],
      today,
    });

    render(<MobileApp />);

    fireEvent.click(await screen.findByRole("button", { name: /Status: To Do/ }));
    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith("task_update", {
        id: task.id,
        patch: { status: "done" },
      }),
    );
  });

  it("opens the editor from the body of a row, not from its box", async () => {
    const today = todayISO();
    const task = makeTask({ title: "stretch", scheduled_date: today });
    dispatchCommands(
      invokeMock,
      baseHandlers({ tasks_snapshot: () => [task] }),
    );
    useAppStore.setState({
      config: defaultConfig,
      vaultPath: "/vault",
      lists: [],
      tasks: [task],
      today,
    });

    render(<MobileApp />);

    fireEvent.click(await screen.findByText("stretch"));
    expect(await screen.findByDisplayValue("stretch")).toBeTruthy();
    expect(invokeMock).not.toHaveBeenCalledWith("task_update", expect.anything());
  });

  it("lays the day out like the desktop column: closed sections, drop action", async () => {
    const today = todayISO();
    const open = makeTask({ id: 1, title: "open one", scheduled_date: today });
    const later = makeTask({
      id: 2,
      title: "later one",
      scheduled_date: today,
      status: "postponed",
    });
    dispatchCommands(
      invokeMock,
      baseHandlers({
        tasks_snapshot: () => [open, later],
        task_update: () => ({ ...open, status: "dropped" }),
      }),
    );
    useAppStore.setState({
      config: {
        ...defaultConfig,
        done_display: "separate",
        folded_sections: ["postponed"],
        sync_auto: false,
      },
      vaultPath: "/vault",
      lists: [],
      tasks: [open, later],
      today,
    });

    render(<MobileApp />);

    // a section set to start folded shows only its plate; a click opens it
    expect(await screen.findByText("Postponed")).toBeTruthy();
    expect(screen.queryByText("later one")).toBeNull();
    fireEvent.click(screen.getByText("Postponed"));
    expect(screen.getByText("later one")).toBeTruthy();
    fireEvent.click(screen.getAllByLabelText("Task actions")[0]);
    fireEvent.click(screen.getByText("Drop"));
    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith("task_update", {
        id: open.id,
        patch: { status: "dropped" },
      }),
    );
  });

  it("adds a task to the day being shown", async () => {
    const today = todayISO();
    dispatchCommands(
      invokeMock,
      baseHandlers({
        tasks_snapshot: () => [],
        task_create: () => makeTask({ title: "call the dentist" }),
      }),
    );
    useAppStore.setState({
      config: defaultConfig,
      vaultPath: "/vault",
      lists: [],
      tasks: [],
      today,
    });

    render(<MobileApp />);

    fireEvent.click(await screen.findByText("+ Task"));
    fireEvent.change(await screen.findByPlaceholderText(/New task for/), {
      target: { value: "call the dentist" },
    });
    fireEvent.click(screen.getByText("Add"));

    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith("task_create", {
        new: expect.objectContaining({
          title: "call the dentist",
          scheduled_date: today,
        }),
      }),
    );
  });

  it("edits a task's title from the task editor", async () => {
    const today = todayISO();
    const task = makeTask({ title: "call mum", scheduled_date: today });
    dispatchCommands(
      invokeMock,
      baseHandlers({
        tasks_snapshot: () => [task],
        task_update: () => ({ ...task, title: "call mum back" }),
      }),
    );
    useAppStore.setState({
      config: { ...defaultConfig, sync_auto: false },
      vaultPath: "/vault",
      lists: [],
      tasks: [task],
      today,
    });

    render(<MobileApp />);

    fireEvent.click(await screen.findByLabelText("Task actions"));
    fireEvent.click(screen.getByText("Edit"));
    const title = await screen.findByDisplayValue("call mum");
    fireEvent.change(title, { target: { value: "call mum back" } });
    fireEvent.blur(title);

    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith("task_update", {
        id: task.id,
        patch: { title: "call mum back" },
      }),
    );
  });

  it("adds a subtask from the task's action sheet", async () => {
    const today = todayISO();
    const task = makeTask({ title: "call mum", scheduled_date: today });
    dispatchCommands(
      invokeMock,
      baseHandlers({
        tasks_snapshot: () => [task],
        task_create: () => makeTask({ title: "ask about dad" }),
      }),
    );
    useAppStore.setState({
      config: { ...defaultConfig, sync_auto: false },
      vaultPath: "/vault",
      lists: [],
      tasks: [task],
      today,
    });

    render(<MobileApp />);

    fireEvent.click(await screen.findByLabelText("Task actions"));
    fireEvent.click(screen.getByText("Add subtask"));
    fireEvent.change(screen.getByLabelText("New subtask"), {
      target: { value: "ask about dad" },
    });
    fireEvent.submit(screen.getByLabelText("New subtask"));

    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith("task_create", {
        new: expect.objectContaining({
          title: "ask about dad",
          parent_task_id: task.id,
        }),
      }),
    );
  });

  it("creates a list from the lists tab", async () => {
    dispatchCommands(
      invokeMock,
      baseHandlers({
        tasks_snapshot: () => [],
        list_create: () => ({ id: 7, name: "Errands" }),
      }),
    );
    useAppStore.setState({
      config: { ...defaultConfig, sync_auto: false },
      vaultPath: "/vault",
      lists: [],
      tasks: [],
      today: todayISO(),
    });

    render(<MobileApp />);

    fireEvent.click(await screen.findByText("Lists"));
    fireEvent.click(await screen.findByText("+ List"));
    fireEvent.change(await screen.findByPlaceholderText("New list"), {
      target: { value: "Errands" },
    });
    fireEvent.click(screen.getByText("Add"));

    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith("list_create", {
        name: "Errands",
        color: null,
      }),
    );
  });

  it("previews each list as a card in the cards view and opens it on a tap", async () => {
    const list = {
      id: 3,
      name: "Errands",
      sort_order: 0,
      color: null,
      archived: false,
      auto: false,
      favorite: false,
      description: "",
      kind: "todo" as const,
      group_id: null,
    };
    const tasks = Array.from({ length: 10 }, (_, i) =>
      makeTask({ id: 100 + i, title: `errand ${i}`, list_id: 3, sort_order: i }),
    );
    dispatchCommands(
      invokeMock,
      baseHandlers({ tasks_snapshot: () => tasks, lists_all: () => [list] }),
    );
    useAppStore.setState({
      config: { ...defaultConfig, sync_auto: false },
      vaultPath: "/vault",
      lists: [list],
      tasks,
      today: todayISO(),
    });

    render(<MobileApp />);

    fireEvent.click(await screen.findByText("Lists"));
    // the card shows the first eight tasks and counts the cut ones
    expect(await screen.findByText("errand 0")).toBeTruthy();
    expect(screen.getByText("errand 7")).toBeTruthy();
    expect(screen.queryByText("errand 8")).toBeNull();
    expect(screen.getByText("+2 more")).toBeTruthy();

    // a tap on the card opens the list screen
    fireEvent.click(screen.getByText("errand 0"));
    expect(await screen.findByRole("button", { name: "Back to Lists" })).toBeTruthy();
  });

  it("jumps to a list by name from the Go to sheet", async () => {
    const list = {
      id: 3,
      name: "Errands",
      sort_order: 0,
      color: null,
      archived: false,
      auto: false,
      favorite: false,
      description: "",
      kind: "todo" as const,
      group_id: null,
    };
    const tasks = Array.from({ length: 10 }, (_, i) =>
      makeTask({ id: 100 + i, title: `errand ${i}`, list_id: 3, sort_order: i }),
    );
    dispatchCommands(
      invokeMock,
      baseHandlers({ tasks_snapshot: () => tasks, lists_all: () => [list] }),
    );
    useAppStore.setState({
      config: { ...defaultConfig, sync_auto: false },
      vaultPath: "/vault",
      lists: [list],
      tasks,
      today: todayISO(),
    });

    render(<MobileApp />);

    fireEvent.click(await screen.findByText("Lists"));
    fireEvent.click(await screen.findByRole("button", { name: "Go to…" }));
    fireEvent.change(screen.getByPlaceholderText("Go to a list"), {
      target: { value: "err" },
    });
    // the sheet lies over the index, so its entry is the first match
    fireEvent.click((await screen.findAllByText(list.name))[0]);
    expect(await screen.findByRole("button", { name: "Back to Lists" })).toBeTruthy();
  });

  it("goes to a group from the Go to tree, and back to the index by its tab", async () => {
    const base = {
      sort_order: 0,
      color: null,
      archived: false,
      auto: false,
      favorite: false,
      description: "",
      kind: "todo" as const,
    };
    const lists = [
      { ...base, id: 3, name: "Errands", group_id: 7 },
      { ...base, id: 4, name: "Loose", group_id: null },
    ];
    const groups = [{ id: 7, name: "Home", color: null, sort_order: 0 }];
    const tasks = [makeTask({ id: 100, title: "buy bread", list_id: 3 })];
    dispatchCommands(
      invokeMock,
      baseHandlers({
        tasks_snapshot: () => tasks,
        lists_all: () => lists,
        list_groups_all: () => groups,
      }),
    );
    useAppStore.setState({
      config: { ...defaultConfig, sync_auto: false },
      vaultPath: "/vault",
      lists,
      groups,
      tasks,
      today: todayISO(),
    });

    render(<MobileApp />);

    const tab = await screen.findByRole("button", { name: "Lists" });
    fireEvent.click(tab);
    fireEvent.click(await screen.findByRole("button", { name: "Go to…" }));
    // a list's name keeps its group over it, and drops the lists outside
    fireEvent.change(screen.getByPlaceholderText("Go to a list"), {
      target: { value: "err" },
    });
    expect(screen.queryByRole("button", { name: "Loose" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Home" }));

    // the group's lists are the index's cards, their tasks in sight
    expect(await screen.findByLabelText("Group settings")).toBeTruthy();
    fireEvent.click(screen.getByText("buy bread"));
    expect(await screen.findByRole("button", { name: "Back to Home" })).toBeTruthy();

    // the tab pressed again leaves both the list and the group
    fireEvent.click(tab);
    expect(await screen.findByRole("button", { name: "Go to…" })).toBeTruthy();
  });

  it("reaches Upcoming through the More tab and adds a birthday", async () => {
    dispatchCommands(
      invokeMock,
      baseHandlers({
        tasks_snapshot: () => [],
        upcoming_events: () => ({ events: [], errors: [] }),
        birthdays_list: () => ({ birthdays: [], errors: [] }),
        recurring_list: () => ({ rules: [], errors: [] }),
        birthday_add: () => null,
      }),
    );
    useAppStore.setState({
      config: { ...defaultConfig, sync_auto: false },
      vaultPath: "/vault",
      lists: [],
      tasks: [],
      today: todayISO(),
    });

    render(<MobileApp />);

    fireEvent.click(await screen.findByText("More"));
    fireEvent.click(await screen.findByText("Upcoming"));
    fireEvent.click(await screen.findByText("Birthdays"));
    fireEvent.click(await screen.findByText("+ Add"));
    fireEvent.change(screen.getByPlaceholderText("Whose birthday"), {
      target: { value: "Ada" },
    });
    fireEvent.change(screen.getByPlaceholderText("MM-DD"), {
      target: { value: "12-10" },
    });
    fireEvent.click(screen.getByText("Add"));

    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith("birthday_add", {
        entry: { name: "Ada", date: "12-10", year: null },
      }),
    );
  });

  it("offers Undo after a delete and restores through it", async () => {
    const today = todayISO();
    const task = makeTask({ title: "feed the cat", scheduled_date: today });
    const deleted = { tasks: [task], rule_run: null };
    dispatchCommands(
      invokeMock,
      baseHandlers({
        tasks_snapshot: () => [task],
        task_delete: () => deleted,
        task_restore: () => [task],
      }),
    );
    useAppStore.setState({
      config: { ...defaultConfig, sync_auto: false },
      vaultPath: "/vault",
      lists: [],
      tasks: [task],
      today,
      undoEntry: null,
    });

    render(<MobileApp />);

    fireEvent.click(await screen.findByLabelText("Task actions"));
    fireEvent.click(screen.getByText("Delete"));
    fireEvent.click(await screen.findByText("Undo"));

    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith("task_restore", { deleted }),
    );
  });

  it("searches everything from the day header", async () => {
    dispatchCommands(
      invokeMock,
      baseHandlers({
        tasks_snapshot: () => [],
        tasks_search: () => [makeTask({ title: "buy searchlight" })],
        kb_search: () => [],
        journal_search: () => [],
      }),
    );
    useAppStore.setState({
      config: { ...defaultConfig, sync_auto: false },
      vaultPath: "/vault",
      lists: [],
      tasks: [],
      today: todayISO(),
    });

    render(<MobileApp />);

    fireEvent.click(await screen.findByLabelText("Search"));
    fireEvent.change(
      screen.getByPlaceholderText("Search tasks, notes and journal..."),
      { target: { value: "search" } },
    );

    expect(await screen.findByText("buy searchlight")).toBeTruthy();
    expect(invokeMock).toHaveBeenCalledWith("tasks_search", {
      query: "search",
    });
  });

  it("switches to another tab", async () => {
    dispatchCommands(
      invokeMock,
      baseHandlers({ tasks_snapshot: () => [], kb_tree: () => [] }),
    );
    useAppStore.setState({
      config: defaultConfig,
      vaultPath: "/vault",
      lists: [],
      tasks: [],
      today: todayISO(),
    });

    render(<MobileApp />);

    fireEvent.click(await screen.findByText("Notes"));
    expect(await screen.findByText("Nothing here.")).toBeTruthy();
  });
});
