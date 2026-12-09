// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import source from "../../plugins/_sdk/kit.js?raw";

// plugins/_sdk/kit.js is a plain browser script: run it the way a plugin page does, with
// a stand-in for sdk.js's back steps
const steps: (() => void)[] = [];
const win = window as unknown as Record<string, unknown>;
win.hypomnema = {
  back: {
    push: (fn: () => void) => {
      steps.push(fn);
      return () => steps.splice(steps.indexOf(fn), 1);
    },
  },
};
new Function(source)();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const K = win.hyKit as any;

const sheet = () => document.querySelector(".hk-sheet");
const radios = () => [...document.querySelectorAll<HTMLButtonElement>(".hk-sheet [role=radio]")];

beforeEach(() => {
  document.body.replaceChildren();
  steps.length = 0;
});

describe("plugin phone kit (= src/mobile/settings/rows.tsx)", () => {
  it("shows a choice's label and picks another in a sheet that the back step closes", () => {
    const onChange = vi.fn();
    const row = K.choiceRow({ label: "Voice", value: "b", options: [{ value: "a", label: "Gentle" }, { value: "b", label: "Brutal" }], onChange });
    document.body.append(row);
    expect(row.querySelector(".hk-value").textContent).toBe("Brutal");
    row.click();
    expect(sheet()?.getAttribute("aria-label")).toBe("Voice");
    expect(radios().map((r) => r.getAttribute("aria-checked"))).toEqual(["false", "true"]);
    expect(steps).toHaveLength(1);
    radios()[0].click();
    expect(onChange).toHaveBeenCalledWith("a");
    expect(sheet()).toBeNull();
    expect(steps).toHaveLength(0);

    row.click();
    steps.pop()!(); // the phone's back press
    expect(sheet()).toBeNull();
  });

  it("takes a custom number only within its range, with a decimal comma", () => {
    const onChange = vi.fn();
    const row = K.numberRow({ label: "Weight", value: 80, presets: [70, 80], min: 30, max: 300, decimals: 1, onChange });
    document.body.append(row);
    row.click();
    radios()[2].click(); // Custom
    const input = document.querySelector<HTMLInputElement>(".hk-input")!;
    const set = document.querySelector<HTMLButtonElement>(".hk-set")!;
    for (const [text, ok] of [["20", false], ["101,35", true], ["", false]] as const) {
      input.value = text;
      input.dispatchEvent(new Event("input"));
      expect(set.disabled).toBe(!ok);
    }
    input.value = "101,35";
    input.dispatchEvent(new Event("input"));
    input.form!.requestSubmit();
    expect(onChange).toHaveBeenCalledWith(101.4);
  });

  it("offers Not set for an optional number and opens on the field without presets", () => {
    const onChange = vi.fn();
    const row = K.numberRow({ label: "Target", value: null, min: 30, max: 300, optional: true, onChange });
    expect(row.querySelector(".hk-value").textContent).toBe("Not set");
    row.click();
    expect(radios()[0].getAttribute("aria-checked")).toBe("true");
    document.body.replaceChildren();
    K.numberRow({ label: "Age", value: null, min: 10, max: 100, onChange }).click();
    expect(document.querySelector(".hk-input")).not.toBeNull();
  });

  it("makes the whole row the switch", () => {
    const onChange = vi.fn();
    const row = K.switchRow({ label: "On", checked: false, onChange });
    expect(row.getAttribute("role")).toBe("switch");
    row.click();
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("steps the day in its header and offers Today away from today", () => {
    const onDate = vi.fn();
    const header = K.dayHeader({ date: "2026-12-08", today: "2026-12-09", onDate });
    expect(header.querySelector(".hk-day-name").textContent).toBe("Yesterday");
    header.querySelector("[aria-label='Next day']").click();
    expect(onDate).toHaveBeenLastCalledWith("2026-12-09");
    header.querySelector("[aria-label='Previous day']").click();
    expect(onDate).toHaveBeenLastCalledWith("2026-12-07");
    header.querySelector(".hk-today").click();
    expect(onDate).toHaveBeenLastCalledWith("2026-12-09");
    expect(K.dayHeader({ date: "2026-12-09", today: "2026-12-09", onDate }).querySelector(".hk-today")).toBeNull();
  });

  it("opens a full screen that Back and the back step close, and repaints its body", () => {
    let n = 0;
    const onClose = vi.fn();
    const scr = K.screen({ label: "Edit", onClose }, () => K.h("p", { text: `paint ${++n}` }));
    expect(document.querySelector(".hk-screen-body")?.textContent).toBe("paint 1");
    scr.paint();
    expect(document.querySelector(".hk-screen-body")?.textContent).toBe("paint 2");
    expect(steps).toHaveLength(1);
    document.querySelector<HTMLButtonElement>(".hk-back")!.click();
    expect(document.querySelector(".hk-screen")).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(steps).toHaveLength(0);
  });

  it("asks a number in a sheet with the action named", () => {
    const onSet = vi.fn();
    K.askNumber({ title: "Weight, kg", value: 80, min: 20, max: 400, decimals: 1, action: "Save", onSet });
    expect(document.querySelector(".hk-set")?.textContent).toBe("Save");
    const input = document.querySelector<HTMLInputElement>(".hk-input")!;
    input.value = "81,2";
    input.dispatchEvent(new Event("input"));
    input.form!.requestSubmit();
    expect(onSet).toHaveBeenCalledWith(81.2);
    expect(sheet()).toBeNull();
  });
});
