import { expect, test } from "@playwright/test";
import { RUN, signIn } from "./helpers";

test.describe("Journal privacy", () => {
  test("a private entry is seen by its writer and the admin only", async ({ page }, info) => {
    const title = `E2E private ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    await page.goto("/journal/new");
    await page.getByPlaceholder("Title").fill(title);
    await page.getByLabel(/Share with the team/).uncheck();
    await page.getByRole("button", { name: "Save entry" }).click();
    await expect(page).toHaveURL(/\/journal\/[0-9a-f-]{36}/);
    await page.goto("/journal");
    await expect(page.getByText(title)).toBeVisible();

    // A researcher can't see it, not even under Everyone.
    await page.context().clearCookies();
    await signIn(page, "researcher");
    await page.goto("/journal?show=everyone");
    await expect(page.getByText(title)).toHaveCount(0);

    // The admin finds it under "Private entries (admin)", but not in the everyday view.
    await page.context().clearCookies();
    await signIn(page, "admin");
    await page.goto("/journal?show=everyone");
    await expect(page.getByText(title)).toHaveCount(0);
    await page.goto("/journal?show=private");
    await expect(page.getByText(title)).toBeVisible();
  });

  test("a shared entry appears for teammates under Everyone", async ({ page }, info) => {
    const title = `E2E shared ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    await page.goto("/journal/new");
    await page.getByPlaceholder("Title").fill(title);
    await page.getByRole("button", { name: "Save entry" }).click();
    await expect(page).toHaveURL(/\/journal\/[0-9a-f-]{36}/);

    await page.context().clearCookies();
    await signIn(page, "researcher");
    await page.goto("/journal?show=everyone");
    await expect(page.getByText(title)).toBeVisible();
  });
});
