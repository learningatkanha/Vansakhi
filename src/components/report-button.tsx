"use client";

import { useActionState, useState } from "react";
import { REPORT_REASONS, type ReportTarget } from "@/lib/report-reasons";
import { reportItem, type ReportState } from "@/app/report-actions";

/** A quiet "Report" link that opens a short form: why, and an optional note. */
export function ReportButton({ targetType, targetId }: { targetType: ReportTarget; targetId: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ReportState, FormData>(reportItem, {});

  if (state.done) return <p className="text-xs text-muted">Thanks. The admin will take a look.</p>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs text-muted hover:text-red-700 hover:underline">
        Report
      </button>
    );
  }
  return (
    <form action={action} className="w-full max-w-sm space-y-2 rounded-lg border border-line bg-paper p-3 text-sm">
      <input type="hidden" name="targetType" value={targetType} />
      <input type="hidden" name="targetId" value={targetId} />
      <p className="font-medium">What&apos;s wrong with it?</p>
      {REPORT_REASONS.map((r) => (
        <label key={r.key} className="flex items-center gap-2">
          <input type="radio" name="reason" value={r.key} required className="accent-forest-600" />
          {r.label}
        </label>
      ))}
      <textarea name="note" rows={2} maxLength={1000} placeholder="Anything to add (optional)" className="w-full rounded-md border border-line p-2 text-sm" />
      {state.error && <p className="text-red-700">{state.error}</p>}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="h-8 rounded-full bg-ink px-4 text-xs font-medium text-paper">
          {pending ? "Sending…" : "Send report"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-xs text-muted hover:underline">
          Cancel
        </button>
      </div>
      <p className="text-xs text-muted">Only the admin sees who reported it.</p>
    </form>
  );
}
