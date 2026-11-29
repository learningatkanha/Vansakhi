"use client";

import { deleteQuestion } from "./actions";

export function DeleteQuestionButton({ id }: { id: string }) {
  return (
    <form
      action={deleteQuestion}
      onSubmit={(e) => {
        if (!confirm("Delete this question with its answer and all explorations? This can't be undone.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="text-red-700 hover:underline">
        Delete question
      </button>
    </form>
  );
}
