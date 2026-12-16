import { expect, test } from "@playwright/test";
import { RUN, signIn } from "./helpers";

test.describe("Calls and heard-only sightings", () => {
  test("a bird heard but not seen is saved and marked as such", async ({ page }, info) => {
    const name = `E2E heard owl ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    await page.goto("/add");

    await page.getByLabel("Species").fill(name);
    await page.getByLabel("What is it?").selectOption("birds");

    // The calls part is folded away until asked for, from a button beside "Take a photo" and "Record a video";
    // it offers recording on the spot or uploading a recording.
    await page.getByRole("button", { name: "🎙️ Record a sound" }).click();
    await expect(page.getByRole("button", { name: "● Start recording" })).toBeVisible();
    await expect(page.getByText("Upload a recording")).toBeVisible();
    await page.getByLabel("Heard only, not seen").check();

    await page.getByRole("button", { name: /Not sure/ }).click();
    await page.getByRole("button", { name: "Save observation" }).click();
    await expect(page).toHaveURL(/\/observations\/[0-9a-f-]{36}/);
    const url = new URL(page.url()).pathname;
    await expect(page.getByText("🔊 Heard, not seen")).toBeVisible();

    // Its card says so instead of "No photo".
    await page.goto("/?type=birds");
    const card = page.locator(`a[href="${url}"]`).first();
    await expect(card.getByText("Heard, not seen")).toBeVisible();

    // Editing keeps the tick.
    await page.goto(`${url}/edit`);
    await expect(page.getByLabel("Heard only, not seen")).toBeChecked();
  });
});
