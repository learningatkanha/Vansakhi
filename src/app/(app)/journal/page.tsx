import Link from "next/link";
import { getCurrentMember } from "@/lib/auth";
import { listEntries, myTags, toDaySighting, type EntrySummary } from "@/lib/journal";
import { getObservation, listObservations, type Observation } from "@/lib/observations";
import { statusLabel } from "@/lib/id-status";
import { Card, PageHeader } from "@/components/ui";
import { inspiringSightings } from "@/lib/creations";
import { formatWhen } from "@/lib/media";
import { SightingPicker, type PickerSighting } from "./sighting-picker";

type View = "mine" | "everyone" | "private";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

function monthLabel(date: string) {
  return new Date(`${date}T12:00:00+05:30`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
}

function dayParts(date: string) {
  const d = new Date(`${date}T12:00:00+05:30`);
  return {
    day: d.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" }),
    weekday: d.toLocaleDateString("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" }),
  };
}

function toPicker(o: Observation, me: string): PickerSighting {
  const d = toDaySighting(o, me);
  return { id: d.id, title: d.title, when: d.when, place: d.place, thumb: d.thumb, status: statusLabel(o.id_status, o.species?.rank), by: d.by };
}

export default async function JournalPage({ searchParams }: PageProps<"/journal">) {
  const member = await getCurrentMember();
  const sp = await searchParams;
  const admin = member.role === "admin";
  // The Journal opens on your own entries. "Everyone" adds what teammates have shared; the admin can also look at
  // teammates' private entries, kept out of the everyday views.
  const view: View = one(sp.show) === "everyone" ? "everyone" : one(sp.show) === "private" && admin ? "private" : "mine";
  const q = one(sp.q).slice(0, 100);
  const tag = one(sp.tag).slice(0, 40);
  const month = one(sp.month);
  const obsId = one(sp.obs);
  const filtered = Boolean(q || tag || month);
  const mode: "sighting" | "list" = obsId ? "sighting" : "list";
  const scope = mode === "sighting" && view === "mine" ? "everyone" : view; // a chosen sighting: yours and the team's

  const [entries, tags, sightingList, fromTeam] = await Promise.all([
    listEntries({ scope, memberId: member.id, isAdmin: admin, q, tag, month, observationId: mode === "sighting" ? obsId : undefined }),
    view === "mine" && mode === "list" ? myTags(member.id) : Promise.resolve([]),
    // Everyone's sightings: entries can be about any teammate's sighting.
    listObservations({}, 150),
    // On your own journal, a glimpse of what teammates have shared lately.
    view === "mine" && mode === "list" && !filtered
      ? listEntries({ scope: "team", memberId: member.id, isAdmin: admin, limit: 3 })
      : Promise.resolve([] as EntrySummary[]),
  ]);
  const sightings = sightingList.map((o) => toPicker(o, member.id));
  let selected = mode === "sighting" ? (sightings.find((s) => s.id === obsId) ?? null) : null;
  if (mode === "sighting" && !selected) {
    const o = await getObservation(obsId);
    selected = o ? toPicker(o, member.id) : null;
  }

  // Each entry shows its first sighting's photo, as questions do in Curiosity.
  const thumbOf = new Map(sightings.map((x) => [x.id, x.thumb]));
  const missing = [...new Set(entries.map((e) => e.sightingIds[0]).filter((x) => x && !thumbOf.has(x)))];
  for (const x of await inspiringSightings(missing)) thumbOf.set(x.id, x.thumb);

  // A sighting's entries sit together, under the month of its newest one; the sighting with the newest writing comes
  // first. An entry about several sightings goes with its first; one about none stands alone.
  type Block = { sid: string | null; entries: EntrySummary[] };
  const blocks: Block[] = [];
  const blockOf = new Map<string, Block>();
  for (const e of entries) {
    const sid = mode === "list" ? (e.sightingIds[0] ?? null) : null;
    const known = sid ? blockOf.get(sid) : undefined;
    if (known) known.entries.push(e);
    else {
      const b = { sid, entries: [e] };
      blocks.push(b);
      if (sid) blockOf.set(sid, b);
    }
  }
  const groups: { month: string; blocks: Block[] }[] = [];
  for (const b of blocks) {
    const m = monthLabel(b.entries[0].entry_date);
    if (groups.at(-1)?.month !== m) groups.push({ month: m, blocks: [] });
    groups.at(-1)!.blocks.push(b);
  }
  const nameOf = (b: Block) => b.entries[0].sightings[0] ?? "A sighting";

  const row = (e: EntrySummary) => {
    const photo = e.sightingIds[0] ? thumbOf.get(e.sightingIds[0]) : null;
    const more = e.sightingIds.length - 1;
    const who =
      view !== "mine" || mode === "sighting"
        ? `${e.owner_id === member.id ? "You" : (e.owner?.name ?? "A teammate")}, `
        : "";
    const extra = [
      e.sightings.length > 1 ? `${e.sightings.length} sightings` : (e.sightings[0] ?? null),
      e.place_name?.split(",")[0] ?? null,
    ].filter(Boolean);
    return (
      <li key={e.id} className={view !== "mine" && e.owner_id === member.id ? "border-l-4 border-forest-600" : ""}>
        {/* From a sighting's list, the entry offers "Back to the list". */}
        <Link
          href={mode === "sighting" ? `/journal/${e.id}?sighting=${obsId}` : `/journal/${e.id}`}
          className="group flex gap-4 px-5 py-4 hover:bg-wash"
        >
          {photo ? (
            <span className="relative shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo} alt="" className="h-16 w-16 rounded-md object-cover sm:h-20 sm:w-20" />
              {more > 0 && (
                <span
                  className="absolute bottom-1 right-1 rounded-full bg-black/65 px-1.5 text-xs font-medium text-white"
                  aria-label={`${more} more sighting${more === 1 ? "" : "s"}`}
                >
                  +{more}
                </span>
              )}
            </span>
          ) : (
            <span
              aria-hidden
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md bg-wash text-2xl sm:h-20 sm:w-20"
            >
              ✍️
            </span>
          )}
          <span className="min-w-0 flex-1">
            {e.owner_id !== member.id && !e.is_shared ? (
              <span className="mb-1 inline-block rounded-full border border-amber-500 px-2 py-0.5 text-[11px] text-amber-800">
                Private (admin view)
              </span>
            ) : (
              !e.is_shared && (
                <span className="mb-1 inline-block rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">
                  Private
                </span>
              )
            )}
            <span className="block font-serif text-lg font-semibold leading-snug group-hover:text-forest-700">
              {e.title || "Untitled entry"}
            </span>
            {e.preview && <span className="mt-0.5 line-clamp-2 block text-sm text-ink/80">{e.preview}</span>}
            <span className="mt-1 block text-xs text-muted">
              {who}
              {formatWhen(`${e.entry_date}T12:00:00+05:30`, false)}
              {extra.length ? `. ${extra.join(". ")}` : ""}
              {e.tags.length ? `. ${e.tags.slice(0, 4).map((t) => `#${t}`).join(" ")}` : ""}
            </span>
          </span>
        </Link>
      </li>
    );
  };

  const href = (patch: Record<string, string>) => {
    const p = new URLSearchParams({
      ...(view !== "mine" ? { show: view } : {}),
      ...(q ? { q } : {}),
      ...(tag ? { tag } : {}),
      ...(month ? { month } : {}),
      ...patch,
    });
    for (const [k, v] of [...p]) if (!v) p.delete(k);
    const s = p.toString();
    return s ? `/journal?${s}` : "/journal";
  };

  return (
    <>
      <PageHeader title="Journal">
        <Link
          // With a sighting chosen, a new entry starts already linked to it.
          href={selected ? `/journal/new?obs=${selected.id}` : "/journal/new"}
          className="inline-flex h-10 items-center rounded-full bg-forest-600 px-5 text-sm font-medium text-white hover:bg-forest-700"
        >
          + New entry
        </Link>
      </PageHeader>


      <div className="mb-4 flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 basis-72">
          <SightingPicker sightings={sightings} selected={selected} team={view !== "mine"} />
        </div>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        {mode === "sighting" ? (
          <p className="text-sm text-muted">All journal entries about this sighting: yours, and the ones your teammates have shared.</p>
        ) : (
          <div className="flex gap-2 text-sm" role="group" aria-label="Whose entries">
            {[
              { key: "mine", label: "Only mine" },
              { key: "everyone", label: "Everyone" },
              ...(admin ? [{ key: "private", label: "Private entries (admin)" }] : []),
            ].map((s) => (
              <Link
                key={s.key}
                href={s.key === "mine" ? "/journal" : `/journal?show=${s.key}`}
                replace // switching filters inside a tab adds no Back steps
                aria-current={view === s.key ? "page" : undefined}
                className={`rounded-full border px-3 py-1 ${view === s.key ? "border-forest-600 bg-forest-50" : "border-line bg-paper text-muted hover:text-ink"}`}
              >
                {s.label}
              </Link>
            ))}
          </div>
        )}

        {mode === "list" && (
          <form action="/journal" className="ml-auto flex flex-wrap items-center gap-2">
            {view !== "mine" && <input type="hidden" name="show" value={view} />}
            {tag && <input type="hidden" name="tag" value={tag} />}
            <input
              name="q"
              defaultValue={q}
              placeholder="Search words…"
              aria-label="Search entries"
              className="h-9 w-48 rounded-lg border border-line bg-paper px-3 text-sm outline-none focus:border-forest-600"
            />
            <input
              type="month"
              name="month"
              defaultValue={month}
              aria-label="Month"
              className="h-9 rounded-lg border border-line bg-paper px-2 text-sm text-muted outline-none focus:border-forest-600"
            />
            <button type="submit" className="h-9 rounded-full border border-line bg-paper px-4 text-sm hover:bg-wash">
              Search
            </button>
          </form>
        )}
      </div>

      {tags.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2 text-xs">
          {tags.map((t) => (
            <Link
              key={t}
              href={href({ tag: tag === t ? "" : t })}
              className={`rounded-full px-2.5 py-1 ${tag === t ? "bg-forest-600 text-white" : "bg-paper text-muted hover:text-ink"}`}
            >
              #{t}
            </Link>
          ))}
        </div>
      )}

      {filtered && (
        <p className="mb-4 text-sm text-muted">
          {entries.length} {entries.length === 1 ? "entry" : "entries"} found
          {tag ? ` tagged #${tag}` : ""}
          {q ? ` containing “${q}”` : ""}
          {month ? ` in ${monthLabel(`${month}-15`)}` : ""}.{" "}
          <Link href={view === "mine" ? "/journal" : `/journal?show=${view}`} className="text-forest-700 hover:underline">
            Clear
          </Link>
        </p>
      )}

      {fromTeam.length > 0 && (
        <section className="mb-8 rounded-xl border border-line bg-forest-50/60 p-4">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h2 className="font-serif text-lg font-medium text-forest-800">Lately from the team</h2>
            <Link href="/journal?show=everyone" className="text-sm font-medium text-forest-700 hover:underline">
              Read everyone&apos;s
            </Link>
          </div>
          <ul className="grid gap-3 sm:grid-cols-3">
            {fromTeam.map((e) => (
              <li key={e.id}>
                <Link href={`/journal/${e.id}`} className="block h-full rounded-lg bg-paper p-3 hover:ring-1 hover:ring-forest-600">
                  <p className="truncate font-serif font-semibold">{e.title || "Untitled entry"}</p>
                  {e.preview && <p className="mt-0.5 line-clamp-2 text-sm text-muted">{e.preview}</p>}
                  <p className="mt-1 text-xs text-muted">
                    {e.owner?.name ?? "A teammate"}, {dayParts(e.entry_date).day} {monthLabel(e.entry_date).split(" ")[0]}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {mode === "sighting" && entries.length === 0 ? (
        <Card className="py-16 text-center">
          <p className="font-medium">No journal entries for this sighting yet.</p>
          {selected && (
            <Link href={`/journal/new?obs=${selected.id}`} className="mt-6 inline-block text-sm font-medium text-forest-700 hover:underline">
              Write one
            </Link>
          )}
        </Card>
      ) : entries.length === 0 ? (
        <Card className="py-16 text-center">
          {filtered ? (
            <p className="font-medium">No entries match.</p>
          ) : view === "private" ? (
            <p className="font-medium">No private entries from teammates.</p>
          ) : view === "everyone" ? (
            <>
              <p className="font-medium">Nothing here yet.</p>
              <p className="mt-2 text-sm text-muted">Your entries and the ones teammates share appear here.</p>
            </>
          ) : (
            <>
              <p className="font-medium">Your journal is empty.</p>
              <p className="mt-2 text-sm text-muted">Entries are private unless you choose to share them.</p>
              <Link href="/journal/new" className="mt-6 inline-block text-sm font-medium text-forest-700 hover:underline">
                Write the first entry
              </Link>
            </>
          )}
        </Card>
      ) : (
        <div className="space-y-10">
          {groups.map((g) => (
            <section key={g.month}>
              <h2 className="mb-3 font-serif text-xl font-medium text-ink">{g.month}</h2>
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-paper">
                {g.blocks.map((b) =>
                  b.sid && b.entries.length > 1 ? (
                    <li key={b.sid} className="flex gap-4 px-5 py-4">
                      {/* The sighting once, its entries under it; the photo opens the sighting's list of entries. */}
                      <Link href={`/journal?obs=${b.sid}`} aria-label={`All entries about ${nameOf(b)}`} className="shrink-0 self-start">
                        {thumbOf.get(b.sid) ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={thumbOf.get(b.sid)!} alt="" className="h-16 w-16 rounded-md object-cover sm:h-20 sm:w-20" />
                        ) : (
                          <span aria-hidden className="flex h-16 w-16 items-center justify-center rounded-md bg-wash text-2xl sm:h-20 sm:w-20">
                            🌿
                          </span>
                        )}
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link href={`/journal?obs=${b.sid}`} className="text-sm font-medium text-forest-700 hover:underline">
                          {nameOf(b)}: {b.entries.length} entries
                        </Link>
                        <ul className="mt-1 divide-y divide-line">
                          {b.entries.map((e) => (
                            <li key={e.id}>
                              <Link href={`/journal/${e.id}?sighting=${b.sid}`} className="group block py-2">
                                <span className="block font-serif text-lg font-semibold leading-snug group-hover:text-forest-700">
                                  {e.title || "Untitled entry"}
                                  {!e.is_shared && <span className="ml-2 align-middle text-[11px] font-normal text-muted">(private)</span>}
                                </span>
                                {e.preview && <span className="mt-0.5 line-clamp-1 block text-sm text-ink/80">{e.preview}</span>}
                                <span className="mt-0.5 block text-xs text-muted">
                                  {e.owner_id === member.id ? "You" : (e.owner?.name ?? "A teammate")},{" "}
                                  {formatWhen(`${e.entry_date}T12:00:00+05:30`, false)}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </li>
                  ) : (
                    b.entries.map(row)
                  ),
                )}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
