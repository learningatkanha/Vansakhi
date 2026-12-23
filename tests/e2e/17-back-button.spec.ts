import { expect, test } from "@playwright/test";
import { RUN, addSighting, signIn } from "./helpers";

test.describe("Back button", () => {
  test("goes back to where you came from, past a form already saved, or to the tab when there's nothing before", async ({
    page,
  }, info) => {
    await signIn(page, "observer");
    await page.goto("/journal");
    // Saving a sighting goes Journal → Add → the new sighting; Back skips the saved form and returns to the Journal.
    const url = await addSighting(page, `E2E back ${RUN} ${info.project.name}`);
    await page.getByRole("button", { name: "← Back" }).click();
    await expect(page).toHaveURL(/\/journal$/);

    // Opened on its own (a shared link, a fresh tab), Back goes to the right tab instead.
    const fresh = await page.context().newPage();
    await fresh.goto(url);
    await fresh.getByRole("button", { name: "← Back" }).click();
    await expect(fresh).toHaveURL(/\/$/);
    await fresh.close();

    // On a form with something typed, Back asks first.
    await page.goto("/curiosity/new");
    await page.getByLabel("Your question").fill("Why do bees dance?");
    let asked = "";
    page.once("dialog", async (d) => {
      asked = d.message();
      await d.dismiss();
    });
    await page.getByRole("button", { name: "← Back" }).click();
    await expect.poll(() => asked).toContain("Leave without saving?");
    await expect(page).toHaveURL(/\/curiosity\/new$/);
  });
});
