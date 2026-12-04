import { expect, type Page } from "@playwright/test";
import fs from "node:fs";

/** The three test logins created by global.setup.ts. */
export type Role = "admin" | "researcher" | "observer";
export const AUTH_FILE = "tests/e2e/.auth/logins.json";

export function login(role: Role): { email: string; password: string; name: string } {
  return JSON.parse(fs.readFileSync(AUTH_FILE, "utf8"))[role];
}

/** A word unique to this run, so tests can find what they made. */
export const RUN = process.env.GITHUB_RUN_ID ?? String(Date.now()).slice(-6);

export async function signIn(page: Page, role: Role) {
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
