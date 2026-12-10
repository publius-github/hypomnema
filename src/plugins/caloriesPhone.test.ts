// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from "vitest";
import html from "../../plugins/calories/index.html?raw";
import kit from "../../plugins/_sdk/kit.js?raw";
import icons from "../../plugins/_sdk/icons.js?raw";
import seed from "../../plugins/calories/data/seed.js?raw";
import coach from "../../plugins/calories/data/coach.js?raw";
import core from "../../plugins/calories/core.js?raw";
import store from "../../plugins/calories/store.js?raw";
import ui from "../../plugins/calories/ui.js?raw";
import settings from "../../plugins/calories/settings.js?raw";
import dashboard from "../../plugins/calories/dashboard.js?raw";
import presets from "../../plugins/calories/presets.js?raw";
import app from "../../plugins/calories/app.js?raw";

// Calories as the phone shows it, end to end in jsdom: the page's own scripts over a
// stand-in for sdk.js (an in-memory storage, the app's bar, the back steps). Catches what
// a phone build would only show on the device: a screen that throws, a row that does not
// open. Charts is left out (it imports the chart modules).

const files = new Map<string, string>();
const steps: (() => void)[] = [];
let nav: { sections: { id: string; label: string }[]; current: string } | null = null;
const navListeners = new Set<(id: string) => void>();
const win = window as unknown as Record<string, unknown>;
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeAll(async () => {
  document.documentElement.dataset.compact = "";
  document.body.innerHTML = html.slice(html.indexOf("<body>") + 6, html.indexOf("<script src=\"data/seed.js\">"));
  win.scrollTo = () => {};
  win.hypomnema = {
    storage: {
      read: async (p: string) => files.get(p) ?? null,
      write: async (p: string, c: string) => void files.set(p, c),
      list: async () => [],
      remove: async (p: string) => void files.delete(p),
    },
    theme: { get: async () => ({ compact: true }), onChange: () => () => {} },
    host: { info: async () => ({ apiVersion: 1, locale: "en" }) },
    nav: {
      set: async (sections: never, current: string) => ((nav = { sections, current }), true),
      onSelect: (fn: (id: string) => void) => navListeners.add(fn),
    },
    back: {
      push: (fn: () => void) => {
        steps.push(fn);
        return () => steps.splice(steps.indexOf(fn), 1);
      },
    },
    metrics: {
      overview: async () => ({ metrics: [] }),
      since: async () => [],
      add: async () => {},
      update: async () => {},
      set: async () => {},
    },
  };
  for (const src of [icons, kit, seed, coach, core, store, ui, settings, dashboard, presets, app]) new Function(src)();
  await vi.waitFor(() => expect(document.querySelector(".hk-day")).not.toBeNull());
});

const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel);
const $$ = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
const byText = (sel: string, text: string) => $$(sel).find((e) => e.textContent?.includes(text));

