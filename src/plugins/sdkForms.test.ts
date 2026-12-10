// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import sdk from "../../plugins/_sdk/sdk.js?raw";

// A plugin's frame is sandboxed without allow-forms, where a browser blocks a form's
// submission before its "submit" event: sdk.js fires the event itself on a submit
// button's click and on Enter in a field. jsdom has no sandbox, so a real submission
// would also fire the event: the test counts that the handler runs exactly once.

beforeAll(() => {
  new Function(sdk)();
});

function form(disabled = false) {
  const el = document.createElement("form");
  el.innerHTML = `<input name="g"><button${disabled ? " disabled" : ""}>Set</button><button type="button">Other</button>`;
  document.body.append(el);
  let submits = 0;
  el.addEventListener("submit", (e) => {
    e.preventDefault();
    submits++;
  });
  return { el, count: () => submits };
}

describe("sdk.js forms in a sandboxed frame", () => {
  it("fires submit once on the submit button's click, not on a plain button's", () => {
    const f = form();
    f.el.querySelector<HTMLButtonElement>("button")!.click();
    expect(f.count()).toBe(1);
    f.el.querySelector<HTMLButtonElement>("button[type=button]")!.click();
    expect(f.count()).toBe(1);
  });

  it("fires submit on Enter in a field, unless the submit button is disabled", () => {
    const f = form();
    f.el.querySelector("input")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    expect(f.count()).toBe(1);
    const off = form(true);
    off.el.querySelector("input")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    expect(off.count()).toBe(0);
  });
});
