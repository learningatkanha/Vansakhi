import { expect, type Page, test } from "@playwright/test";
import { RUN, addEntry, addSighting, signIn } from "./helpers";

/** Clicks a Delete button and says yes to its "are you sure?" question. */
async function deleteWith(page: Page, button: string) {
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: button, exact: true }).click();
}

/** After deleting, the old address shows "not found". */
async function expectGone(page: Page, url: string) {
  await page.goto(url);
  await expect(page.getByText(/could not be found/i)).toBeVisible();
}

test.describe("Editing and deleting your own work", () => {
  test("a sighting", async ({ page }, info) => {
    const name = `E2E sighting to edit ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    const url = await addSighting(page, name);

    await page.getByRole("link", { name: "Edit sighting" }).click();
    await page.getByLabel("Notes", { exact: true }).fill(`Seen near the waterhole ${RUN}`);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(new RegExp(`${url}$`));
    await expect(page.getByText(`Seen near the waterhole ${RUN}`)).toBeVisible();

    await deleteWith(page, "Delete sighting");
    await expect(page).not.toHaveURL(new RegExp(`${url}$`));
    await expectGone(page, url);
  });

  test("a journal entry", async ({ page }, info) => {
    const title = `E2E entry to edit ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    const url = await addEntry(page, title);

    await page.getByRole("link", { name: "Edit entry" }).click();
    await page.getByPlaceholder("Title").fill(`${title} (edited)`);
    await page.getByRole("button", { name: "Save entry" }).click();
    await expect(page).toHaveURL(new RegExp(`${url}$`));
    await expect(page.getByText(`${title} (edited)`).first()).toBeVisible();

    await deleteWith(page, "Delete entry");
    await expect(page).toHaveURL(/\/journal$/);
    await expectGone(page, url);
  });

  test("an Adda story", async ({ page }, info) => {
    const title = `E2E story to edit ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    await page.goto("/adda/new");
    await page.getByRole("button", { name: "Written story" }).click();
    await page.getByLabel("Title", { exact: true }).fill(title);
    await page.getByLabel("Your story").fill("The langurs called all evening.");
    await page.getByRole("button", { name: "Post to the Adda" }).click();
    await expect(page).toHaveURL(/\/adda\/[0-9a-f-]{36}/);
    const url = new URL(page.url()).pathname;

    await page.getByRole("link", { name: "Edit story" }).click();
    await page.getByLabel("Title", { exact: true }).fill(`${title} (edited)`);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(new RegExp(`${url}$`));
    await expect(page.getByRole("heading", { name: `${title} (edited)` })).toBeVisible();

    await deleteWith(page, "Delete story");
    await expect(page).toHaveURL(/\/adda$/);
    await expectGone(page, url);
  });

  test("a Curiosity question", async ({ page }, info) => {
    const question = `Where do the barasingha go in the monsoon? ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    await page.goto("/curiosity/new");
    await page.getByLabel("Your question").fill(question);
    await page.getByRole("button", { name: "Ask the team" }).first().click();
    await expect(page).toHaveURL(/\/curiosity\/[0-9a-f-]{36}/);
    const url = new URL(page.url()).pathname;

    await page.getByRole("link", { name: "Edit question" }).click();
    await page.getByLabel("Your question").fill(`${question} (edited)`);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(new RegExp(`${url}$`));
    await expect(page.getByText(`${question} (edited)`).first()).toBeVisible();

    await deleteWith(page, "Delete question");
    await expect(page).toHaveURL(/\/curiosity$/);
    await expectGone(page, url);
  });
});
