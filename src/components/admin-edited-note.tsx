import { formatWhen } from "@/lib/media";

/** A quiet line on anything the admin changed that isn't theirs, so its author can see who changed it. */
export function AdminEditedNote({ at, className = "" }: { at: string | null | undefined; className?: string }) {
  if (!at) return null;
  return <p className={`text-xs text-muted ${className}`}>Edited by the admin, {formatWhen(at, false)}</p>;
}
