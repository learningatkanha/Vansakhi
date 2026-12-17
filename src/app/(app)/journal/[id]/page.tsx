import Link from "next/link";
import { EDIT_BUTTON, NEW_BUTTON } from "@/lib/action-styles";
import { AdminEditedNote } from "@/components/admin-edited-note";
import { notFound } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { getEntry } from "@/lib/journal";
import { listObservations } from "@/lib/observations";
import { formatWhen } from "@/lib/media";
import { ObservationCard } from "@/components/observation-card";
import { JournalBody } from "@/components/journal-body";
import { DeleteEntryButton } from "./delete-button";

const LINK_FAILED = (
  <p className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">
    The journal entry and the sighting could not be linked. Nothing else was lost. Please edit the entry and save it
    again, and tell the admin if it keeps happening.
  </p>
);

export default async function EntryPage({ params, searchParams }: PageProps<"/journal/[id]">) {
  const { id } = await params;
  const { links, sighting: from } = await searchParams;
  const [member, entry] = await Promise.all([getCurrentMember(), getEntry(id)]);
  if (!entry) notFound();
  const mine = entry.owner_id === member.id;
  const admin = member.role === "admin";
  // Opened from a sighting's list of entries: "Back to the list" returns there.
  const sightingId = typeof from === "string" && entry.observationIds.includes(from) ? from : null;
  const sightings = await listObservations({ ids: entry.observationIds }, 100);
  const when = formatWhen(`${entry.entry_date}T12:00:00+05:30`, false);
  const BACK = "inline-flex h-9 items-center rounded-full border border-forest-600 bg-paper px-4 text-sm font-medium text-forest-800 hover:bg-forest-50";
  const back = sightingId ? (
    <Link href={`/journal?obs=${sightingId}`} className={BACK}>
      ← Back to the list
    </Link>
  ) : (
    <Link href={mine ? "/journal" : "/journal?show=team"} className="text-sm text-forest-700 hover:underline">
      ← Journal
    </Link>
  );

  return (
    <div className="mx-auto max-w-3xl">
      <article className="min-w-0">
        {links === "failed" && LINK_FAILED}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {back}
          {/* Writing several in a row: a new entry about the same sighting starts already linked to it. */}
          <Link
            href={entry.observationIds.length === 1 ? `/journal/new?obs=${entry.observationIds[0]}` : "/journal/new"}
            className={NEW_BUTTON}
          >
            + New entry
          </Link>
        </div>

        <header className="mt-4">
          <h1 className="font-serif text-[2.25rem] font-semibold leading-tight">{entry.title || "Untitled entry"}</h1>
          <p className="mt-2 text-sm text-muted">
            {when}
            {entry.place_name ? `, ${entry.place_name}` : ""}
            {entry.weather ? `. ${entry.weather}` : ""}
            {!mine && `. By ${entry.owner?.name ?? "a teammate"}`}
          </p>
          <AdminEditedNote at={entry.admin_edited_at} className="mt-1" />
          {(mine || admin) && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <Link href={`/journal/${entry.id}/edit`} className={EDIT_BUTTON}>
                <span aria-hidden className="mr-1">
                  ✎
                </span>
                Edit entry
              </Link>
              <DeleteEntryButton id={entry.id} owner={mine ? null : (entry.owner?.name ?? "a teammate")} />
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                entry.is_shared ? "border-forest-600 bg-forest-50 text-forest-800" : "border-line bg-paper text-muted"
              }`}
            >
              {entry.is_shared ? "Shared with the team" : "Private"}
            </span>
            {entry.tags.map((t) => (
              <Link
                key={t}
                href={`/journal?${mine ? "" : "show=team&"}tag=${encodeURIComponent(t)}`}
                className="rounded-full bg-wash px-2.5 py-0.5 text-xs text-muted hover:text-ink"
              >
                #{t}
              </Link>
            ))}
          </div>
        </header>

        {!mine && !entry.is_shared && (
          <p className="mt-6 rounded-xl border border-amber-500 bg-amber-50 p-3 text-sm text-amber-900">
            This is {entry.owner?.name ?? "a teammate"}&apos;s private entry. You can see it because you are the admin.
          </p>
        )}

        <div className="mt-8 rounded-xl border border-line bg-paper px-6 py-6">
          <JournalBody doc={entry.body} />
        </div>

        {sightings.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-4 text-lg font-semibold">
              Sightings linked to this entry
            </h2>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
              {sightings.map((obs) => (
                <ObservationCard key={obs.id} obs={obs} me={member.id} />
              ))}
            </div>
          </section>
        )}

        {sightingId && <div className="mt-10">{back}</div>}
      </article>

    </div>
  );
}
