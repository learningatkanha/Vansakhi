import { expect, test } from "@playwright/test";
import { RUN, signIn, switchTo } from "./helpers";

test.describe("Creative Adda", () => {
  test("a Hindi story with an English translation switches between the two", async ({ page }, info) => {
    const title = `बाघ की रात ${RUN} ${info.project.name}`;
    const english = `The tiger's night ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    await page.goto("/adda/new");
    await page.getByRole("button", { name: "Written story" }).click();
    await page.getByLabel("Title", { exact: true }).fill(title);
    await page.getByLabel("Your story").fill("रात को जंगल में बाघ की दहाड़ सुनाई दी।");
    await page.getByRole("button", { name: "+ Add a translation" }).click();
    await page.getByLabel("Title in the translation's language").fill(english);
    await page.getByLabel("The translation", { exact: true }).fill("At night the tiger's roar carried through the forest.");
    await page.getByRole("button", { name: "Post to the Adda" }).click();
    await expect(page).toHaveURL(/\/adda\/[0-9a-f-]{36}/);
    const url = new URL(page.url()).pathname;

    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.getByText(english).first()).toBeVisible(); // English title under the Hindi one
    await expect(page.getByText("रात को जंगल में").first()).toBeVisible();
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.getByText("At night the tiger's roar").first()).toBeVisible();
    await page.getByRole("button", { name: "हिंदी" }).click();
    await expect(page.getByText("रात को जंगल में").first()).toBeVisible();

    // It's on the Adda page, with both titles.
    await page.goto("/adda");
    await expect(page.getByText(title).first()).toBeVisible();
    await expect(page.getByText(english).first()).toBeVisible();
    // Its book cover says it comes in two languages.
    const card = page.getByRole("link", { name: new RegExp(title) });
    await expect(card.getByText("हिंदी · English")).toBeVisible();

    // A teammate is moved by it.
    await switchTo(page, "researcher");
    await page.goto(url);
    await page.getByRole("button", { name: "This moved me" }).click();
    await expect(page.getByRole("button", { name: "✓ This moved me" })).toBeVisible();
  });
});
