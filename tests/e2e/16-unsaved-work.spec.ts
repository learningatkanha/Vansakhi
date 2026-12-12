import { expect, test } from "@playwright/test";
import { RUN, signIn } from "./helpers";

test.describe("Unsaved work", () => {
  test("asks before leaving a half-filled sighting, and keeps a draft on the device", async ({ page }, info) => {
    await signIn(page, "observer");
    await page.goto("/add");
    const name = `E2E draft ${RUN} ${info.project.name}`;
    await page.getByLabel("Name to show").fill(name);
    await page.getByLabel("Notes").fill("Left half-way through");

    // Tapping another tab asks first; "Stay" keeps everything.
    page.once("dialog", (d) => {
      expect(d.message()).toContain("Leave without saving");
      void d.dismiss();
    });
    await page.getByRole("banner").getByRole("link", { name: "Explore", exact: true }).click();
    await expect(page).toHaveURL(/\/add/);
    await expect(page.getByLabel("Name to show")).toHaveValue(name);

    // Leaving anyway: the draft waits on this device, and comes back with everything in it.
    await page.waitForTimeout(1500);
    page.on("dialog", (d) => void d.accept());
    await page.getByRole("banner").getByRole("link", { name: "Explore", exact: true }).click();
    await expect(page).toHaveURL(/\/explore/);
    await page.goto("/add");
    await expect(page.getByText("You have an unsaved sighting")).toBeVisible();
    await page.getByRole("button", { name: "Continue it" }).click();
    await expect(page.getByLabel("Name to show")).toHaveValue(name);
    await expect(page.getByLabel("Notes")).toHaveValue("Left half-way through");

    // Leave nothing behind for the next test.
    await page.evaluate(() => localStorage.clear());
  });
});
