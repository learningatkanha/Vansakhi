import { expect, test, type Page } from "@playwright/test";
import { RUN, addSighting, signIn, switchTo, type Role } from "./helpers";

async function report(page: Page, role: Role, url: string) {
  await switchTo(page, role);
  await page.goto(url);
  await page.getByRole("button", { name: "Report", exact: true }).click();
  await page.getByLabel("Spam or junk").check();
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Thanks. The admin will take a look.")).toBeVisible();
}

test.describe("Reports", () => {
  test("three reports hide a sighting until the admin says it's fine", async ({ page }, info) => {
    const name = `E2E reported ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    const url = await addSighting(page, name);

    // People can't report their own posts.
    await expect(page.getByRole("button", { name: "Report", exact: true })).toHaveCount(0);

    await report(page, "helper", url);
    await report(page, "researcher", url);
    // Two reports: still visible to everyone.
    await switchTo(page, "helper");
    await page.goto(url);
    await expect(page.getByRole("heading", { name })).toBeVisible();

    await report(page, "admin", url);
    // Three reports: hidden from others, still visible to its author with a note.
    await switchTo(page, "helper");
    await page.goto(url);
    await expect(page.getByRole("heading", { name })).toHaveCount(0);
    await switchTo(page, "observer");
    await page.goto(url);
    await expect(page.getByText("Hidden after several reports")).toBeVisible();

    // The admin sees it on Reports and lets it back.
    await switchTo(page, "admin");
    await page.goto("/admin/reports");
    const item = page.locator("li", { hasText: name }).first();
    await expect(item).toBeVisible();
    await item.getByRole("button", { name: "It's fine: show it again" }).click();
    await switchTo(page, "helper");
    await page.goto(url);
    await expect(page.getByRole("heading", { name })).toBeVisible();
  });
});
