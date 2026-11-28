// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (cmd: string, args?: unknown) => invokeMock(cmd, args),
}));

async function fresh() {
  vi.resetModules();
  return import("./devicePrefs");
}

describe("device prefs", () => {
  beforeEach(() => {
    localStorage.clear();
    invokeMock.mockReset();
    invokeMock.mockResolvedValue(undefined);
  });

  it("the file wins over a stale or lost localStorage value", async () => {
    localStorage.setItem("hypomnema.desktop.dayCards", "0");
    invokeMock.mockImplementation(async (cmd: string) =>
      cmd === "device_prefs_get"
        ? { "hypomnema.desktop.dayCards": "1" }
        : undefined,
    );
    const prefs = await fresh();
    expect(prefs.getDevicePref("hypomnema.desktop.dayCards")).toBe("0");
    await prefs.loadDevicePrefs();
    expect(prefs.getDevicePref("hypomnema.desktop.dayCards")).toBe("1");
    expect(localStorage.getItem("hypomnema.desktop.dayCards")).toBe("1");
  });

  it("a choice made before the file existed is written through to it", async () => {
    localStorage.setItem("kb-tree-width", "300");
    invokeMock.mockImplementation(async (cmd: string) =>
      cmd === "device_prefs_get" ? {} : undefined,
    );
    const prefs = await fresh();
    await prefs.loadDevicePrefs();
    expect(invokeMock).toHaveBeenCalledWith("device_pref_set", {
      key: "kb-tree-width",
      value: "300",
    });
  });

  it("a set goes to the file and notifies", async () => {
    const prefs = await fresh();
    const listener = vi.fn();
    prefs.subscribeDevicePrefs(listener);
    prefs.setDevicePref("hypomnema.desktop.dayCards", "1");
    expect(listener).toHaveBeenCalled();
    expect(prefs.getDevicePref("hypomnema.desktop.dayCards")).toBe("1");
    expect(invokeMock).toHaveBeenCalledWith("device_pref_set", {
      key: "hypomnema.desktop.dayCards",
      value: "1",
    });
  });
});
