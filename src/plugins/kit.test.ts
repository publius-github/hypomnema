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
});
