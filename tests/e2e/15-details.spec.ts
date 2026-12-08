import { expect, test } from "@playwright/test";
import { RUN, signIn } from "./helpers";

test.describe("More details for plants and animals", () => {
  test("a tree gets growth stage, flowering, condition, size and visitors; an animal gets sex and behaviour", async ({ page }, info) => {
    await signIn(page, "observer");
    await page.goto("/add");
    await page.getByLabel("Name to show").fill(`E2E mahua ${RUN} ${info.project.name}`);
    await page.getByLabel("What is it?").selectOption("trees");
    await page.getByRole("button", { name: "More details ▾" }).click();

    // Plants and trees: no Sex or Behaviour.
    await expect(page.getByLabel("Sex")).toHaveCount(0);
    await page.getByLabel("Growth stage").selectOption("Mature");
    // Tick-all-that-apply lists are drop-down checklists.
    await page.getByRole("button", { name: /Flowering and fruiting/ }).click();
    await page.getByLabel("In flower").check();
    await page.getByLabel("In fruit").check();
    await page.getByRole("button", { name: "Done" }).click();
    // "Other…" adds your own words.
    await page.getByRole("button", { name: /^Condition/ }).click();
    await page.getByLabel("Condition, in your words").fill("bark stripped by sambar");
    await page.getByLabel("Condition, in your words").press("Enter");
    await page.getByRole("button", { name: "Done" }).click();
    // Weather is several things at once.
    await page.getByRole("button", { name: /^Weather/ }).click();
    await page.getByLabel("Sunny").check();
    await page.getByLabel("Cold").check();
    await page.getByRole("button", { name: "Done" }).click();
    await page.getByLabel("Height (metres)").fill("12");
    await page.getByLabel("Girth at chest height (cm)").fill("180");
    await page.getByLabel("Visitors").fill("bees on the flowers");
    await page.getByRole("button", { name: /Not sure/ }).click();
    await page.getByRole("button", { name: "Save observation" }).click();
    await expect(page).toHaveURL(/\/observations\/[0-9a-f-]{36}/);

    await page.getByText("More details").click();
    await expect(page.getByText("Mature")).toBeVisible();
    await expect(page.getByText("In flower, In fruit")).toBeVisible();
    await expect(page.getByText("bark stripped by sambar")).toBeVisible();
    await expect(page.getByText("12 m tall, 180 cm girth")).toBeVisible();
    await expect(page.getByText("bees on the flowers")).toBeVisible();
    await expect(page.getByText("Sunny, Cold")).toBeVisible();

    // Animals: life stage and sex from lists, behaviour typed; no flowering.
    await page.goto("/add");
    await page.getByLabel("What is it?").selectOption("mammals");
    await page.getByRole("button", { name: "More details ▾" }).click();
    await expect(page.getByLabel("Sex")).toBeVisible();
    await expect(page.getByLabel("Behaviour")).toBeVisible();
    await expect(page.getByRole("button", { name: /Flowering and fruiting/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Weather/ })).toBeVisible();
  });
});
