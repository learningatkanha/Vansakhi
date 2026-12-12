import { expect, type Page } from "@playwright/test";
import fs from "node:fs";

/** The test logins created by global.setup.ts. */
export type Role = "admin" | "researcher" | "observer" | "helper" | "leaver"; // helper: a second observer; leaver: gets blocked and removed
export const AUTH_FILE = "tests/e2e/.auth/logins.json";

export function login(role: Role): { email: string; password: string; name: string } {
  return JSON.parse(fs.readFileSync(AUTH_FILE, "utf8"))[role];
}

/** A word unique to this run, so tests can find what they made. */
export const RUN = process.env.GITHUB_RUN_ID ?? String(Date.now()).slice(-6);

/**
 * The page asks before leaving unsaved work. Going to another page in a test (page.goto) always leaves. Other
 * questions ("Delete this?", "Leave without saving?") are left to each test's own handler.
 */
const handled = new WeakSet<Page>();
function leaveFreely(page: Page) {
  if (handled.has(page)) return;
  handled.add(page);
  page.on("dialog", (d) => {
    if (d.type() === "beforeunload") void d.accept();
  });
}

export async function signIn(page: Page, role: Role) {
  leaveFreely(page);
  const { email, password } = login(role);
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

export async function signOut(page: Page) {
  await page.context().clearCookies();
}

/** Signs out and in again as someone else. */
export async function switchTo(page: Page, role: Role) {
  await signOut(page);
  await signIn(page, role);
}

/**
 * Adds a sighting with a typed name (no photo) as whoever is signed in, and returns its address.
 * sure: "I'm sure" or "Not sure"; kind: a "What is it?" choice.
 * real: the name is a real species (e.g. "Indian peafowl"): accept the app's "Closest match" for it. Otherwise the
 * typed name is kept as the person's own name, with no species attached.
 */
export async function addSighting(page: Page, name: string, opts: { sure?: boolean; kind?: string; real?: boolean } = {}) {
  await page.goto("/add");
  await page.getByLabel("Species").fill(name);
  if (opts.real) {
    await expect(page.getByText("Closest match:")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Yes, use it" }).click();
  } else {
    // A name that isn't picked from the list is copied into "Name to show" and saved as it is.
    await expect(page.getByLabel("Name to show")).toHaveValue(name);
  }
  await page.getByLabel("What is it?").selectOption(opts.kind ?? "birds");
  // The choice buttons start with a ○/● mark, so match anywhere in the name.
  await page.getByRole("button", { name: opts.sure ? /I.m sure/ : /Not sure/ }).click();
  await page.getByRole("button", { name: "Save observation" }).click();
  await expect(page).toHaveURL(/\/observations\/[0-9a-f-]{36}/);
  return new URL(page.url()).pathname;
}

/** Writes a journal entry as whoever is signed in, and returns its address. */
export async function addEntry(page: Page, title: string, opts: { shared?: boolean } = {}) {
  await page.goto("/journal/new");
  await page.getByPlaceholder("Title").fill(title);
  if (opts.shared === false) await page.getByLabel(/Share with the team/).uncheck();
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(page).toHaveURL(/\/journal\/[0-9a-f-]{36}/);
  return new URL(page.url()).pathname;
}
