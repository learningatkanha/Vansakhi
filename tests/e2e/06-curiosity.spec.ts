import { expect, test } from "@playwright/test";
import { RUN, signIn, switchTo } from "./helpers";

test.describe("Curiosity", () => {
  test("a question tags itself, can be filtered by topic, explored and pinned", async ({ page }, info) => {
    const question = `Why do sloth bears dig termite mounds for food? ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    await page.goto("/curiosity/new");
    await page.getByLabel("Your question").fill(question);
    // The topic lights up from the words, without anyone tapping it.
    await expect(page.getByRole("button", { name: "Feeding and hunting" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Ask the team" }).click();
    await expect(page).toHaveURL(/\/curiosity\/[0-9a-f-]{36}/);
    const url = new URL(page.url()).pathname;
    await expect(page.getByText("Feeding and hunting").first()).toBeVisible();

    // The Topic filter finds it under Feeding, not under Stories.
    await page.goto("/curiosity?topic=feeding");
    await expect(page.getByText(question)).toBeVisible();
    await page.goto("/curiosity?topic=stories");
    await expect(page.getByText(question)).toHaveCount(0);

    // A researcher explores it and pins the exploration as "Best so far".
    await switchTo(page, "researcher");
    await page.goto(url);
    // Answers can carry photos, videos and sound (uploads aren't tested here: no file storage in the test run).
    await expect(page.getByRole("button", { name: /Add photo, video or sound/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Record/ })).toBeVisible();
    await page.getByLabel("What did you find, or what do you think?").fill(`They eat the termites: a big part of their diet. ${RUN}`);
    await page.getByRole("button", { name: "Add your exploration" }).click();
    await expect(page.getByText(`They eat the termites: a big part of their diet. ${RUN}`)).toBeVisible();
    await page.getByRole("button", { name: "★ Pin as best so far" }).click();
    await expect(page.getByText("★ Best so far")).toBeVisible();
  });
});
