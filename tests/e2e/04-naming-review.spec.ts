import { expect, test } from "@playwright/test";
import { RUN, addSighting, signIn, switchTo } from "./helpers";

test.describe("Naming and review", () => {
  test("'Not sure' shows as Named, and a researcher can verify it", async ({ page }) => {
    // A real species: only a sighting matched to one can be verified as it is.
    await signIn(page, "observer");
    const url = await addSighting(page, "Indian peafowl", { sure: false, real: true });
    await expect(page.getByText("Named", { exact: true }).first()).toBeVisible();

    await switchTo(page, "researcher");
    await page.goto(url);
    await page.getByRole("button", { name: "✓ Verify this name" }).click();
    await expect(page.getByText("Verified", { exact: true }).first()).toBeVisible();
    // Once verified, the review box offers no more naming; only undoing the verification.
    await expect(page.getByText("✓ This name is verified.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Correct the name & verify" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Name suggestions" })).toHaveCount(0);
  });

  test("a typed name with no species offers 'Name & verify' instead", async ({ page }, info) => {
    await signIn(page, "observer");
    const url = await addSighting(page, `E2E own name ${RUN} ${info.project.name}`, { sure: false });
    await switchTo(page, "researcher");
    await page.goto(url);
    await expect(page.getByRole("button", { name: "Name & verify" })).toBeVisible();
    await expect(page.getByRole("button", { name: "✓ Verify this name" })).toHaveCount(0);
  });

  test("an observer's 'I'm sure' shows as Self-confirmed", async ({ page }, info) => {
    await signIn(page, "observer");
    await addSighting(page, `E2E sure ${RUN} ${info.project.name}`, { sure: true });
    await expect(page.getByText("Self-confirmed", { exact: true }).first()).toBeVisible();
  });

  test("a researcher's 'I'm sure' is Verified straight away", async ({ page }, info) => {
    await signIn(page, "researcher");
    await addSighting(page, `E2E researcher sure ${RUN} ${info.project.name}`, { sure: true });
    await expect(page.getByText("Verified", { exact: true }).first()).toBeVisible();
  });

  test("observers don't get the researcher review box", async ({ page }, info) => {
    await signIn(page, "observer");
    const url = await addSighting(page, `E2E no review ${RUN} ${info.project.name}`);
    await switchTo(page, "helper");
    await page.goto(url);
    await expect(page.getByRole("heading", { name: "Researcher review" })).toHaveCount(0);
  });
});
