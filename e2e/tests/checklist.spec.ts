import type { Page } from "@playwright/test";
import { expect, rail, test } from "./fixtures";

/** The list column whose header names the list. */
function column(page: Page, name: string) {
  return page
    .locator("div.rounded-lg.border", { has: page.getByRole("heading", { name }) })
    .last();
}

test("a checklist is ticked off, reset for the next round, and the reset undone", async ({
  app,
}, testInfo) => {
  const page = await app();
  // checklists have a page of their own, and its New makes a checklist
  await rail(page, "Checklists").click();
  await page.getByRole("button", { name: "+ New checklist" }).click();
  await page.getByPlaceholder("Checklist name").fill("Trip");
  await page.keyboard.press("Enter");
  const trip = column(page, "Trip");
  // the header says what kind of list it is
  await expect(trip.getByText("Checklist", { exact: true })).toBeVisible();

  // the add field stays open after Enter, for the next item
  await trip.getByRole("button", { name: "+ Add task" }).click();
  for (const item of ["Passport", "Charger", "Toothbrush"]) {
    await page.getByPlaceholder("Task title, or {Category} title").fill(item);
    await page.keyboard.press("Enter");
    await expect(trip.getByText(item, { exact: true })).toBeVisible();
  }
  await expect(trip.getByText("0/3")).toBeVisible();

  for (const item of ["Passport", "Charger"]) {
    await trip
      .locator(".group", { has: page.getByText(item, { exact: true }) })
      .last()
      .getByTitle(/^Status: To Do/)
      .click();
  }
  await expect(trip.getByText("2/3")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("checklist-desktop.png") });

  // what is left to pack
  await trip.getByRole("button", { name: "Hide checked items" }).click();
  await expect(trip.getByText("Passport", { exact: true })).toHaveCount(0);
  await expect(trip.getByText("Toothbrush", { exact: true })).toBeVisible();
  await trip.getByRole("button", { name: "Show checked items" }).click();

  await trip.getByRole("button", { name: "Uncheck all" }).click();
  await expect(trip.getByText("0/3")).toBeVisible();
  await expect(page.getByText('Unchecked 2 items in "Trip"')).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(trip.getByText("2/3")).toBeVisible();
});

