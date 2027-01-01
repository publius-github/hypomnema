import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// The on-screen keyboard over an edge-to-edge window (src/mobile/keyboard.ts):
// the page keeps its height, only the visual viewport shrinks, and the
// WebView slides it down the page to the focused field. Chromium on a
// desktop has no such keyboard, so the visual viewport is a stand-in.

const PHONE = { width: 412, height: 915 };
const KEYBOARD = 340;
const VISIBLE = PHONE.height - KEYBOARD;

async function openPhone(page: Page, app: (query?: string) => Promise<Page>) {
  await page.setViewportSize(PHONE);
  await page.addInitScript(() => {
    const vv = Object.assign(new EventTarget(), { height: window.innerHeight, offsetTop: 0, scale: 1 });
    Object.defineProperty(window, "visualViewport", { value: vv });
  });
  await app("mobile");
}

/** The keyboard `height` tall, the page slid up by `slid` under the status bar. */
async function keyboard(page: Page, height: number, slid: number) {
  await page.evaluate(
    ([h, top]) => {
      const vv = window.visualViewport as unknown as EventTarget & { height: number; offsetTop: number };
      vv.height = window.innerHeight - h;
      vv.offsetTop = top;
      vv.dispatchEvent(new Event("resize"));
    },
    [height, slid],
  );
}

function tab(page: Page, label: string) {
  return page.getByRole("navigation", { name: "Tabs" }).getByRole("button", { name: label, exact: true });
}

for (const slid of [0, 300, KEYBOARD]) {
  test(`phone: a list keeps its header and add field in sight over the keyboard (page slid ${slid}px)`, async ({ app, page }) => {
    await openPhone(page, app);
    await tab(page, "Lists").click();
    await page.getByRole("main").getByRole("button", { name: /^Home 2/ }).click();
    await page.getByRole("button", { name: "+ Task", exact: true }).click();
    const add = page.getByPlaceholder(/^New task in/);
    const settings = page.getByRole("button", { name: "List settings" });
    const before = (await settings.boundingBox())!;
    await add.click();
    await keyboard(page, KEYBOARD, slid);

    // as seen on the screen: page coordinates less the slide
    const header = (await settings.boundingBox())!;
    expect(header.y - slid).toBeCloseTo(before.y, 0);
    const field = (await add.boundingBox())!;
    expect(field.y - slid).toBeGreaterThan(header.y - slid + header.height);
    expect(field.y - slid + field.height).toBeLessThanOrEqual(VISIBLE);

    await keyboard(page, 0, 0);
    expect((await settings.boundingBox())!.y).toBeCloseTo(before.y, 0);
  });
}

test("phone: the journal's caret line stays over the keyboard", async ({ app, page }) => {
  await openPhone(page, app);
  await tab(page, "Journal").click();
  const entry = page.getByPlaceholder("Write about today...");
  await entry.fill(Array.from({ length: 60 }, (_, i) => `Line ${i + 1}`).join("\n"));
  // the caret on a line in the lower half of the screen, the text at its top
  await entry.evaluate((el: HTMLTextAreaElement) => {
    const at = el.value.indexOf("Line 25") + 7;
    el.setSelectionRange(at, at);
    el.scrollTop = 0;
  });
  await keyboard(page, KEYBOARD, 0);
  const { line, top, height } = await entry.evaluate((el: HTMLTextAreaElement) => ({
    line: parseFloat(getComputedStyle(el).lineHeight),
    top: el.scrollTop,
    height: el.clientHeight,
  }));
  const caretBottom = 12 + 25 * line;
  expect(caretBottom).toBeGreaterThan(height);
  expect(caretBottom - top).toBeLessThanOrEqual(height);
  expect(caretBottom - line - top).toBeGreaterThanOrEqual(0);
});
