import Link from "next/link";
import { EDIT_BUTTON, NEW_BUTTON } from "@/lib/action-styles";
import { AdminEditedNote } from "@/components/admin-edited-note";
import { notFound } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { entriesForSighting, getEntry, toDaySighting } from "@/lib/journal";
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
  const [sightings, siblings] = await Promise.all([
    listObservations({ ids: entry.observationIds }, 100),
    sightingId ? entriesForSighting(sightingId) : Promise.resolve([]),
  ]);
  const sighting = sightingId ? sightings.find((o) => o.id === sightingId) : undefined;
  const card = sighting ? toDaySighting(sighting, member.id) : null;
  // The same entries, in the same order, as the sighting's list: step through them without going back to it.
  const list = siblings.filter((e) => e.id === entry.id || e.owner_id === member.id || e.is_shared);
  const at = list.findIndex((e) => e.id === entry.id);
  const stepHref = (i: number) => (i >= 0 && i < list.length ? `/journal/${list[i].id}?sighting=${sightingId}` : null);
  const prev = at >= 0 ? stepHref(at - 1) : null;
  const next = at >= 0 ? stepHref(at + 1) : null;
  const when = formatWhen(`${entry.entry_date}T12:00:00+05:30`, false);
  // A clear, button-sized way back, top and bottom, so nobody has to hunt for it.
  const BACK =
    "inline-flex h-10 items-center rounded-full border-2 border-forest-600 bg-paper px-5 text-sm font-semibold text-forest-800 hover:bg-forest-50";
  const back = sightingId ? (
    <Link href={`/journal?obs=${sightingId}`} className={BACK}>
      ← Back to the list
    </Link>
  ) : (
    <Link href={mine ? "/journal" : "/journal?show=everyone"} className={BACK}>
      ← Back to the Journal
    </Link>
  );

  const STEP = "inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium";
  const step = (href: string | null, label: string) =>
    href ? (
      <Link href={href} className={`${STEP} border-forest-600 bg-paper text-forest-800 hover:bg-forest-50`}>
        {label}
      </Link>
    ) : (
      <span aria-disabled className={`${STEP} border-line text-muted/50`}>
        {label}
      </span>
    );
  const stepper =
    list.length > 1 ? (
      <nav aria-label="More entries about this sighting" className="flex items-center gap-2">
        {step(prev, "‹ Previous")}
        <span className="px-1 text-sm text-muted">
          {at + 1} of {list.length}
        </span>
        {step(next, "Next ›")}
      </nav>
    ) : null;

  return (
    <div className="mx-auto max-w-3xl">
      <article className="min-w-0">
        {links === "failed" && LINK_FAILED}
        {/* Opened from a sighting's list: the sighting stays on top, as it was on the list. */}
        {card && (
          <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-forest-600 bg-forest-50 p-2 pr-4">
            {/* The photo leads back to the sighting. */}
            <Link href={`/observations/${card.id}`} aria-label={`Open the sighting: ${card.title}`} className="shrink-0 hover:opacity-90">
              {card.thumb ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={card.thumb} alt="" className="h-12 w-12 rounded-md bg-wash object-cover" />
              ) : (
                <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-md bg-wash">
                  🌿
                </span>
              )}
            </Link>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted">Journal entries for</p>
              <p className="truncate font-medium">{card.title}</p>
              <p className="truncate text-xs text-muted">
                {card.when}
                {card.place ? ` · ${card.place}` : ""}
              </p>
            </div>
            {/* Previous and Next on the sighting's card; nothing here when it's the only entry. */}
            {stepper}
          </div>
        )}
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
          {/* Entries are shared with the team as a rule, so only the exception is marked. */}
          <div className="mt-3 flex flex-wrap items-center gap-2 empty:hidden">
            {!entry.is_shared && (
              <span className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-[11px] font-medium text-muted">
                Private
              </span>
            )}
            {entry.tags.map((t) => (
              <Link
                key={t}
                href={`/journal?${mine ? "" : "show=everyone&"}tag=${encodeURIComponent(t)}`}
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

        {/* Not again when the sighting is already on top. */}
        {sightings.length > 0 && !card && (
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

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
          {back}
          {stepper}
        </div>
      </article>

    </div>
  );
}
