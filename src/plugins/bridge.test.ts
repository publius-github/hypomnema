import { describe, expect, it, vi } from "vitest";
import { answer, CHANNEL, type BridgeDeps } from "./bridge";
import type { PluginInfo } from "../types";

const plugin: PluginInfo = {
  id: "calories",
  name: "Calories",
  description: "",
  version: "1.0.0",
  icon: "chart",
  entry: "index.html",
  permissions: ["storage"],
  error: null,
};

function deps(patch: Partial<BridgeDeps> = {}): BridgeDeps {
  return {
    read: vi.fn(async () => "text"),
    write: vi.fn(async () => {}),
    list: vi.fn(async () => ["a.yml"]),
    remove: vi.fn(async () => {}),
    metric: vi.fn(async () => ({ ok: 1 })),
    theme: () => ({ dark: true, colors: {}, fontFamily: "x", fontSize: "16px", fillMix: "100%", compact: false }),
    ...patch,
  };
}

const request = (method: string, args?: unknown, id = 1) => ({
  channel: CHANNEL,
  id,
  method,
  args,
});

describe("plugin bridge", () => {
  it("hands the page's sections to the phone's bar, and tells the desktop page it keeps its tabs", async () => {
    const nav = vi.fn();
    const sections = [{ id: "a", label: "Dashboard" }, { id: "b", label: "Settings" }];
    expect(await answer(plugin, request("nav.set", { sections, current: "b" }), deps({ nav }))).toMatchObject({ ok: true, result: true });
    expect(nav).toHaveBeenCalledWith({ sections, current: "b" });
    expect(await answer(plugin, request("nav.set", { sections, current: "b" }), deps())).toMatchObject({ ok: true, result: false });
    for (const args of [{ sections, current: "x" }, { sections: [], current: "a" }, { sections: [{ id: "a", label: "" }], current: "a" }]) {
      expect(await answer(plugin, request("nav.set", args), deps({ nav }))).toMatchObject({ ok: false });
    }
    expect(nav).toHaveBeenCalledTimes(1);
  });

  it("passes the page's back depth to the app, refusing what is not a count", async () => {
    const back = vi.fn();
    const d = deps({ back });
    expect(await answer(plugin, request("back.depth", { depth: 2 }), d)).toMatchObject({ ok: true });
    expect(back).toHaveBeenCalledWith(2);
    for (const depth of [-1, 1.5, "1"]) {
      expect(await answer(plugin, request("back.depth", { depth }), d)).toMatchObject({ ok: false });
    }
    expect(back).toHaveBeenCalledTimes(1);
  });

  it("ignores what is not a well-formed request", async () => {
    const d = deps();
    for (const junk of [
      null,
      "x",
      { id: 1, method: "storage.read" },
      { channel: "other", id: 1, method: "storage.read" },
      { channel: CHANNEL, id: "1", method: "storage.read" },
      { channel: CHANNEL, id: 1 },
    ]) {
      expect(await answer(plugin, junk, d)).toBeNull();
    }
    expect(d.read).not.toHaveBeenCalled();
  });

  it("routes the storage methods to the plugin's own storage", async () => {
    const d = deps();
    expect(await answer(plugin, request("storage.read", { path: "a.yml" }, 7), d)).toEqual({
      channel: CHANNEL,
      id: 7,
      ok: true,
      result: "text",
    });
    await answer(plugin, request("storage.write", { path: "a.yml", content: "x" }), d);
    expect(d.write).toHaveBeenCalledWith("a.yml", "x");
    const listed = await answer(plugin, request("storage.list", {}), d);
    expect(listed).toMatchObject({ ok: true, result: ["a.yml"] });
    expect(d.list).toHaveBeenCalledWith("");
    await answer(plugin, request("storage.remove", { path: "a.yml" }), d);
    expect(d.remove).toHaveBeenCalledWith("a.yml");
  });

  it("refuses storage to a plugin that did not ask for it", async () => {
    const d = deps();
    const quiet = { ...plugin, permissions: [] };
    const reply = await answer(quiet, request("storage.read", { path: "a.yml" }), d);
    expect(reply).toMatchObject({ ok: false });
    expect((reply as { error: string }).error).toContain("storage");
    expect(d.read).not.toHaveBeenCalled();
    // the theme needs no permission
    expect(await answer(quiet, request("theme.get"), d)).toMatchObject({ ok: true });
  });

  it("answers a wrong argument, an unknown method and a failing call with the reason", async () => {
    const d = deps({
      read: vi.fn(async () => {
        throw "plugin storage: invalid path";
      }),
    });
    expect(await answer(plugin, request("storage.write", { path: 3 }), d)).toMatchObject({
      ok: false,
      error: "path must be a string",
    });
    expect(await answer(plugin, request("fs.read"), d)).toMatchObject({
      ok: false,
      error: "unknown method fs.read",
    });
    // an Object.prototype name is no method either, and never reaches the Tracker
    expect(await answer(plugin, request("toString"), d)).toMatchObject({
      ok: false,
      error: "unknown method toString",
    });
    expect(d.metric).not.toHaveBeenCalled();
    expect(await answer(plugin, request("storage.read", { path: "../x.yml" }), d)).toMatchObject({
      ok: false,
      error: "plugin storage: invalid path",
    });
  });

  it("tells the plugin the API version", async () => {
    expect(await answer(plugin, request("host.info"), deps())).toMatchObject({
      ok: true,
      result: { apiVersion: 1 },
    });
  });

  it("routes the metric methods to the Tracker's commands for a plugin that asked for them", async () => {
    const d = deps();
    const withMetrics = { ...plugin, permissions: ["storage", "metrics"] };
    await answer(withMetrics, request("metrics.series", { metric: "weight", unit: "day", count: 30 }), d);
    expect(d.metric).toHaveBeenCalledWith("metric_series", { metric: "weight", unit: "day", count: 30 });
    await answer(withMetrics, request("metrics.set", { metric: "weight", date: "2026-12-08", value: 80.5 }), d);
    expect(d.metric).toHaveBeenCalledWith("measurement_set", { metric: "weight", date: "2026-12-08", value: 80.5 });
    await answer(withMetrics, request("metrics.update", { id: "weight", def: { id: "weight", goal: 75 } }), d);
    expect(d.metric).toHaveBeenCalledWith("metric_update", { id: "weight", def: { id: "weight", goal: 75 } });
  });

  it("never lets a plugin remove a metric, or touch them without the permission", async () => {
    const d = deps();
    const withMetrics = { ...plugin, permissions: ["storage", "metrics"] };
    expect(await answer(withMetrics, request("metrics.update", { id: "weight", def: null }), d)).toMatchObject({ ok: false });
    expect(await answer(withMetrics, request("metrics.set", { metric: "weight", date: "2026-12-08", value: "80" }), d)).toMatchObject({ ok: false, error: "value must be a number" });
    const reply = await answer(plugin, request("metrics.overview"), d);
    expect(reply).toMatchObject({ ok: false });
    expect((reply as { error: string }).error).toContain("metrics");
    expect(d.metric).not.toHaveBeenCalled();
  });
});
