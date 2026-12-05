import { expect, type Page, test } from "@playwright/test";
import { login, signIn } from "./helpers";

/** Tries to sign in as the leaver and returns the page it ends on. */
async function tryLeaverSignIn(page: Page) {
  const { email, password } = login("leaver");
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test.describe("Blocking and removing members", () => {
  test("the admin blocks, unblocks and removes a member", async ({ page, browser }, info) => {
    // It removes the leaver's login for good, so it runs once per test run (laptop size), not again on the phone.
    test.skip(info.project.name !== "laptop", "runs once, at laptop size");
    const leaver = login("leaver");

    // The leaver is signed in on their own phone.
    const theirs = await browser.newContext();
    const them = await theirs.newPage();
    await signIn(them, "leaver");

    // The admin blocks them.
    await signIn(page, "admin");
    await page.goto("/admin");
    const row = page.locator("li", { hasText: leaver.email });
    page.once("dialog", (d) => d.accept());
    await row.getByRole("button", { name: "Block", exact: true }).click();
    await expect(row.getByText("Blocked", { exact: true })).toBeVisible();

    // They are sent out, and can't sign in again.
    await them.reload();
    await expect(them).toHaveURL(/\/login/);
    await tryLeaverSignIn(them);
    await expect(them.getByText("This account has been blocked")).toBeVisible();

    // Unblocked, they can sign in again.
    page.once("dialog", (d) => d.accept());
    await row.getByRole("button", { name: "Unblock" }).click();
    await expect(row.getByText("Blocked", { exact: true })).toHaveCount(0);
    await tryLeaverSignIn(them);
    await expect(them).not.toHaveURL(/\/login/);

    // Removed, they leave the team list and their login no longer works.
    page.once("dialog", (d) => d.accept());
    await row.getByRole("button", { name: "Remove" }).click();
    await expect(page.locator("li", { hasText: leaver.email })).toHaveCount(0);
    await theirs.clearCookies();
    await tryLeaverSignIn(them);
    await expect(them.getByText(/That email and password don.t match/)).toBeVisible();
    await theirs.close();
  });
});
