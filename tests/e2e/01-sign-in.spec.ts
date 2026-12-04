import { expect, test } from "@playwright/test";
import { login, signIn } from "./helpers";

test.describe("Signing in", () => {
  test("a wrong password is refused with a helpful message", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(login("observer").email);
    await page.getByLabel("Password").fill("not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("That email and password don't match")).toBeVisible();
  });

  test("signed-out visitors are sent to the sign-in page", async ({ page }) => {
    await page.goto("/journal");
    await expect(page).toHaveURL(/\/login/);
  });

  for (const role of ["admin", "researcher", "observer"] as const) {
    test(`the ${role} can sign in and reach Home`, async ({ page }) => {
      await signIn(page, role);
      await expect(page.getByRole("link", { name: "Explore" }).first()).toBeAttached();
    });
  }

  test("only the admin can open the Admin page", async ({ page }) => {
    await signIn(page, "observer");
    await page.goto("/admin");
    await expect(page).not.toHaveURL(/\/admin$/);
    await page.context().clearCookies();
    await signIn(page, "admin");
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Admin" })).toBeVisible();
  });
});
