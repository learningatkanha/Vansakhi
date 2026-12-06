"use client";

import { DELETE_BUTTON } from "@/lib/action-styles";
import { deleteQuestion } from "./actions";

export function DeleteQuestionButton({ id }: { id: string }) {
  return (
    <form
      action={deleteQuestion}
      onSubmit={(e) => {
        if (!confirm("Delete this question and all its explorations? This can't be undone.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className={DELETE_BUTTON}>
        Delete question
      </button>
    </form>
  );
}
