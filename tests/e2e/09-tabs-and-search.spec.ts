import { expect, test } from "@playwright/test";
import { RUN, addSighting, signIn } from "./helpers";

test.describe("Tabs and search", () => {
  test("the top '+ Add sighting' button shows only on Home and Explore", async ({ page }) => {
    await signIn(page, "observer");
    const top = page.getByRole("banner").getByRole("link", { name: "+ Add sighting" });

    for (const path of ["/", "/explore"]) {
      await page.goto(path);
      await expect(top).toBeVisible();
    }
    await top.click();
    await expect(page).toHaveURL(/\/add$/);

    // These tabs have their own add button, so the top one stays away.
    for (const path of ["/journal", "/adda", "/curiosity", "/account"]) {
      await page.goto(path);
      await expect(page.locator("main")).toBeVisible();
      await expect(top).toHaveCount(0);
    }
  });

  test("a bird sighting is in the Birds tab and found by Explore search with dates", async ({ page }, info) => {
    const name = `E2E tabbed ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    await addSighting(page, name, { kind: "birds" });

    await page.goto("/?type=birds");
    await expect(page.getByText(name).first()).toBeVisible();
    await page.goto("/?type=mammals");
    await expect(page.getByText(name)).toHaveCount(0);

    const q = encodeURIComponent(name);
    await page.goto(`/explore?q=${q}&when=this-year`);
    await expect(page.getByText(name).first()).toBeVisible();
    await page.goto(`/explore?q=${q}&when=dates&from=2020-01-01&to=2020-01-31`);
    // The page repeats the search words ("Nothing found for …"), so check for that, and that no sighting is linked.
    await expect(page.getByText("Nothing found")).toBeVisible();
    await expect(page.getByRole("link", { name: new RegExp(name) })).toHaveCount(0);
  });

  test("a plant marked medicinal shows the leaf, and 'medicinal' finds it", async ({ page }, info) => {
    const name = `E2E neem ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    await page.goto("/add");
    await page.getByLabel("Species").fill(name);
    const keep = page.getByRole("button", { name: "Keep just my name" });
    if (await keep.isVisible({ timeout: 8_000 }).catch(() => false)) await keep.click();
    await page.getByLabel("What is it?").selectOption("trees");
    await page.getByLabel(/Has medicinal value/).check();
    await page.getByRole("button", { name: /Not sure/ }).click();
    await page.getByRole("button", { name: "Save observation" }).click();
    await expect(page.getByText("🌿 Medicinal")).toBeVisible();

    await page.goto("/?type=trees");
    await expect(page.getByText(name).first()).toBeVisible();
    await page.goto(`/explore?q=${encodeURIComponent(`medicinal ${RUN}`)}`);
    await expect(page.getByText(name).first()).toBeVisible();
  });
});
