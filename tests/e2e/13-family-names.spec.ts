import { expect, test } from "@playwright/test";
import { signIn, switchTo } from "./helpers";

test.describe("Names to family level", () => {
  test("a sighting named only to family keeps its tree, is verified to family, and is found by family", async ({ page }) => {
    await signIn(page, "observer");
    await page.goto("/add");

    // The name search offers families too, marked as such.
    await page.getByLabel("Species").fill("jewel beetles");
    const family = page.getByRole("button", { name: /Buprestidae/ }).first();
    await expect(family).toBeVisible({ timeout: 20_000 });
    await expect(family.getByText("Family", { exact: true })).toBeVisible();
    await family.click();
    await page.getByLabel("What is it?").selectOption("insects");
    await page.getByRole("button", { name: /Not sure/ }).click();
    await page.getByRole("button", { name: "Save observation" }).click();
    await expect(page).toHaveURL(/\/observations\/[0-9a-f-]{36}/);
    const url = new URL(page.url()).pathname;

    // Its page says how far the name goes, and shows the tree above it.
    await expect(page.getByText("Named, to family").first()).toBeVisible();
    await expect(page.getByText(/Named to family: the exact species isn.t known yet/)).toBeVisible();
    await expect(page.getByText("(family tree)")).toBeVisible();
    await page.getByText("(family tree)").click();
    await expect(page.getByText("Coleoptera")).toBeVisible();

    // A researcher can verify it as a family.
    await switchTo(page, "researcher");
    await page.goto(url);
    await page.getByRole("button", { name: "✓ Verify this name" }).click();
    await expect(page.getByText("Verified, to family").first()).toBeVisible();

    // Explore finds it by the family's scientific name, and by the order it belongs to.
    for (const q of ["Buprestidae", "Coleoptera"]) {
      await page.goto(`/explore?q=${q}&when=this-year`);
      await expect(page.locator(`a[href="${url}"]`).first()).toBeVisible();
    }
  });
});
