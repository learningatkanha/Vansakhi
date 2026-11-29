"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui";
import { saveSummary, type FormState } from "./actions";

/** Write or improve the answer summary. Anyone with answers can; every version is kept. */
export function SummaryForm({ id, current }: { id: string; current: string | null }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, fd) => {
    const result = await saveSummary(prev, fd);
    if (result.done) setOpen(false);
    return result;
  }, {});

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm font-medium text-forest-700 hover:underline">
        {current ? "Improve the answer" : "Write the answer"}
      </button>
    );
  }
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <textarea
        name="summary"
        defaultValue={current ?? ""}
        rows={7}
        autoFocus
        placeholder="A short, clear answer drawing on the explorations below. Say what's known and what's still a hunch."
        className="w-full rounded-lg border border-line bg-paper p-3 font-serif text-[17px] leading-relaxed outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-100"
      />
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save the answer"}
        </Button>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-muted hover:underline">
          Cancel
        </button>
      </div>
      <p className="text-xs text-muted">Earlier versions are kept, so nothing is lost.</p>
    </form>
  );
}
