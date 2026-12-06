import { expect, test } from "@playwright/test";
import { RUN, signIn } from "./helpers";

test.describe("Sightings", () => {
  test("a name typed but not picked from the list is kept as the name, with no species attached", async ({ page }, info) => {
    const name = `E2E babbler ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    await page.goto("/add");
    await page.getByLabel("Species").fill(name);
    // "Name to show" is always there, and takes the typed words; the app may suggest a species but never adds one.
    await expect(page.getByLabel("Name to show")).toHaveValue(name);
    await page.getByLabel("What is it?").selectOption("birds");
    await page.getByRole("button", { name: /Not sure/ }).click();
    await page.getByRole("button", { name: "Save observation" }).click();
    await expect(page).toHaveURL(/\/observations\/[0-9a-f-]{36}/);
    await expect(page.getByRole("heading", { name })).toBeVisible();
    await expect(page.getByText("(family tree)")).toHaveCount(0); // no species, so no tree

    await page.goto("/");
    await expect(page.getByText(name).first()).toBeVisible();
  });

  test("'Name to show' can be filled in directly, and kept alongside a species picked from the list", async ({ page }, info) => {
    const own = `E2E local name ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    await page.goto("/add");
    await expect(page.getByLabel("Name to show")).toBeVisible();
    await page.getByLabel("Species").fill("Indian peafowl");
    await page.getByRole("button", { name: /Pavo cristatus/ }).first().click({ timeout: 20_000 });
    await page.getByLabel("Name to show").fill(own);
    await page.getByRole("button", { name: /Not sure/ }).click();
    await page.getByRole("button", { name: "Save observation" }).click();
    await expect(page).toHaveURL(/\/observations\/[0-9a-f-]{36}/);
    await expect(page.getByRole("heading", { name: own })).toBeVisible();
    await expect(page.getByText("Pavo cristatus").first()).toBeVisible();
  });

  test("a sighting needs a photo or a name", async ({ page }) => {
    await signIn(page, "observer");
    await page.goto("/add");
    await page.getByRole("button", { name: "Save observation" }).click();
    await expect(page.getByText("Add a photo, video or recording, or name the species.")).toBeVisible();
  });
});
