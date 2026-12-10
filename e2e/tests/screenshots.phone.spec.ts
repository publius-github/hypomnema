import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { Page } from "@playwright/test";
import { test } from "./fixtures";

// The README's phone screenshots: `npm run screenshots:phone`. The phone
// interface over the fake core's fuller demo vault (`?demo`), on a
// Pixel-sized screen (412x915 at 2.625, 1082x2402 pixels, as the phone's
// own capture), at the fixed e2e clock, so a rerun after a UI change
// redraws the same scenes. Two things make it read as the phone rather
// than a browser: Roboto, Android's own face, in place of the desktop's
// system font, and Android's status and navigation bars drawn over the
// safe-area room the demo config leaves for them. SHOTS_DIR writes the
// files elsewhere for a look before they replace the committed ones.
// Home-screen widgets live outside the app and stay a capture from a
// real phone.

const DIR = process.env.SHOTS_DIR ?? "docs/screenshots/android";

const roboto = readFileSync(
  createRequire(import.meta.url).resolve("@fontsource-variable/roboto/files/roboto-latin-wght-normal.woff2"),
).toString("base64");

test.use({
  viewport: { width: 412, height: 915 },
  deviceScaleFactor: 2.625,
  isMobile: true,
  hasTouch: true,
});

const ICON = 'fill="currentColor" xmlns="http://www.w3.org/2000/svg"';
const STATUS_ICONS = [
  // signal
  `<svg ${ICON} width="16" height="16" viewBox="0 0 16 16"><rect x="1" y="11" width="2.6" height="4" rx=".6"/><rect x="5" y="8" width="2.6" height="7" rx=".6"/><rect x="9" y="5" width="2.6" height="10" rx=".6"/><rect x="13" y="2" width="2.6" height="13" rx=".6" opacity=".35"/></svg>`,
  // wifi
  `<svg ${ICON} width="17" height="16" viewBox="0 0 24 24"><path d="M12 20.5 1.2 8.9a15.5 15.5 0 0 1 21.6 0z"/></svg>`,
  // battery
  `<svg ${ICON} width="22" height="16" viewBox="0 0 22 12"><rect x=".75" y=".75" width="18" height="10.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="2.6" y="2.6" width="12.8" height="6.8" rx="1.2"/><rect x="19.8" y="3.8" width="1.6" height="4.4" rx=".6"/></svg>`,
].join("");
const NAV_ICONS = [
  `<svg ${ICON} width="18" height="18" viewBox="0 0 18 18"><rect x="2" y="2" width="14" height="14" rx="2.5"/></svg>`,
  `<svg width="22" height="22" viewBox="0 0 22 22" xmlns="http://www.w3.org/2000/svg"><circle cx="11" cy="11" r="8.5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>`,
  `<svg ${ICON} width="18" height="18" viewBox="0 0 18 18"><path d="M14.5 2.2v13.6a.8.8 0 0 1-1.2.7L2.6 9.7a.8.8 0 0 1 0-1.4l10.7-6.8a.8.8 0 0 1 1.2.7z"/></svg>`,
].join("");

/** Roboto over the app's font, and Android's bars in the safe-area room. */
async function dressAsPhone(page: Page) {
  await page.addStyleTag({
    content: `
      @font-face { font-family: "Roboto"; font-weight: 100 900; src: url(data:font/woff2;base64,${roboto}) format("woff2"); }
      body, button, input, textarea, select { font-family: "Roboto", sans-serif !important; }
      .shot-bar { position: fixed; left: 0; right: 0; z-index: 2147483647; display: flex; align-items: center;
        color: var(--shot-ink); pointer-events: none; font: 500 14px "Roboto", sans-serif; }
      .shot-status { top: 0; height: 36px; padding: 0 20px 0 24px; justify-content: space-between; }
      .shot-status .icons { display: flex; gap: 6px; align-items: center; }
      .shot-nav { bottom: 0; height: 48px; justify-content: space-around; padding: 0 56px; }
    `,
  });
  await page.evaluate(
    ({ status, nav }) => {
      const ink = getComputedStyle(document.body).color;
      const bg = getComputedStyle(document.body).backgroundColor;
      document.documentElement.style.setProperty("--shot-ink", ink);
      const bar = (cls: string, html: string) => {
        const el = document.createElement("div");
        el.className = `shot-bar ${cls}`;
        el.style.background = bg;
        el.innerHTML = html;
        document.body.append(el);
      };
      bar("shot-status", `<span>9:30</span><span class="icons">${status}</span>`);
      bar("shot-nav", nav);
    },
    { status: STATUS_ICONS, nav: NAV_ICONS },
  );
}

async function open(app: (q?: string) => Promise<Page>, theme: string) {
  const page = await app(`mobile&demo&theme=${theme}`);
  await dressAsPhone(page);
  return page;
}

function tab(page: Page, label: string) {
  return page.getByRole("navigation", { name: "Tabs" }).getByRole("button", { name: label, exact: true });
}

/** Fonts in, transitions done, focus off the field it may have landed in. */
async function shoot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${DIR}/${name}.png`, animations: "disabled", caret: "hide" });
}

// one theme, the dark one: the README is a tour of what the app does,
// not of its colours
const THEME = "dark";

test("day", async ({ app }) => {
  const page = await open(app, THEME);
  await shoot(page, "android-day-tab");
});

test("lists and an open list", async ({ app }) => {
  const page = await open(app, THEME);
  await tab(page, "Lists").click();
  await shoot(page, "android-lists-tab");
  await page.getByRole("button", { name: /^(★ )?Home \d/ }).click();
  await shoot(page, "android-list-opened");
});

test("notes and an open note", async ({ app }) => {
  const page = await open(app, THEME);
  await tab(page, "Notes").click();
  await shoot(page, "android-notes-tab");
  await page.getByRole("button", { name: /Welcome\.md/ }).click();
  await shoot(page, "android-note-opened");
});

test("journal", async ({ app }) => {
  const page = await open(app, THEME);
  await tab(page, "Journal").click();
  await shoot(page, "android-journal-tab");
});

// the More pages that show what the app does, not how it is set up
for (const section of ["Upcoming", "Tracker"]) {
  test(section, async ({ app }) => {
    const page = await open(app, THEME);
    await tab(page, "More").click();
    await page.getByText(section, { exact: true }).first().click();
    await shoot(page, `android-${section.toLowerCase()}`);
  });
}
