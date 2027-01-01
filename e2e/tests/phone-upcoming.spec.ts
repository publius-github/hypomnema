import { expect, test } from "./fixtures";

// Delete lives inside a row's editor: a stray tap on the closed list
// must not be able to remove anything.
test("phone upcoming: an event is deleted from its editor, not from the row", async ({ app, page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await app("mobile");
  await page.getByRole("navigation", { name: "Tabs" }).getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("button", { name: /^Upcoming/ }).first().click();
  // the one button width of the phone, not stretched over the row
  const add = await page.getByRole("button", { name: "+ Add" }).boundingBox();
  expect(Math.round(add!.width)).toBe(88);
  const del = page.getByRole("button", { name: "Delete", exact: true });
  for (const tab of ["Birthdays", "Recurring", "Scheduled"]) {
    await page.getByRole("tab", { name: tab }).click();
    const row = page.getByRole("listitem").getByRole("button", { expanded: false }).first();
    await expect(row).toBeVisible();
    await expect(del).toHaveCount(0);
    await row.click();
    await expect(del).toHaveCount(1);
    await page.screenshot({ path: test.info().outputPath(`${tab}.png`) });
  }
  await del.click();
  await expect(page.getByText("Nothing scheduled.")).toBeVisible();
  await expect(page.getByText('Deleted "Conference talk"')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("undo.png") });
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText('Deleted "Conference talk"')).toHaveCount(0);
  await expect(page.getByRole("listitem").getByText("Conference talk")).toBeVisible();

  // a rule takes its history with it, so it asks first instead
  await page.getByRole("tab", { name: "Recurring" }).click();
  await page.getByRole("listitem").getByRole("button", { expanded: false }).first().click();
  await del.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("History, streaks and completion rates start over");
  await page.screenshot({ path: test.info().outputPath("confirm.png") });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(del).toHaveCount(1);
});
