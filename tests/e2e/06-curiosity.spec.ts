import { expect, test } from "@playwright/test";
import { RUN, addSighting, signIn, switchTo } from "./helpers";

test.describe("Curiosity", () => {
  test("a question tags itself, can be filtered by topic, explored and pinned", async ({ page }, info) => {
    const question = `Why do sloth bears dig termite mounds for food? ${RUN} ${info.project.name}`;
    await signIn(page, "observer");
    await page.goto("/curiosity/new");
    await page.getByLabel("Your question").fill(question);
    // The topic lights up from the words, without anyone tapping it.
    await expect(page.getByRole("button", { name: "Feeding and hunting" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Ask the team" }).first().click();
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
    const evidence = `E2E mound ${RUN} ${info.project.name}`;
    const evidenceUrl = await addSighting(page, evidence);
    await page.goto(url);
    // Answers can carry photos, videos and sound (uploads aren't tested here: no file storage in the test run).
    await expect(page.getByRole("button", { name: /Add photo, video or sound/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Record/ })).toBeVisible();
    // Nothing to post yet: the button waits, and says what it needs.
    await expect(page.getByText("Write an answer, or add a photo, video, sound or sighting.")).toBeVisible();
    await page.getByLabel("What did you find, or what do you think?").fill(`They eat the termites: a big part of their diet. ${RUN}`);
    // An existing sighting goes in the same list as videos, and must say what it shows.
    await page.getByRole("button", { name: /Attach a sighting/ }).click();
    await page.getByPlaceholder("Find the sighting: a name or a place").fill(evidence);
    await page.getByRole("button", { name: new RegExp(evidence) }).click();
    await page.getByRole("button", { name: "Add your answer" }).click();
    await expect(page.getByText("Say what this shows")).toBeVisible();
    await page.getByLabel("What does sighting 1 show?").fill(`Claw marks on the mound ${RUN}`);
    await page.getByRole("button", { name: "Add your answer" }).click();
    await expect(page.getByText(`They eat the termites: a big part of their diet. ${RUN}`)).toBeVisible();
    await expect(page.getByText(`Claw marks on the mound ${RUN}`)).toBeVisible();
    await expect(page.getByRole("button", { name: /Edit answer/ })).toBeVisible();
    // Linked both ways: the top lists it with the answer that uses it, and the sighting leads back here.
    await expect(page.getByRole("link", { name: "In your answer ↓" })).toBeVisible();
    await page.goto(evidenceUrl);
    await expect(page.getByText("Evidence in your answer")).toBeVisible();
    await page.getByRole("link", { name: new RegExp("Why do sloth bears dig termite mounds") }).click();
    await expect(page).toHaveURL(new RegExp(`${url}#answer-`));
    // The list counts the sighting used in the answer.
    await page.goto("/curiosity");
    await expect(page.getByRole("link", { name: question })).toContainText("1 sighting, 1 answer");
    await page.goto(url);
    await page.getByRole("button", { name: "★ Pin as best so far" }).click();
    await expect(page.getByText("★ Best so far")).toBeVisible();
  });
});
