import fs from "node:fs";
import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter";

/**
 * In GitHub, writes every failed test and its error onto the run's summary page (which anyone can read),
 * with no cap on how many. GitHub's own error list stops at 10.
 */
// Removes colour codes from Playwright's error text.
const plain = (s: string) => s.replace(new RegExp(String.fromCharCode(27) + "\\[[0-9;]*m", "g"), "");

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
    const error = plain(result.errors.map((e) => e.message ?? e.value ?? "").join("\n\n")).split("\n").slice(0, 25).join("\n");
    this.failed.set(test.id, { title, error });
  }

  onEnd(result: FullResult) {
    const file = process.env.GITHUB_STEP_SUMMARY;
    if (!file) return;
    const lines = [`## Browser tests: ${result.status === "passed" ? "all passed" : `${this.failed.size} failed`}`, "", `${this.passed} passed.`, ""];
    for (const { title, error } of this.failed.values()) {
      lines.push(`### ✘ ${title}`, "", "```", error.replace(/```/g, "'''"), "```", "");
    }
    fs.appendFileSync(file, lines.join("\n") + "\n");
  }
}
