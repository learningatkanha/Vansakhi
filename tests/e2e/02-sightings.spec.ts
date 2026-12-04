import { expect, test } from "@playwright/test";
import { RUN, signIn } from "./helpers";

test.describe("Sightings", () => {
  test("an observer adds a sighting with a typed name, and it appears on Home", async ({ page }, info) => {
    const name = `E2E babbler ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    await page.goto("/add");
    await page.getByLabel("Species").fill(name);
    // Typed names are matched to the closest species; keep our own wording either way.
    const keep = page.getByRole("button", { name: "Keep just my name" });
    if (await keep.isVisible({ timeout: 8_000 }).catch(() => false)) await keep.click();
    await page.getByLabel("What is it?").selectOption("birds");
    await page.getByRole("button", { name: /Not sure/ }).click();
    await page.getByRole("button", { name: "Save observation" }).click();
    await expect(page).toHaveURL(/\/observations\/[0-9a-f-]{36}/);
    await expect(page.getByRole("heading", { name })).toBeVisible();

    await page.goto("/");
    await expect(page.getByText(name).first()).toBeVisible();
  });

  test("a sighting needs a photo or a name", async ({ page }) => {
    await signIn(page, "observer");
    await page.goto("/add");
    await page.getByRole("button", { name: "Save observation" }).click();
    await expect(page.getByText("Add a photo or video, or name the species.")).toBeVisible();
  });
});
