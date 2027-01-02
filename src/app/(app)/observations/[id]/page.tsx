import Link from "next/link";
import { Suspense } from "react";
import { EDIT_BUTTON } from "@/lib/action-styles";
import { notFound } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { getObservation, suggestionsFor, photoNotes } from "@/lib/observations";
import { formatWhen } from "@/lib/media";
import { monthOf, seasonOf, timeOfDayOf } from "@/lib/when";
import { StatusBadge } from "@/components/observation-card";
import { FamilyTree } from "@/components/family-tree";
import { fungusSizeText, isFungusKind, isPlantKind, sizeText } from "@/lib/detail-fields";
import { entriesForSighting, myRecentEntries } from "@/lib/journal";
import { linkEntry, unlinkEntry } from "../../journal/actions";
import { Gallery } from "./gallery";
import { DeleteButton } from "./delete-button";
import { SuggestForm } from "./suggest-form";
import { acceptSuggestion, deleteSuggestion, markSure } from "./actions";
import { ReviewBox } from "./review-box";
import { KindPicker } from "./kind-picker";
import { ReportButton } from "@/components/report-button";
import { AdminEditedNote } from "@/components/admin-edited-note";
import { creationsForSighting } from "@/lib/creations";
import { questionsForSighting } from "@/lib/curiosity";
import { statusLabel } from "@/lib/curiosity-topics";
import { kindInfo } from "@/lib/creation-kinds";
import { isReviewerRole } from "@/lib/id-status";
import { BackButton } from "@/components/back-button";

