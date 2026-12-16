import { expect, test, type TestInfo } from "@playwright/test";
import { RUN, addEntry, addSighting, signIn, switchTo } from "./helpers";

/** A name unique to this test, screen size and attempt, so a retry doesn't meet the first try's leftovers. */
const uid = (info: TestInfo) => `${RUN} ${info.project.name}${info.retry ? ` retry${info.retry}` : ""}`;

test.describe("Journal links", () => {
  test("an entry written from a sighting is linked both ways", async ({ page }, info) => {
    const name = `E2E linked sighting ${uid(info)}`;
    const title = `E2E entry about it ${uid(info)}`;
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

    // Opened from the sighting, the entry shows the sighting between Previous and Next, and not again below.
    await page.getByRole("link", { name: new RegExp(title) }).click();
    const bar = page.getByRole("navigation", { name: "More entries" }).first();
    await expect(bar.getByRole("link", { name: new RegExp(name) })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sightings linked to this entry" })).toHaveCount(0);
    await bar.getByRole("link", { name: new RegExp(name) }).click();
    await expect(page).toHaveURL(new RegExp(`${sighting}$`));
  });

  test("an entry links a teammate's sighting found by search, and the link can be undone from the sighting", async ({ page }, info) => {
    // A new entry links your own sightings from its day by itself, so searching is for teammates' sightings.
    const name = `E2E teammate's sighting ${uid(info)}`;
    const title = `E2E search-linked entry ${uid(info)}`;
    await signIn(page, "helper");
    const sighting = await addSighting(page, name);

    await switchTo(page, "observer");
    await page.goto("/journal/new");
    await page.getByPlaceholder("Title").fill(title);
    await page.getByLabel("Link another sighting").fill(name);
    // Wait until the list shows just the search result (it first shows the day's sightings), then pick it.
    const results = page.locator("li button").filter({ hasText: /Link$/ });
    await expect(results).toHaveCount(1, { timeout: 15_000 });
    await expect(results).toContainText(name);
    await results.click();
    await expect(page.getByRole("button", { name: `Unlink ${name}` })).toBeVisible();
    await page.getByRole("button", { name: "Save entry" }).click();
    await expect(page).toHaveURL(/\/journal\/[0-9a-f-]{36}/);

    await page.goto(sighting);
    await expect(page.getByRole("link", { name: new RegExp(title) })).toBeVisible();
    await page.getByRole("button", { name: `Unlink ${title}` }).click();
    await expect(page.getByRole("link", { name: new RegExp(title) })).toHaveCount(0);
  });

  test("an existing entry can be added from the sighting's page", async ({ page }, info) => {
    const name = `E2E sighting to add to ${uid(info)}`;
    const title = `E2E earlier entry ${uid(info)}`;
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