test("a list switched to a checklist leaves Lists and the dashboard for Checklists", async ({ app }) => {
  const page = await app();
  await rail(page, "Lists").click();
  // a new list is a todo list; the type is switched in its settings
  await page.getByRole("button", { name: "+ New list" }).click();
  await page.getByPlaceholder("List name").fill("Errands");
  await page.keyboard.press("Enter");
  const errands = column(page, "Errands");
  await expect(errands.getByText("Checklist", { exact: true })).toHaveCount(0);
  await errands.getByRole("button", { name: /^List settings/ }).click();
  await page.locator("select", { has: page.locator("option", { hasText: "Checklist" }) }).selectOption("checklist");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Errands" })).toHaveCount(0);

  await rail(page, "Dashboard").click();
  await expect(page.getByRole("heading", { name: "Work" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Errands" })).toHaveCount(0);

  await rail(page, "Checklists").click();
  await expect(column(page, "Errands").getByText("Checklist", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Work" })).toHaveCount(0);
});

test.describe("phone", () => {
  test.use({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });

  test("a ~ group sits under every list on the phone", async ({ app }) => {
    const page = await app("mobile");
    await page.getByRole("button", { name: "Lists", exact: true }).last().click();
    await page.getByRole("button", { name: "+ Group", exact: true }).click();
    await page.getByPlaceholder("New group").fill("~checklists");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    // the last group header on the cards is the ~ one
    await expect(page.getByRole("button", { name: /^Open group / }).last()).toHaveAccessibleName(
      "Open group ~checklists",
    );
  });

  test("one task's subtasks start over from its open subtask list", async ({ app }) => {
    const page = await app("mobile");
    await page.getByRole("button", { name: /Subtasks/ }).first().click();
    await page.getByRole("button", { name: /Draft the agenda/ }).first().click();
    await expect(page.getByRole("button", { name: "Delete checked" })).toBeVisible();
    await page.getByRole("button", { name: "Uncheck all" }).click();
    await expect(page.getByText('Unchecked 1 subtask of "Plan the week"')).toBeVisible();
    // the reset stays (one layout for every row with subtasks); nothing is checked any more
    await expect(page.getByRole("button", { name: "Delete checked" })).toHaveCount(0);
  });

  test("an empty group is deleted from its own screen", async ({ app }) => {
    const page = await app("mobile");
    await page.getByRole("button", { name: "Lists", exact: true }).last().click();
    await page.getByRole("button", { name: "+ Group", exact: true }).click();
    await page.getByPlaceholder("New group").fill("_checklists");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.getByRole("button", { name: "Open group _checklists" }).click();
    await page.getByRole("button", { name: "Delete this group" }).click();
    await expect(page.getByText("_checklists")).toHaveCount(0);
  });

  test("back from a group reached through Go to leaves nothing of it over the index", async ({ app }, testInfo) => {
    const page = await app("mobile");
    await page.getByRole("button", { name: "Lists", exact: true }).last().click();
    await page.getByRole("button", { name: "+ Group", exact: true }).click();
    await page.getByPlaceholder("New group").fill("Trips");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    const tabs = page.getByRole("tablist", { name: "Kind of list" });
    const foot = page.getByRole("button", { name: "Go to…", exact: true });
    // the cards fill all there is between the tabs and the foot
    const cards = page.locator("main .overflow-auto");
    const before = (await cards.boundingBox())!;
    await foot.click();
    await page.getByRole("button", { name: "Trips", exact: true }).click();
    await expect(page.getByText(/No lists in this group yet/)).toBeVisible();
    await page.getByRole("button", { name: "Back to Lists" }).click();
    await expect(tabs).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("back-from-group.png") });
    await expect(page.getByText(/No lists in this group yet/)).toHaveCount(0);
    await expect(cards).toHaveCount(1);
    expect(await cards.boundingBox()).toEqual(before);
  });

  test("a list switched to a checklist on the phone says so and shows its progress", async ({ app }, testInfo) => {
    const page = await app("mobile");
    await page.getByRole("button", { name: "Lists", exact: true }).last().click();
    await page.getByRole("button", { name: "+ List", exact: true }).click();
    await page.getByPlaceholder("New list").fill("Trip");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.getByText("Trip", { exact: true }).click();
    await page.getByRole("button", { name: "List settings" }).click();
    // the type is picked in a sheet (SelectField), not a native select
    await page.getByRole("button", { name: "Type", exact: true }).click();
    await page.getByRole("radio", { name: /^Checklist/ }).click();
    await page.getByRole("button", { name: "List settings" }).click();
    await expect(page.getByText("Checklist", { exact: true })).toBeVisible();
    // one tap opens the field, and it stays for the next task
    await page.getByRole("button", { name: "+ Task", exact: true }).click();
    for (const item of ["Passport", "Charger"]) {
      await page.getByPlaceholder("New task in Trip").fill(item);
      await page.getByRole("button", { name: "Add", exact: true }).click();
    }
    await expect(page.getByText("0/2")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("checklist-phone.png") });
    // it moved to the Checklists side of the screen
    await page.getByRole("button", { name: "Back to Lists" }).click();
    await expect(page.getByText("Trip", { exact: true })).toHaveCount(0);
    await page.getByRole("tab", { name: "Checklists" }).click();
    await expect(page.getByRole("img", { name: "Checklist" })).toBeVisible();
    await expect(page.getByText("Trip", { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("checklist-phone-index.png") });
  });

  test("the Checklists side of the phone's list screen makes checklists", async ({ app }) => {
    const page = await app("mobile");
    await page.getByRole("button", { name: "Lists", exact: true }).last().click();
    await page.getByRole("tab", { name: "Checklists" }).click();
    await page.getByRole("button", { name: "+ Checklist", exact: true }).click();
    await page.getByPlaceholder("New checklist").fill("Gym bag");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByRole("img", { name: "Checklist" })).toBeVisible();
    await page.getByRole("tab", { name: "Lists", exact: true }).click();
    await expect(page.getByText("Gym bag", { exact: true })).toHaveCount(0);
  });
});

test("an empty group on a flat panel is reached from the index and deleted", async ({ app }) => {
  const page = await app();
  await rail(page, "Lists").click();
  // a narrow panel, so the All lists index shows
  await page.getByRole("combobox", { name: "Lists" }).selectOption("2");
  await page.getByRole("button", { name: "+ New group" }).click();
  await page.getByPlaceholder("Group name").fill("_checklists");
  await page.keyboard.press("Enter");

  const row = page.getByRole("button", { name: "_checklists" });
  await expect(row).toBeVisible();
  await row.click({ button: "right" });
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Delete group" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(row).toHaveCount(0);
});

test("a group's dialog offers only its page's kind of list", async ({ app }) => {
  const page = await app();
  await rail(page, "Lists").click();
  // a narrow panel, so the All lists index shows
  await page.getByRole("combobox", { name: "Lists" }).selectOption("2");
  await page.getByRole("button", { name: "+ New group" }).click();
  await page.getByPlaceholder("Group name").fill("_mixed");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "_mixed" }).click({ button: "right" });
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Lists in this group")).toBeVisible();
  await expect(dialog.getByText("Work", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();

  // the empty group shows on Checklists too, where no todo list is offered
  await rail(page, "Checklists").click();
  await page.getByRole("button", { name: "+ New checklist" }).click();
  await page.getByPlaceholder("Checklist name").fill("Packing");
  await page.keyboard.press("Enter");
  await page.getByRole("combobox", { name: "Checklists" }).selectOption("1");
  await page.getByRole("button", { name: "_mixed" }).click({ button: "right" });
  await expect(dialog.getByText("Checklists in this group")).toBeVisible();
  await expect(dialog.getByText("Packing", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Work", { exact: true })).toHaveCount(0);
});

test("one task's subtasks start over on their own, with Undo", async ({ app }) => {
  const page = await app();
  const plan = page.locator(".group", { has: page.getByText("Plan the week", { exact: true }) }).first();
  // the reset is always there with subtasks, so rows keep one layout
  const reset = plan.getByRole("button", { name: "Uncheck the subtasks of Plan the week" });
  await expect(reset).toBeVisible();
  const toggle = plan.getByRole("button", { name: /^▸/ });
  await expect(toggle).toContainText("0/1");
  await toggle.click();
  const counter = plan.getByRole("button", { name: /^▾/ });
  await plan.getByText("Draft the agenda", { exact: true }).locator("xpath=..").getByRole("checkbox").click();
  await expect(counter).toContainText("1/1");
  await reset.click();
  await expect(page.getByText('Unchecked 1 subtask of "Plan the week"')).toBeVisible();
  await expect(counter).toContainText("0/1");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(counter).toContainText("1/1");
});

test("a task's checked subtasks are deleted from its dialog, with Undo", async ({ app }) => {
  const page = await app();
  const plan = page.locator(".group", { has: page.getByText("Plan the week", { exact: true }) }).first();
  await plan.getByText("Plan the week", { exact: true }).click();
  const dialog = page.getByRole("dialog");
  const clear = dialog.getByRole("button", { name: "Delete checked" });
  // nothing checked yet: nothing to clear
  await expect(clear).toHaveCount(0);
  const agenda = dialog.getByRole("checkbox", { name: "Done: Draft the agenda" });
  await agenda.click();
  await clear.click();
  await expect(page.getByText('Deleted 1 checked subtask of "Plan the week"')).toBeVisible();
  await expect(agenda).toHaveCount(0);
  await expect(clear).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(agenda).toBeChecked();
});
