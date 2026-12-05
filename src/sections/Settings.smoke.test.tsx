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
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ setTheme: vi.fn(async () => {}) }),
}));
vi.mock("@tauri-apps/plugin-notification", () => ({
  isPermissionGranted: vi.fn(async () => false),
  requestPermission: vi.fn(async () => "denied"),
  sendNotification: vi.fn(),
}));
vi.mock("@tauri-apps/plugin-updater", () => ({
  check: vi.fn(async () => null),
}));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: vi.fn(),
  ask: vi.fn(async () => false),
}));

import Settings from "./Settings";
import { useAppStore } from "../store";
import { baseHandlers, defaultConfig } from "../test/fixtures";
import { dispatchCommands } from "../test/tauriMocks";

/** A vault is open and the defaults are known. */
function seed(patch: Partial<typeof defaultConfig> = {}) {
  dispatchCommands(invokeMock, baseHandlers({ config_update: () => defaultConfig }));
  useAppStore.setState({
    vaultPath: "/test/vault",
    config: { ...defaultConfig, ...patch },
    defaults: defaultConfig,
  });
}

describe("Settings smoke", () => {
  // several renders per file: without this the previous page stays in
  // the document and every query finds two of everything
  // jsdom has no layout, so it ships no scrollIntoView; the search jump
  // calls it on the group it lands on
  Element.prototype.scrollIntoView = vi.fn();

  it("opens on General and switches to another tab", async () => {
    seed();
    render(<Settings />);

    expect(screen.getByText("Fonts & sizes")).toBeTruthy();
    expect(screen.getByText("Left bar")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tasks" }));
    expect(screen.getByText("Task cards")).toBeTruthy();
    expect(screen.getByText("Day and list columns")).toBeTruthy();
  });

  it("lists the bundled plugins on the Plugins tab and switches one on", async () => {
    seed();
    useAppStore.setState({
      plugins: [
        {
          id: "calories",
          name: "Calories",
          description: "Food and calories",
          version: "1.0.0",
          icon: "chart",
          entry: "index.html",
          permissions: ["storage"],
          error: null,
        },
        {
          id: "broken",
          name: "broken",
          description: "",
          version: "",
          icon: "grid",
          entry: "index.html",
          permissions: [],
          error: "manifest.json is missing",
        },
      ],
    });
    render(<Settings />);

    fireEvent.click(screen.getByRole("button", { name: "Plugins" }));
    expect(screen.getByText("Food and calories")).toBeTruthy();
    expect(screen.getByText("Asks for: storage")).toBeTruthy();
    expect(screen.getByText(/manifest.json is missing/)).toBeTruthy();

    // one that cannot be used does not switch on
    fireEvent.click(screen.getByLabelText(/^broken/));
    expect(invokeMock).not.toHaveBeenCalledWith(
      "config_update",
      expect.anything(),
    );

    fireEvent.click(screen.getByLabelText(/^Calories 1.0.0/));
    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith("config_update", {
        patch: { plugins_enabled: ["calories"] },
      }),
    );
  });

  it("offers Google sign-in on the Sync tab and signs in", async () => {
    dispatchCommands(
      invokeMock,
      baseHandlers({
        config_update: () => defaultConfig,
        google_status: () => ({
          available: true,
          signed_in: false,
          email: null,
          name: null,
        }),
        google_sign_in: () => ({
          available: true,
          signed_in: true,
          email: "me@example.com",
          name: "Me",
        }),
        sync_standing: () => ({
          pending: 0,
          last_pass_at: null,
          last_error: null,
        }),
        sync_conflicts_list: () => [],
      }),
    );
    useAppStore.setState({
      vaultPath: "C:\\Users\\me\\Dropbox\\vault",
      config: defaultConfig,
      defaults: defaultConfig,
    });
    render(<Settings />);

    fireEvent.click(screen.getByRole("button", { name: "Sync" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Sign in with Google" }),
    );

    expect(await screen.findByText("me@example.com")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sync now" })).toBeTruthy();
    // a vault inside a Dropbox folder would be synced twice
    expect(screen.getByText(/sits inside a Dropbox folder/)).toBeTruthy();
  });

  it("finds a setting on another tab and jumps to its group", async () => {
    seed();
    render(<Settings />);

    fireEvent.change(screen.getByPlaceholderText("Search settings..."), {
      target: { value: "remind ahead" },
    });
    const hit = await screen.findByText("Remind ahead of a timed task");
    fireEvent.click(hit);

    // the jump landed on the tab the hit named, with the group open
    expect(screen.getByText("Due-task notifications")).toBeTruthy();
    expect(
      screen.getByText("Remind ahead of a timed task, minutes (0 = at its time)"),
    ).toBeTruthy();
    // and the query is cleared, so the dropdown no longer covers the page
    expect(
      (screen.getByPlaceholderText("Search settings...") as HTMLInputElement)
        .value,
    ).toBe("");
  });

  it("says so when nothing matches", () => {
    seed();
    render(<Settings />);

    fireEvent.change(screen.getByPlaceholderText("Search settings..."), {
      target: { value: "zzzz" },
    });
    expect(screen.getByText(/Nothing matches/)).toBeTruthy();
  });

  it("resets every setting but the notes folder from General", async () => {
    seed({ theme: "light", ui_font: "Comic Sans", kb_path: "D:/notes" });
    render(<Settings />);
    fireEvent.click(screen.getByRole("button", { name: "Reset all settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith(
        "config_update",
        expect.objectContaining({
          patch: expect.objectContaining({
            theme: defaultConfig.theme,
            ui_font: defaultConfig.ui_font,
          }),
        }),
      ),
    );
    // the notes folder is kept by leaving it out of the patch
    const call = invokeMock.mock.calls.find(([cmd]) => cmd === "config_update");
    expect(call?.[1]).not.toHaveProperty("patch.kb_path");
    expect(invokeMock).toHaveBeenCalledWith("settings_backup", undefined);
  });

  it("switches to another vault folder from Data after a confirmation", async () => {
    const { open } = await import("@tauri-apps/plugin-dialog");
    vi.mocked(open).mockResolvedValueOnce("D:/other-vault");
    seed();
    dispatchCommands(
      invokeMock,
      baseHandlers({
        config_update: () => defaultConfig,
        vault_select: () => defaultConfig,
        backups_list: () => ({ db: [], config: [] }),
        lists_archived: () => [],
        engine_run: () => ({ errors: [] }),
      }),
    );
    render(<Settings />);
    fireEvent.click(screen.getByRole("button", { name: "Data" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Change" })[0]);
    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith("vault_select", {
        path: "D:/other-vault",
      }),
    );
  });

  it("offers a reset only for a group that left its defaults", async () => {
    // a changed done display lives in the columns group; the cards
    // group is untouched
    seed({ done_display: "inline" });
    render(<Settings />);
    fireEvent.click(screen.getByRole("button", { name: "Tasks" }));

    const resets = screen.getAllByTitle(
      "Put every field in this group back to its factory default",
    );
    expect(resets.length).toBe(1);

    fireEvent.click(resets[0]);
    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith(
        "config_update",
        expect.objectContaining({
          patch: expect.objectContaining({
            done_display: defaultConfig.done_display,
          }),
        }),
      ),
    );
  });

  it("wears the same checkbox on a group that is only knobs", () => {
    seed({ calendar_yearly_years: 4, settings_advanced: true });
    render(<Settings />);
    fireEvent.click(
      screen.getByRole("button", { name: "Recurring & calendar" }),
    );

    const projections = screen.getByRole("checkbox", {
      name: /Calendar projections/,
    }) as HTMLInputElement;
    expect(projections.checked).toBe(true);
    // the bucket thresholds sit at their defaults, so they stay folded
    const buckets = screen.getByRole("checkbox", {
      name: /Cadence buckets/,
    }) as HTMLInputElement;
    expect(buckets.checked).toBe(false);
    expect(screen.queryByText("Minimum firings per year")).toBeNull();
  });
});
