import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// The phone's notes browser and reading view: the root groups fold, and
// the read-only CodeMirror follows a [[wiki link]] on a plain tap.

const PHONE = { width: 412, height: 915 };

async function openNotes(page: Page) {
  await page.getByRole("navigation", { name: "Tabs" }).getByRole("button", { name: "Notes", exact: true }).click();
}

test("phone notes: the vault group is open and the config group folded", async ({ app, page }) => {
  await page.setViewportSize(PHONE);
  await app("mobile");
  await openNotes(page);
  await expect(page.getByRole("button", { name: /Welcome\.md/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "recurring.yml" })).toHaveCount(0);

  await page.getByRole("button", { name: /^Config/ }).click();
  await expect(page.getByRole("button", { name: "recurring.yml" })).toBeVisible();
  await page.getByRole("button", { name: /^Vault notes/ }).click();
  await expect(page.getByRole("button", { name: /Welcome\.md/ })).toHaveCount(0);
});

test("phone notes: a tap on a wiki link in the reading view opens that note", async ({ app, page }) => {
  await page.setViewportSize(PHONE);
  await app("mobile");
  await openNotes(page);
  await page.getByRole("button", { name: /Welcome\.md/ }).click();
  const reader = page.getByRole("textbox", { name: "Welcome.md" });
  await expect(reader).toHaveAttribute("contenteditable", "false");
  await reader.getByText("Ideas").click();
  await expect(page.getByRole("textbox", { name: "Ideas.md" })).toBeVisible();
});

test("phone notes: leaving the tab and coming back keeps the open note", async ({ app, page }) => {
  await page.setViewportSize(PHONE);
  await app("mobile");
  const tabs = page.getByRole("navigation", { name: "Tabs" });
  await openNotes(page);
  await page.getByRole("button", { name: /Welcome\.md/ }).click();
  await expect(page.getByRole("textbox", { name: "Welcome.md" })).toBeVisible();

  await tabs.getByRole("button", { name: "Journal", exact: true }).click();
  await openNotes(page);
  await expect(page.getByRole("textbox", { name: "Welcome.md" })).toBeVisible();
});

test("phone notes: a new note's name field shows the .md it gets", async ({ app, page }) => {
  await page.setViewportSize(PHONE);
  await app("mobile");
  await openNotes(page);
  const button = page.getByRole("button", { name: "+ Note", exact: true });
  await button.click();
  const field = page.getByPlaceholder("New note");
  // the field is ready to type in, and left empty it folds back
  await expect(field).toBeFocused();
  await field.blur();
  await expect(field).toHaveCount(0);
  await button.click();
  await field.fill("Packing");
  await expect(page.getByText(".md", { exact: true })).toBeVisible();
  // typed by hand, the extension is not shown twice
  await field.fill("Packing.md");
  await expect(page.getByText(".md", { exact: true })).toHaveCount(0);
  await field.fill("Packing");
  await page.screenshot({ path: test.info().outputPath("phone-new-note.png") });
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Packing.md" })).toBeVisible();
});

test("phone: the buttons at the foot of Lists and Notes are one width", async ({ app, page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await app("mobile");
  const size = async (name: string) => {
    const box = await page.getByRole("button", { name, exact: true }).last().boundingBox();
    return [Math.round(box!.width), Math.round(box!.height)];
  };
  await openNotes(page);
  for (const name of ["+ Note", "+ Folder"]) expect(await size(name), name).toEqual([88, 34]);
  await page.screenshot({ path: test.info().outputPath("notes-foot.png") });
  await page.getByRole("navigation", { name: "Tabs" }).getByRole("button", { name: "Lists", exact: true }).click();
  for (const name of ["+ List", "+ Group", "Go to…"]) expect(await size(name), name).toEqual([88, 34]);
  await page.screenshot({ path: test.info().outputPath("lists-foot.png") });
  await page.getByRole("tab", { name: "Checklists" }).click();
  for (const name of ["+ Group", "Go to…"]) expect(await size(name), name).toEqual([88, 34]);
});
