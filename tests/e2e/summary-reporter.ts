import fs from "node:fs";
import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter";

/**
 * In GitHub, lists every failed test with a short version of its error in ONE note on the run's summary page,
 * which anyone can read without signing in. (GitHub's own error list stops at 10 and fills up with browser logs.)
 * Also writes the full list to the job summary.
 */
// Removes colour codes from Playwright's error text.
const plain = (s: string) => s.replace(new RegExp(String.fromCharCode(27) + "\\[[0-9;]*m", "g"), "");

/** The useful lines of an error: what failed, the "waiting for" steps, and the test line it stopped at. */
export function shortError(message: string): string {
  const lines = plain(message).split("\n");
  const kept: string[] = [];
  let skipping = false;
  for (const line of lines) {
    if (/^\s*Browser logs:/.test(line)) skipping = true;
    if (/^\s*Call log:/.test(line)) skipping = false;
    if (skipping) continue;
    if (/^\s*(at |\d+ \|)/.test(line) && !/^\s*>/.test(line)) continue; // stack and code frame, except the failing line
    if (line.trim()) kept.push(line.trim().slice(0, 240));
  }
  return kept.slice(0, 30).join("\n");
}

/** GitHub's rules for text inside a ::notice line. */
const forGithub = (s: string) => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");

export default class SummaryReporter implements Reporter {
  private failed = new Map<string, { title: string; error: string }>();
  private passed = 0;

  onTestEnd(test: TestCase, result: TestResult) {
    const title = test.titlePath().filter(Boolean).join(" › ");
    if (result.status === "passed") {
      this.failed.delete(test.id); // passed on a retry
      this.passed++;
      return;
    }
    if (result.status === "skipped") return;
    // Keep the first attempt's error: a retry often fails for a knock-on reason.
    if (this.failed.has(test.id)) return;
    const error = shortError(result.errors.map((e) => e.message ?? e.value ?? "").join("\n"));
    this.failed.set(test.id, { title, error });
  }

  onEnd(result: FullResult) {
    if (!process.env.GITHUB_ACTIONS) return;
    const list = [...this.failed.values()];
    const text = list.length
      ? list.map(({ title, error }, i) => `${i + 1}) ${title}\n${error}`).join("\n\n")
      : `All passed (${this.passed}).`;
    console.log(`::notice title=Browser tests: ${list.length ? `${list.length} failed` : "all passed"}::${forGithub(text)}`);

    const file = process.env.GITHUB_STEP_SUMMARY;
    if (file) fs.appendFileSync(file, `## Browser tests (${result.status})\n\n\`\`\`\n${text.replace(/```/g, "'''")}\n\`\`\`\n`);
  }
}
