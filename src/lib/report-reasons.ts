/** Reasons a team member can give when reporting something, and what can be reported. */
export const REPORT_REASONS = [
  { key: "offensive", label: "Inappropriate or offensive" },
  { key: "not_real", label: "Not from the forest, or not real" },
  { key: "spam", label: "Spam or junk" },
  { key: "other", label: "Something else" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["key"];
export const isReason = (v: unknown): v is ReportReason => REPORT_REASONS.some((r) => r.key === v);
export const reasonLabel = (k: string) => REPORT_REASONS.find((r) => r.key === k)?.label ?? k;

export const REPORT_TARGETS = ["observation", "creation", "question", "exploration"] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];
export const isTarget = (v: unknown): v is ReportTarget => REPORT_TARGETS.includes(v as ReportTarget);
/** Reports needed from different people before an item is hidden automatically (set in database update 0014). */
export const HIDE_AFTER = 3;
