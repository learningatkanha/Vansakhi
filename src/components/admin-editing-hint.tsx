/** Shown on an edit page when the admin is changing someone else's work. */
export function AdminEditingHint({ author }: { author: string | null | undefined }) {
  return (
    <p className="mb-4 max-w-2xl rounded-lg bg-meadow-50 px-4 py-3 text-sm text-meadow-800">
      You&apos;re editing {author ?? "a teammate"}&apos;s work as the admin. It stays theirs, and will show &ldquo;Edited by the admin&rdquo;.
    </p>
  );
}
