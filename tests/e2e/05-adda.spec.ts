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
    // A note for readers (the usual wording, one tap) and the sources read, with a link.
    await page.getByRole("button", { name: "Use the usual wording" }).click();
    await expect(page.getByLabel("Note (optional)")).toHaveValue(/This is a story/);
    await page.getByLabel("Sources (optional)").fill("Schaller (1967). The Deer and the Tiger.\nhttps://example.org/tiger-calls");
    // Links typed in the box are listed under it, ready to open.
    await expect(page.getByRole("link", { name: "https://example.org/tiger-calls" })).toHaveAttribute("target", "_blank");
    await page.getByRole("button", { name: "Post to the Adda" }).click();
    await expect(page).toHaveURL(/\/adda\/[0-9a-f-]{36}/);
    const url = new URL(page.url()).pathname;

    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.getByText(english).first()).toBeVisible(); // English title under the Hindi one
    await expect(page.getByText("रात को जंगल में").first()).toBeVisible();
    // The note and sources sit at the end, reached from a link by the title; the source's link can be tapped.
    await page.getByRole("link", { name: "Note and sources ↓" }).click();
    await expect(page.getByText(/This is a story\. The behaviour/)).toBeVisible();
    await expect(page.getByText("Schaller (1967). The Deer and the Tiger.")).toBeVisible();
    await expect(page.getByRole("link", { name: "https://example.org/tiger-calls" })).toHaveAttribute("href", "https://example.org/tiger-calls");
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
