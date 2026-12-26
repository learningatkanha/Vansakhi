import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";

const tab = (page: Page, name: string) => page.locator("header").getByRole("link", { name, exact: true }).click();
const onHome = (page: Page) => expect(page).toHaveURL((u) => u.pathname === "/");

test.describe("Back on the main tabs", () => {
  test("a tab has only Home behind it, and Home asks once before leaving", async ({ page }) => {
    await signIn(page, "observer");
    await onHome(page);

    // Tab to tab to tab: one Back is Home.
    await tab(page, "Journal");
    await expect(page).toHaveURL(/\/journal$/);
    await tab(page, "Adda");
    await expect(page).toHaveURL(/\/adda$/);
    await tab(page, "Curiosity");
    await expect(page).toHaveURL(/\/curiosity$/);
    await page.goBack();
    await onHome(page);

    // Inside a tab Back still retraces what was opened, but a tab reached from there goes Home.
    await tab(page, "Curiosity");
    await page.getByRole("link", { name: "+ Ask a question" }).first().click();
    await expect(page).toHaveURL(/\/curiosity\/new$/);
    await tab(page, "Journal");
    await expect(page).toHaveURL(/\/journal$/);
    await page.goBack();
    await onHome(page);

    // On Home, the first Back asks; Vansakhi stays open.
    await page.goBack();
    await expect(page.getByText("Go back again to leave Vansakhi")).toBeVisible();
    await onHome(page);
  });
});
