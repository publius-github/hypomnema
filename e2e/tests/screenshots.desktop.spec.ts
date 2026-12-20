import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { rail, test } from "./fixtures";

// The README's desktop screenshots: `npm run screenshots:desktop`. The
// desktop interface over the fake core's demo vault (`?demo`, the example
// vault's kind of week), at the fixed e2e clock, so a rerun after a UI
// change redraws the same scenes. The app is drawn at the window's inner
// size (1280x798) and then framed as the Windows window it is - a black
// title bar with the icon, the name and the three buttons, a 1px edge -
// centred on a plain grey plate with 24px all round: 1330x880, the size
// the committed shots have always had. SHOTS_DIR writes the files
// elsewhere for a look before they replace the committed ones.

const DIR = process.env.SHOTS_DIR ?? "docs/screenshots";

const ICON = readFileSync("src-tauri/icons/32x32.png").toString("base64");

/** The window's inner size: 1330x880 less the 24px margins, the edge and the title bar. */
const INNER = { width: 1280, height: 798 };

test.use({ viewport: INNER, deviceScaleFactor: 1 });

/** Fonts in, transitions done, focus and pointer off what they may light up. */
async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.mouse.move(0, INNER.height - 1);
  await page.waitForTimeout(400);
}

/** The app's picture inside a drawn window, on the plate. */
async function shoot(page: Page, name: string) {
  await settle(page);
  const shot = (await page.screenshot({ animations: "disabled", caret: "hide" })).toString("base64");
  const frame = await page.context().newPage();
  await frame.setViewportSize({ width: 1330, height: 880 });
  const glyph = (d: string) =>
    `<svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="#fff" stroke-width="1">${d}</svg>`;
  await frame.setContent(`
    <style>
      html, body { margin: 0; background: #d9d9d9; }
      .win { position: absolute; left: 24px; top: 24px; width: ${INNER.width}px;
        border: 1px solid #5c5c5c; background: #000; }
      .bar { height: 31px; display: flex; align-items: center; color: #fff;
        font: 12px "Segoe UI", system-ui, sans-serif; }
      .bar img { width: 16px; height: 16px; margin: 0 7px 0 9px; }
      .bar .name { flex: 1; }
      .bar .btn { width: 46px; height: 31px; display: flex; align-items: center; justify-content: center; }
      .app { display: block; width: ${INNER.width}px; height: ${INNER.height}px; }
    </style>
    <div class="win">
      <div class="bar">
        <img src="data:image/png;base64,${ICON}" alt="">
        <span class="name">Hypomnema</span>
        <span class="btn">${glyph('<path d="M0 5.5h10"/>')}</span>
        <span class="btn">${glyph('<rect x=".5" y=".5" width="9" height="9"/>')}</span>
        <span class="btn">${glyph('<path d="M0 0l10 10M10 0 0 10"/>')}</span>
      </div>
      <img class="app" src="data:image/png;base64,${shot}" alt="">
    </div>`);
  await frame.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  await frame.screenshot({ path: `${DIR}/${name}.png` });
  await frame.close();
}

async function open(app: (q?: string) => Promise<Page>, theme: "dark" | "light") {
  return app(`demo&theme=${theme}`);
}

test("dashboard", async ({ app }) => {
  const page = await open(app, "dark");
  await shoot(page, "dashboard");
});

test("dashboard, light", async ({ app }) => {
  const page = await open(app, "light");
  await shoot(page, "dashboard-light");
});

for (const [section, name] of [
  ["Days", "days"],
  ["Lists", "lists"],
  ["Journal", "journal"],
  ["Reminders", "reminders"],
] as const) {
  test(section, async ({ app }) => {
    const page = await open(app, "dark");
    await rail(page, section).click();
    await shoot(page, name);
  });
}

test("notes", async ({ app }) => {
  const page = await open(app, "dark");
  await rail(page, "Notes").click();
  // a note others point at, its backlinks open: the README promises them
  await page.getByText("Ideas.md").first().click();
  await page.getByText(/backlinks \(1\)/i).click();
  await shoot(page, "notes");
});

test("recurring", async ({ app }) => {
  const page = await open(app, "dark");
  await rail(page, "Upcoming").click();
  await page.getByRole("button", { name: "recurring", exact: true }).click();
  await shoot(page, "recurring");
});