function MiniMap({ lat, lng }: { lat: number; lng: number }) {
  const d = 0.02;
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${lng - d},${lat - d},${lng + d},${lat + d}&layer=mapnik&marker=${lat},${lng}`;
  return (
    <div>
      <iframe title="Map" src={src} className="h-44 w-full rounded-xl border border-line" loading="lazy" />
      <a
        href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
        target="_blank"
        rel="noreferrer"
        className="mt-1 inline-block text-xs text-forest-700 hover:underline"
      >
        Open in Google Maps ↗
      </a>
    </div>
  );
}

const dateLabel = (d: string) =>
  new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export default async function ObservationPage({ params, searchParams }: PageProps<"/observations/[id]">) {
  const { id } = await params;
  const { saved, links } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  // Everything at once, rather than the sighting first and the rest after it.
  // The sighting itself first; the boxes around it (journal entries, Adda, Curiosity, name suggestions) each load on
  // their own and fill in as they arrive, so the photos and details never wait for the slowest of them.
  const [member, obs, notes] = await Promise.all([getCurrentMember(), getObservation(id), photoNotes(id)]);
  if (!obs) notFound();

  const plant = isPlantKind(obs.kind);
  const details = [
    ["Month", monthOf(obs.observed_at)],
    ["Time of day", timeOfDayOf(obs.observed_at)],
    ["Season", obs.season ?? seasonOf(obs.observed_at)],
    [plant || isFungusKind(obs.kind) ? "Growth stage" : "Life stage", obs.life_stage],
    ["Sex", obs.sex],
    ["Behaviour", obs.behaviour],
    ["Flowering and fruiting", obs.phenology?.join(", ")],
    ["Condition", obs.condition?.join(", ")],
    ["Size", sizeText(obs.height_m, obs.girth_cm)],
    ["Visitors", obs.visitors],
    ["Growing on", obs.substrate?.join(", ")],
    ["Growth form", obs.growth_form],
    ["Size", fungusSizeText(obs.cap_cm, obs.height_cm)],
    ["Host tree", obs.host],
    ["Texture and smell", obs.texture],
    ["Habitat", obs.habitat],
    ["Weather", obs.weather],
  ].filter(([, v]) => v);
  const mine = obs.observer_id === member.id;
  const admin = member.role === "admin";
  const calls = obs.media.filter((m) => m.media_type === "audio");
  const reviewer = isReviewerRole(member.role);
  const named = obs.species !== null;

  return (
    // minmax(0, …): the columns never grow past the screen, e.g. for a long journal title in the drop-down below.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <BackButton fallback="/" className="justify-self-start lg:col-span-2 -mb-4" />
      <div>
        {(obs.media.some((m) => m.media_type !== "audio") || calls.length === 0) && (
          <Gallery
            // Each photo or video with its own date (as set, else the camera's, else the sighting's) and caption.
            items={obs.media
              .filter((m) => m.media_type !== "audio")
              .map((m) => ({
                ...m,
                caption: notes.get(m.id)?.caption ?? undefined,
                date: formatWhen(notes.get(m.id)?.takenAt ?? obs.observed_at),
              }))}
            title={obs.title}
            credit={obs.observer?.name ?? undefined}
          />
        )}
        {calls.length > 0 && (
          <section className="mt-4 rounded-xl border border-line bg-paper p-4">
            <h2 className="mb-2 text-sm font-medium">🔊 {calls.length === 1 ? "Recording" : `Recordings (${calls.length})`}</h2>
            <ul className="space-y-2">
              {calls.map((c, i) => (
                <li key={c.id}>
                  {c.url ? (
                    <audio controls preload="none" src={c.url} className="w-full" aria-label={`Recording ${i + 1}`} />
                  ) : (
                    <p className="text-sm text-muted">This recording couldn&apos;t be loaded.</p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        <Suspense fallback={<div className="h-24 animate-pulse rounded-xl bg-wash" aria-hidden />}>
          <JournalSection obs={obs} member={member} links={typeof links === "string" ? links : undefined} />
        </Suspense>
      </div>

      <div className="space-y-5">
        {saved === "1" && mine && (
          <div className="rounded-xl border border-forest-600 bg-forest-50 p-4 text-sm">
            <p className="font-medium">Sighting saved.</p>
            <p className="mt-0.5 text-muted">Write what you saw as a journal entry: it shows right under the photos.</p>
            <div className="mt-3 flex flex-wrap items-center gap-4">
              <Link
                href={`/journal/new?obs=${obs.id}`}
                className="inline-flex h-9 items-center rounded-full bg-forest-600 px-4 font-medium text-white hover:bg-forest-700"
              >
                Write a journal entry
              </Link>
              <Link href={`/observations/${obs.id}`} className="text-muted hover:underline">
                Not now
              </Link>
            </div>
            <p className="mt-2 text-xs text-muted">Or add it to an entry you&apos;ve already written, under Journal entries.</p>
          </div>
        )}

        <div>
          <h1 className="font-serif text-[2rem] font-semibold leading-tight">{obs.title}</h1>
          {obs.species && <p className="font-serif text-lg italic text-muted">{obs.species.scientific_name}</p>}
          {obs.species?.hindi_name && <p className="text-sm text-muted">{obs.species.hindi_name}</p>}
          {obs.species && obs.species.rank !== "species" && (
            <p className="mt-1 text-sm text-muted">Named to {obs.species.rank}: the exact species isn&apos;t known yet.</p>
          )}
          {obs.species && <FamilyTree tree={obs.species.lineage ?? []} rank={obs.species.rank} />}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusBadge status={obs.id_status} rank={obs.species?.rank} />
            {obs.medicinal && <span className="specimen-tag bg-forest-50 text-forest-800 ring-1 ring-inset ring-forest-100">🌿 Medicinal</span>}
            {obs.heard_only && <span className="specimen-tag bg-wash text-forest-800 ring-1 ring-inset ring-line">🔊 Heard, not seen</span>}
            {obs.id_status === "verified" && (
              <span className="text-xs text-muted">
                Verified by {obs.verifier?.name ?? "a researcher"}
                {obs.verified_at ? `, ${dateLabel(obs.verified_at.slice(0, 10))}` : ""}
              </span>
            )}
            {mine && !reviewer && named && obs.id_status === "suggested" && (
              <form action={markSure}>
                <input type="hidden" name="id" value={obs.id} />
                <button type="submit" className="text-xs font-medium text-forest-700 hover:underline">
                  I&apos;m sure now: mark Self-confirmed
                </button>
              </form>
            )}
          </div>
        </div>

        <div className="space-y-1 text-sm">
          <p>{formatWhen(obs.observed_at)}</p>
          {obs.place_name && <p>{obs.place_name}</p>}
          {obs.count && obs.count > 1 && <p>{obs.count} seen</p>}
          <p className="text-muted">by {mine ? "you" : (obs.observer?.name ?? "a teammate")}</p>
          <AdminEditedNote at={obs.admin_edited_at} />
          {/* With the sighting's own details, so it's clear they act on the whole sighting. */}
          {(mine || admin) && (
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <Link href={`/observations/${obs.id}/edit`} className={EDIT_BUTTON}>
                <span aria-hidden className="mr-1">✎</span>Edit sighting
              </Link>
              <DeleteButton id={obs.id} />
            </div>
          )}
          {obs.hidden_at && (
            <p className="mt-2 rounded-lg bg-meadow-50 p-2.5 text-sm text-meadow-800">
              Hidden after several reports. Only {mine ? "you" : "its author"} and the admin can see it until the admin decides.
            </p>
          )}
          {!mine && (
            <div className="mt-1">
              <ReportButton targetType="observation" targetId={obs.id} />
            </div>
          )}
        </div>

        {obs.lat !== null && obs.lng !== null && <MiniMap lat={obs.lat} lng={obs.lng} />}

        {details.length > 0 && (
          <details className="rounded-xl border border-line bg-paper p-4 text-sm">
            <summary className="cursor-pointer font-medium">More details</summary>
            <dl className="mt-3 grid grid-cols-[7rem_1fr] gap-y-1">
              {details.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}

        <Suspense fallback={<div className="h-24 animate-pulse rounded-xl bg-wash" aria-hidden />}>
          <CreationsBox obs={obs} member={member} />
        </Suspense>

        <Suspense fallback={<div className="h-24 animate-pulse rounded-xl bg-wash" aria-hidden />}>
          <QuestionsBox obs={obs} member={member} />
        </Suspense>

        {reviewer && (
          <ReviewBox id={obs.id} status={obs.id_status} named={named}>
            {/* Moving a mis-filed sighting to the right tab; the owner and the admin do it through Edit sighting. */}
            {!mine && !admin && <KindPicker id={obs.id} kind={obs.kind} medicinal={obs.medicinal} />}
          </ReviewBox>
        )}

        <Suspense fallback={<div className="h-24 animate-pulse rounded-xl bg-wash" aria-hidden />}>
          <SuggestionsBox obs={obs} member={member} mine={mine} admin={admin} reviewer={reviewer} />
        </Suspense>

      </div>
    </div>
  );
}

type Obs = NonNullable<Awaited<ReturnType<typeof getObservation>>>;
type Member = Awaited<ReturnType<typeof getCurrentMember>>;

async function JournalSection({ obs, member, links }: { obs: Obs; member: Member; links?: string }) {
  const [entries, myEntries] = await Promise.all([entriesForSighting(obs.id), myRecentEntries(member.id)]);
  const linkable = myEntries.filter((e) => !entries.some((x) => x.id === e.id));
  const writeHref = `/journal/new?obs=${obs.id}`;
  const listHref = `/journal?obs=${obs.id}`;
  // The person who saw it first, then everyone else's, newest first.
  entries.sort((a, b) => Number(b.owner_id === obs.observer_id) - Number(a.owner_id === obs.observer_id));
  return (
    <>
        {/* What people saw and thought, written as journal entries by anyone on the team, right under the photos. */}
        <section className="mt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-serif text-xl font-medium">Journal entries</h2>
            {entries.length > 1 && (
              <Link href={listHref} className="text-sm text-forest-700 hover:underline">
                See all {entries.length}
              </Link>
            )}
          </div>
          {links === "failed" && (
            <p className="mt-2 rounded-lg border border-red-300 bg-red-50 p-2 text-sm text-red-800">
              That entry could not be linked. Please try again in a moment.
            </p>
          )}
          {entries.length === 0 ? (
            <p className="mt-1 text-sm text-muted">
              Nobody has written about this sighting yet. What did you see, and what did it make you think?
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-paper">
              {entries.map((e) => {
                const own = e.owner_id === member.id;
                return (
                  <li key={e.id} className="flex items-start gap-2 hover:bg-wash">
                    {/* The list of this sighting's entries first; pick one there to read it. */}
                    <Link href={listHref} className="min-w-0 flex-1 px-4 py-3">
                      <span className="block truncate font-serif text-lg font-semibold leading-snug">
                        {e.title || "Untitled entry"}
                      </span>
                      {e.preview && <span className="mt-0.5 line-clamp-2 block text-sm text-muted">{e.preview}</span>}
                      <span className="mt-1 block truncate text-xs text-muted">
                        {own ? "You" : (e.owner?.name ?? "A teammate")}, {dateLabel(e.entry_date)}
                        {own && !e.is_shared ? " (private)" : ""}
                      </span>
                    </Link>
                    {own && (
                      <form action={unlinkEntry} className="pr-2 pt-3">
                        <input type="hidden" name="entryId" value={e.id} />
                        <input type="hidden" name="observationId" value={obs.id} />
                        <button
                          type="submit"
                          title="Unlink this entry from the sighting"
                          aria-label={`Unlink ${e.title || "entry"}`}
                          className="rounded-full px-2 text-lg leading-none text-muted hover:text-ink"
                        >
                          ×
                        </button>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <Link
              href={writeHref}
              className="inline-flex h-9 items-center rounded-full bg-forest-600 px-4 font-medium text-white hover:bg-forest-700"
            >
              ✍️ Write a journal entry
            </Link>
          </div>
            {linkable.length > 0 && (
              <form action={linkEntry} className="mt-3 flex max-w-md items-center gap-2 text-sm">
                <input type="hidden" name="observationId" value={obs.id} />
                <select
                  name="entryId"
                  required
                  defaultValue=""
                  aria-label="Choose one of your journal entries"
                  className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-paper px-2 text-sm"
                >
                  <option value="" disabled>
                    Add to one of your entries…
                  </option>
                  {linkable.map((e) => (
                    <option key={e.id} value={e.id}>
                      {dateLabel(e.entry_date)} — {e.title || "Untitled entry"}
                    </option>
                  ))}
                </select>
                <button type="submit" className="h-9 shrink-0 rounded-full border border-line px-4 font-medium hover:bg-wash">
                  Add
                </button>
              </form>
            )}
        </section>
    </>
  );
}

async function CreationsBox({ obs, member }: { obs: Obs; member: Member }) {
  const creations = await creationsForSighting(obs.id);
  return (
        <section className="rounded-xl border border-forest-100 bg-forest-50 p-4 text-sm">
          {/* Named after its tab, so people know it belongs to the Adda. */}
          <h2 className="font-serif text-lg font-medium text-forest-800">Creative Adda</h2>
          {creations.length === 0 ? (
            <p className="mt-1 text-forest-800/80">
              Did this moment stay with you? Turn it into a painting, a story, a poem or a recording.
            </p>
          ) : (
            <>
              <p className="mt-1 text-forest-800/80">Inspired by this sighting:</p>
              <ul className="mt-2 space-y-2">
                {creations.map((c) => (
                  <li key={c.id}>
                    <Link href={`/adda/${c.id}`} className="block rounded-md bg-paper px-3 py-2 hover:ring-1 hover:ring-forest-600">
                      <span className="block font-serif font-semibold">{c.title}</span>
                      {c.translation_title && <span className="block font-serif text-sm text-ink/75">{c.translation_title}</span>}
                      <span className="block text-xs text-muted">
                        {kindInfo(c.kind).short} by {c.author_id === member.id ? "you" : (c.author?.name ?? "a teammate")}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          <Link
            href={`/adda/new?obs=${obs.id}`}
            className="mt-3 inline-flex h-9 items-center rounded-full bg-forest-600 px-4 text-sm font-medium text-white hover:bg-forest-700"
          >
            {creations.length === 0 ? "Make something from it" : "Add your own creation"}
          </Link>
        </section>
  );
}

async function QuestionsBox({ obs, member }: { obs: Obs; member: Member }) {
  const questions = await questionsForSighting(obs.id);
  return (
        <section className="rounded-xl border border-meadow-100 bg-meadow-50 p-4 text-sm">
          {questions.length === 0 ? (
            <>
              <p className="font-serif text-lg font-medium text-meadow-800">Did it make you wonder?</p>
              <p className="mt-1 text-meadow-800/90">Ask the team. Someone may know, or you can find out together in Curiosity.</p>
            </>
          ) : (
            <>
              <h2 className="font-serif text-lg font-medium text-meadow-800">In Curiosity</h2>
              <ul className="mt-2 space-y-2">
                {questions.map((q) => {
                  const answer = q.role.answers[0];
                  // Straight to the answer that uses it, when that's how it's part of the question.
                  const href = !q.role.attached && answer ? `/curiosity/${q.id}#answer-${answer.id}` : `/curiosity/${q.id}`;
                  const whose = (a: { author: string | null; authorId: string }) => (a.authorId === member.id ? "your" : `${a.author ?? "a teammate"}'s`);
                  const how = [
                    q.role.attached ? "Attached to this question" : null,
                    q.role.answers.length ? `Evidence in ${[...new Set(q.role.answers.map(whose))].join(" and ")} answer${q.role.answers.length > 1 ? "s" : ""}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <li key={q.id}>
                      <Link href={href} className="block rounded-md bg-paper px-3 py-2 hover:ring-1 hover:ring-meadow-600">
                        <span className="block font-serif font-semibold">{q.question}</span>
                        <span className="block text-xs text-meadow-800">{how}</span>
                        <span className="block text-xs text-muted">
                          {statusLabel(q.status)}
                          {q.explorationCount ? `, ${q.explorationCount} answer${q.explorationCount > 1 ? "s" : ""}` : ""}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          <Link
            href={`/curiosity/new?obs=${obs.id}`}
            className="mt-3 inline-flex h-9 items-center rounded-full border border-meadow-600 bg-paper px-4 text-sm font-medium text-meadow-800 hover:bg-meadow-50"
          >
            This made me wonder…
          </Link>
        </section>
  );
}

async function SuggestionsBox({
  obs,
  member,
  mine,
  admin,
  reviewer,
}: {
  obs: Obs;
  member: Member;
  mine: boolean;
  admin: boolean;
  reviewer: boolean;
}) {
  const suggestions = await suggestionsFor(obs.id);
  return (
    <>
        {/* Once a researcher has verified the name there is nothing left to suggest; Undo verification reopens it. */}
        {obs.id_status !== "verified" && (
          <section className="rounded-xl border border-line bg-paper p-4 text-sm">
            <h2 className="font-medium">Name suggestions</h2>
            {suggestions.length === 0 && (
              <p className="mt-1 text-muted">
                {mine
                  ? "No suggestions yet. Not sure what it is? Suggest a name and a researcher can check it."
                  : "No suggestions yet. Know what it is? Suggest a name."}
              </p>
            )}
            {suggestions.length > 0 && (
              <ul className="mt-2 divide-y divide-line">
                {suggestions.map((sg) => {
                  const current = sg.species?.id === obs.species?.id;
                  const theirs = sg.member_id === member.id;
                  return (
                    <li key={sg.id} className="py-2">
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">
                            {sg.species?.common_name ?? sg.species?.scientific_name ?? "Unknown species"}
                            {current && <span className="ml-2 text-xs font-medium text-forest-700">✓ Current name</span>}
                          </p>
                          {sg.species?.common_name && <p className="font-serif text-sm italic text-muted">{sg.species.scientific_name}</p>}
                          {sg.comment && <p className="mt-0.5">&ldquo;{sg.comment}&rdquo;</p>}
                          <p className="mt-0.5 text-xs text-muted">
                            Suggested by {theirs ? "you" : (sg.member?.name ?? "a teammate")}, {dateLabel(sg.created_at.slice(0, 10))}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          {reviewer && !(current && obs.id_status === "verified") && (
                            <form action={acceptSuggestion}>
                              <input type="hidden" name="id" value={sg.id} />
                              <input type="hidden" name="mode" value="verify" />
                              <button
                                type="submit"
                                className="h-8 rounded-full bg-forest-600 px-3 text-xs font-medium text-white hover:bg-forest-700"
                              >
                                Accept &amp; verify
                              </button>
                            </form>
                          )}
                          {mine && !reviewer && !current && (
                            <>
                              <form action={acceptSuggestion}>
                                <input type="hidden" name="id" value={sg.id} />
                                <input type="hidden" name="mode" value="sure" />
                                <button
                                  type="submit"
                                  title="Use this name; you're sure (Self-confirmed)"
                                  className="h-8 rounded-full bg-forest-600 px-3 text-xs font-medium text-white hover:bg-forest-700"
                                >
                                  Accept, I&apos;m sure
                                </button>
                              </form>
                              <form action={acceptSuggestion}>
                                <input type="hidden" name="id" value={sg.id} />
                                <input type="hidden" name="mode" value="named" />
                                <button
                                  type="submit"
                                  title="Use this name, but let a researcher check it (Named)"
                                  className="text-xs font-medium text-forest-700 hover:underline"
                                >
                                  Accept, not sure
                                </button>
                              </form>
                            </>
                          )}
                          {(theirs || admin) && (
                            <form action={deleteSuggestion}>
                              <input type="hidden" name="id" value={sg.id} />
                              <input type="hidden" name="observationId" value={obs.id} />
                              <button type="submit" className="text-xs text-muted hover:text-red-700 hover:underline">
                                {theirs ? "Withdraw" : "Delete"}
                              </button>
                            </form>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="mt-3 border-t border-line pt-3">
              <SuggestForm observationId={obs.id} own={mine} />
            </div>
          </section>
        )}
    </>
  );
}
