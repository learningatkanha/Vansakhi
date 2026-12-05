import { expect, test } from "@playwright/test";
import { RUN, addEntry, addSighting, signIn } from "./helpers";

test.describe("Journal links", () => {
  test("an entry written from a sighting is linked both ways", async ({ page }, info) => {
    const name = `E2E linked sighting ${RUN} ${info.project.name}`;
    const title = `E2E entry about it ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    const sighting = await addSighting(page, name);

    // "+ Write a journal entry" on the sighting starts an entry already linked to it.
    await page.getByRole("link", { name: "+ Write a journal entry" }).click();
    await expect(page).toHaveURL(/\/journal\/new\?obs=/);
    await expect(page.getByText(name).first()).toBeVisible();
    await page.getByPlaceholder("Title").fill(title);
    await page.getByRole("button", { name: "Save entry" }).click();
    await expect(page).toHaveURL(/\/journal\/[0-9a-f-]{36}/);
    await expect(page.getByRole("heading", { name: "Sightings linked to this entry" })).toBeVisible();
    await expect(page.getByText(name).first()).toBeVisible();

    // And the sighting lists the entry.
    await page.goto(sighting);
    await expect(page.getByRole("link", { name: new RegExp(title) })).toBeVisible();
  });

  test("an entry links a sighting found by search, and the link can be undone from the sighting", async ({ page }, info) => {
    const name = `E2E searched sighting ${RUN} ${info.project.name}`;
    const title = `E2E search-linked entry ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    const sighting = await addSighting(page, name);

    await page.goto("/journal/new");
    await page.getByPlaceholder("Title").fill(title);
    await page.getByLabel("Link another sighting").fill(name);
    await page.getByRole("button", { name: new RegExp(name) }).click();
    await expect(page.getByRole("button", { name: `Unlink ${name}` })).toBeVisible();
    await page.getByRole("button", { name: "Save entry" }).click();
    await expect(page).toHaveURL(/\/journal\/[0-9a-f-]{36}/);

    await page.goto(sighting);
    await expect(page.getByRole("link", { name: new RegExp(title) })).toBeVisible();
    await page.getByRole("button", { name: `Unlink ${title}` }).click();
    await expect(page.getByRole("link", { name: new RegExp(title) })).toHaveCount(0);
  });

  test("an existing entry can be added from the sighting's page", async ({ page }, info) => {
    const name = `E2E sighting to add to ${RUN} ${info.project.name}`;
    const title = `E2E earlier entry ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    await addEntry(page, title);
    const sighting = await addSighting(page, name);

    await page.goto(sighting);
    const choose = page.getByLabel("Choose one of your journal entries");
    const value = await choose.locator("option", { hasText: title }).getAttribute("value");
    await choose.selectOption(value!);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByRole("link", { name: new RegExp(title) })).toBeVisible();
  });
});
