import { statusLabel, type QuestionStatus } from "@/lib/curiosity-topics";

const LOOK: Record<QuestionStatus, string> = {
  open: "bg-meadow-50 text-meadow-800 ring-1 ring-inset ring-meadow-100",
  exploring: "bg-forest-50 text-forest-800 ring-1 ring-inset ring-forest-100",
  answered: "bg-forest-600 text-white",
};

export function StatusTag({ status }: { status: QuestionStatus }) {
  return <span className={`specimen-tag ${LOOK[status]}`}>{statusLabel(status)}</span>;
}
