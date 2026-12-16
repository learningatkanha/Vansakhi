import Link from "next/link";
import { EDIT_BUTTON, NEW_BUTTON } from "@/lib/action-styles";
import { AdminEditedNote } from "@/components/admin-edited-note";
import { notFound } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { entriesForSighting, entriesOnDay, getEntry, type LinkedEntry } from "@/lib/journal";
import { listObservations, sightingTitle } from "@/lib/observations";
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
  // Opened from a sighting: step through every entry about it. Otherwise: the entries written for the same day.
  const sightingId = typeof from === "string" && entry.observationIds.includes(from) ? from : null;
  const [sightings, related] = await Promise.all([
    listObservations({ ids: entry.observationIds }, 100),
    sightingId ? entriesForSighting(sightingId) : entriesOnDay(entry.entry_date, member.id),
  ]);
  const sighting = sightingId ? sightings.find((o) => o.id === sightingId) : undefined;
  const sightingName = sighting ? sightingTitle(sighting.species, sighting.species_guess, sighting.kind) : null;
  // Private entries of others stay out of the list (even for the admin); this one is always in it.
  const list: LinkedEntry[] = related.filter((e) => e.id === entry.id || e.owner_id === member.id || e.is_shared);
  const at = list.findIndex((e) => e.id === entry.id);
  const step = (e: LinkedEntry | undefined) =>
    e ? `/journal/${e.id}${sightingId ? `?sighting=${sightingId}` : ""}` : null;
  const prev = at > 0 ? step(list[at - 1]) : null;
  const next = at >= 0 && at < list.length - 1 ? step(list[at + 1]) : null;
  const when = formatWhen(`${entry.entry_date}T12:00:00+05:30`, false);
  // The sighting's first picture for the middle of the bar: a photo, or a video's still if it has one.
  const pic = sighting?.media.find((m) => m.thumb || (m.media_type === "photo" && m.url));
  const picUrl = pic ? (pic.thumb ?? pic.url) : null;
  const STEP = "inline-flex h-9 shrink-0 items-center rounded-full border px-3 text-sm font-medium sm:px-4";
  const stepLink = (href: string | null, label: string, rel: "prev" | "next") =>
    href ? (
      <Link href={href} rel={rel} className={`${STEP} border-forest-600 bg-paper text-forest-800 hover:bg-forest-50`}>
        {label}
      </Link>
    ) : (
      <span aria-disabled className={`${STEP} border-line text-muted/50`}>
        {label}
      </span>
    );
  // Previous and Next either side of what you're stepping through: the sighting you came from, or the day.
  const showNav = sighting || list.length > 1;
  const nav = showNav ? (
    <nav
      aria-label="More entries"
      className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-line bg-paper p-2 sm:gap-3"
    >
      {stepLink(prev, "‹ Previous", "prev")}
      {sighting ? (
        <Link
          href={`/observations/${sighting.id}`}
          className="flex min-w-0 items-center justify-center gap-3 rounded-md px-2 py-1 hover:bg-wash"
        >
          {picUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={picUrl} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />
          ) : (
            <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-wash">
              🌿
            </span>
          )}
          <span className="min-w-0 text-left">
            <span className="block truncate font-medium text-forest-800">{sightingName}</span>
            <span className="block truncate text-xs text-muted">
              {list.length > 1 ? `Entry ${at + 1} of ${list.length}, ` : ""}open the sighting
            </span>
          </span>
        </Link>
      ) : (
        <span className="min-w-0 text-center">
          <span className="block truncate font-medium">Entries from {when}</span>
          <span className="block text-xs text-muted">
            {at + 1} of {list.length}
          </span>
        </span>
      )}
      {stepLink(next, "Next ›", "next")}
    </nav>
  ) : null;
  // The sighting in the bar needn't be shown again below; any others linked to the entry still are.
  const below = sighting ? sightings.filter((o) => o.id !== sighting.id) : sightings;

  return (
    <div
      className={
        list.length > 1 ? "mx-auto grid max-w-6xl gap-8 lg:grid-cols-[minmax(0,1fr)_17rem]" : "mx-auto max-w-3xl"
      }
    >
      <article className="min-w-0">
        {links === "failed" && LINK_FAILED}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href={mine ? "/journal" : "/journal?show=team"} className="text-sm text-forest-700 hover:underline">
            ← Journal
          </Link>
          {/* Writing several in a row: a new entry about the same sighting starts already linked to it. */}
          <Link
            href={entry.observationIds.length === 1 ? `/journal/new?obs=${entry.observationIds[0]}` : "/journal/new"}
            className={NEW_BUTTON}
          >
            + New entry
          </Link>
        </div>

        {nav && <div className="mt-4">{nav}</div>}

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

        {below.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-4 text-lg font-semibold">
              {sighting ? "Also linked to this entry" : "Sightings linked to this entry"}
            </h2>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
              {below.map((obs) => (
                <ObservationCard key={obs.id} obs={obs} me={member.id} />
              ))}
            </div>
          </section>
        )}

        {nav && <div className="mt-10">{nav}</div>}
      </article>

      {list.length > 1 && (
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="text-sm font-medium">
            {sightingName ? `Entries about ${sightingName}` : "Entries from the same day"}
          </h2>
          <ol className="mt-2 divide-y divide-line rounded-lg border border-line bg-paper">
            {list.map((e) => {
              const here = e.id === entry.id;
              return (
                <li key={e.id}>
                  <Link
                    href={step(e)!}
                    aria-current={here ? "page" : undefined}
                    className={`block px-3 py-2 text-sm ${here ? "bg-forest-50 font-medium text-forest-800" : "hover:bg-wash"}`}
                  >
                    <span className="block truncate">{e.title || "Untitled entry"}</span>
                    <span className="block truncate text-xs text-muted">
                      {formatWhen(`${e.entry_date}T12:00:00+05:30`, false)},{" "}
                      {e.owner_id === member.id ? "you" : (e.owner?.name ?? "a teammate")}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </aside>
      )}
    </div>
  );
}