describe("Calories on the phone", () => {
  it("hands its sections to the app's bar and hides its own tabs", () => {
    expect(nav?.sections.map((s) => s.label)).toEqual(["Dashboard", "Library", "Charts", "Settings"]);
    expect(nav?.current).toBe("dashboard");
    expect($("#tabs")?.hidden).toBe(true);
  });

  it("logs a food from the search screen and edits it from its row", async () => {
    $<HTMLButtonElement>(".hk-add-button")!.click();
    expect($(".hk-screen")).not.toBeNull();
    const field = $<HTMLInputElement>(".hk-screen .hk-add-field")!;
    field.value = "oats";
    field.dispatchEvent(new Event("input"));
    const hit = byText(".hk-screen .hk-list-row", "Oats")!;
    expect(hit).toBeTruthy();
    hit.click();
    const grams = $<HTMLInputElement>(".hk-sheet .hk-input")!;
    grams.value = "60";
    grams.dispatchEvent(new Event("input"));
    grams.form!.requestSubmit();
    await vi.waitFor(() => expect($(".hk-sheet")).toBeNull());
    $<HTMLButtonElement>(".hk-back")!.click();
    await tick();

    const row = byText(".diary-phone .hk-list-row", "Oats")!;
    expect(row.textContent).toContain("60 g");
    row.click();
    expect($(".hk-screen-label")?.textContent).toBe("Logged food");
    byText(".hk-screen .hk-row", "Delete from the day")!.click();
    await vi.waitFor(() => expect(byText(".diary-phone .hk-list-row", "Oats")).toBeUndefined());
  });

  it("asks the weight in a sheet", async () => {
    byText(".summary-card button", "Log weight")!.click();
    const input = $<HTMLInputElement>(".hk-sheet .hk-input")!;
    input.value = "80,5";
    input.dispatchEvent(new Event("input"));
    input.form!.requestSubmit();
    await vi.waitFor(() => expect($(".summary-card")?.textContent).toContain("80.5 kg"));
  });

  it("opens Settings from the app's bar as rows, and the goal screen with back", async () => {
    navListeners.forEach((fn) => fn("settings"));
    await vi.waitFor(() => expect(byText("#settings .hk-row", "Set a goal")).toBeTruthy());
    byText("#settings .hk-row", "Set a goal")!.click();
    expect(byText("#settings .hk-row", "Sex")).toBeTruthy();
    steps.pop()!();
    await tick();
    expect(byText("#settings .hk-row", "Set a goal")).toBeTruthy();
  });

  it("opens the Library's rows on editors, and asks before throwing changes away", async () => {
    navListeners.forEach((fn) => fn("presets"));
    await vi.waitFor(() => expect($(".library-phone")).not.toBeNull());
    const search = $<HTMLInputElement>(".library-phone .hk-add-field")!;
    search.value = "oats";
    search.dispatchEvent(new Event("input"));
    byText(".library-phone .hk-list-row", "Oats")!.click();
    expect($(".hk-screen-label")?.textContent).toBe("Built-in food");
    expect($<HTMLInputElement>(".hk-screen input[aria-label=Calories]")?.value).not.toBe("");
    $<HTMLButtonElement>(".hk-back")!.click();
    expect($(".hk-screen")).toBeNull();

    $<HTMLButtonElement>(".library-phone .hk-add-button")!.click();
    expect($(".hk-screen-label")?.textContent).toBe("New set or dish");
    byText(".hk-screen .hk-segmented button", "Dish")!.click();
    expect($(".hk-screen input[aria-label='Whole dish weighs, g']")).toBeTruthy();
    $<HTMLButtonElement>(".hk-back")!.click();
    expect($(".hk-sheet")?.getAttribute("aria-label")).toBe("Throw away your changes?");
    byText(".hk-sheet .hk-row", "Keep editing")!.click();
    expect($(".hk-screen")).not.toBeNull();
    steps.pop()!();
    byText(".hk-sheet .hk-row", "Discard")!.click();
    expect($(".hk-screen")).toBeNull();
    expect(steps).toHaveLength(0);
  });

  it("adds a food to a set with the grams typed, and saves it", async () => {
    navListeners.forEach((fn) => fn("presets"));
    await vi.waitFor(() => expect($(".library-phone")).not.toBeNull());
    const addName = $<HTMLInputElement>(".library-phone .hk-add-row .hk-add-field")!;
    addName.value = "My breakfast";
    $<HTMLButtonElement>(".library-phone .hk-add-button")!.click();
    // the name typed in the Library's add row comes into the editor
    expect($<HTMLTextAreaElement>(".hk-screen textarea[aria-label=Name]")!.value).toBe("My breakfast");
    byText(".hk-screen button", "Add a food")!.click();
    const field = $$(".hk-screen .hk-add-field").pop() as HTMLInputElement;
    field.value = "oats";
    field.dispatchEvent(new Event("input"));
    byText(".hk-screen .hk-list-row", "Oats")!.click();
    const grams = $<HTMLInputElement>(".hk-sheet .hk-input")!;
    grams.value = "45";
    grams.dispatchEvent(new Event("input"));
    grams.form!.requestSubmit();
    await vi.waitFor(() => expect($(".hk-sheet")).toBeNull());
    expect(byText(".hk-screen .item-card", "Oats")?.textContent).toContain("45 g");
    byText(".hk-screen .item-card", "Oats")!.querySelector<HTMLButtonElement>(".item-card-main")!.click();
    const again = $<HTMLInputElement>(".hk-sheet .hk-input")!;
    again.value = "50";
    again.dispatchEvent(new Event("input"));
    again.form!.requestSubmit();
    expect(byText(".hk-screen .item-card", "Oats")?.textContent).toContain("50 g");
    $<HTMLButtonElement>(".hk-screen .form-save")!.click();
    await vi.waitFor(() => expect($(".hk-screen")).toBeNull());
    expect(files.get("presets.json")).toContain("My breakfast");
    expect(files.get("presets.json")).toContain('"g":50');
  });
});
