"use client";

import { useActionState, useState } from "react";
import { KIND_CHOICES } from "@/lib/categories";
import { setKind, type KindState } from "./actions";

/**
 * For researchers, inside the Researcher review box: move someone else's sighting to the right tab (and set the
 * medicinal mark for plants and trees). One quiet line until "change" is pressed. Owners and the admin use Edit.
 */
export function KindPicker({ id, kind, medicinal }: { id: string; kind: string | null; medicinal: boolean }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(kind ?? "");
  const [isMedicinal, setIsMedicinal] = useState(medicinal);
  const plantLike = value === "plants" || value === "trees";
  const [state, action, pending] = useActionState<KindState, FormData>(setKind, {});
  const changed = value !== (kind ?? "") || (plantLike && isMedicinal !== medicinal);

  const label = KIND_CHOICES.find((k) => k.key === (state.saved ? value : kind))?.label ?? "not set";
  if (!open)
    return (
      <p className="text-sm">
        <span className="text-muted">Tab:</span> {label}
        {" · "}
        <button type="button" onClick={() => setOpen(true)} className="font-medium text-forest-700 hover:underline">
          change
        </button>
        {state.saved && <span className="ml-2 text-forest-700">Saved</span>}
      </p>
    );

  return (
    <form action={action} className="flex flex-wrap items-center gap-3 text-sm">
      <input type="hidden" name="id" value={id} />
      <label htmlFor="kind-picker" className="font-medium">
        Tab
      </label>
      <select
        id="kind-picker"
        name="kind"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="rounded-lg border border-line bg-white px-3 py-1.5"
      >
        {!kind && <option value="">Not set</option>}
        {KIND_CHOICES.map((k) => (
          <option key={k.key} value={k.key}>
            {k.label}
          </option>
        ))}
      </select>
      {plantLike && (
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            name="medicinal"
            checked={isMedicinal}
            onChange={(e) => setIsMedicinal(e.target.checked)}
            className="h-4 w-4 accent-forest-700"
          />
          <span aria-hidden>🌿</span> Medicinal
        </label>
      )}
      <button
        type="submit"
        disabled={!changed || !value || pending}
        className="rounded-lg bg-forest-700 px-3 py-1.5 font-medium text-white disabled:opacity-40"
      >
        {pending ? "Saving…" : "Save"}
      </button>
      <button type="button" onClick={() => setOpen(false)} className="text-muted hover:underline">
        Cancel
      </button>
      {state.saved && !changed && <span className="text-forest-700">Saved</span>}
      {state.error && <span className="text-red-700">{state.error}</span>}
      <span className="w-full text-xs text-muted">Decides which tab it appears in. The name, photos and journal entries stay as they are.</span>
    </form>
  );
}
