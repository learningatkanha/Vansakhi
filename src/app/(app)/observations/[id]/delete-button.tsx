"use client";

import { DELETE_BUTTON } from "@/lib/action-styles";
import { deleteObservation } from "./actions";

export function DeleteButton({ id }: { id: string }) {
  return (
    <form
      action={deleteObservation}
      onSubmit={(e) => {
        if (!confirm("Delete this observation? This can't be undone.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className={DELETE_BUTTON}>
        Delete sighting
      </button>
    </form>
  );
}
