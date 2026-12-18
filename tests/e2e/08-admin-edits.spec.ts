import { expect, test } from "@playwright/test";
import { RUN, addEntry, signIn, switchTo } from "./helpers";

test.describe("Admin edits", () => {
  test("the admin fixes a teammate's entry, which stays theirs and shows a note", async ({ page }, info) => {
    const title = `E2E to fix ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    const url = await addEntry(page, title);

    // Other members can't edit it.
    await switchTo(page, "researcher");
    await page.goto(url);
    await expect(page.getByRole("link", { name: "Edit entry" })).toHaveCount(0);

    await switchTo(page, "admin");
    await page.goto(url);
    await page.getByRole("link", { name: "Edit entry" }).click();
    await expect(page.getByText(/You.re editing Test Observer.s work as the admin/)).toBeVisible();
    await page.getByPlaceholder("Title").fill(`${title} (fixed)`);
    await page.getByRole("button", { name: "Save entry" }).click();
    await expect(page).toHaveURL(/\/journal\/[0-9a-f-]{36}/);
    await expect(page.getByText(`${title} (fixed)`).first()).toBeVisible();
    await expect(page.getByText(/Edited by the admin/)).toBeVisible();
    await expect(page.getByText(/Written by Test Observer/)).toBeVisible();
  });
});
