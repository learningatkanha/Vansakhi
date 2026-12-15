import Link from "next/link";
import { EDIT_BUTTON, NEW_BUTTON } from "@/lib/action-styles";
import { AdminEditedNote } from "@/components/admin-edited-note";
import { notFound } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { inspiringSightings, type InspiringSighting } from "@/lib/creations";
import { getQuestion, type Exploration } from "@/lib/curiosity";
import { getObservations, type Observation } from "@/lib/observations";
import { statusLabel, topicLabel } from "@/lib/curiosity-topics";
import { isReviewerRole } from "@/lib/id-status";
import type { DaySighting } from "@/lib/journal";
import { formatWhen } from "@/lib/media";
import { DeleteQuestionButton } from "../delete-question";
import { ExplorationForm } from "../exploration-form";
import { ExplorationItem, type ShownItem } from "../exploration-item";
import { ReportButton } from "@/components/report-button";
import { StatusTag } from "../status-tag";

const asDay = (s: InspiringSighting, me: string): DaySighting => ({
  id: s.id,
  title: s.title,
  when: formatWhen(s.observed_at, false),
  thumb: s.thumb,
  place: null,
  by: s.observer_id === me ? null : (s.observer_name ?? "a teammate"),
});

/**
 * What an answer shows, in the order it was arranged: its own files, and each attached sighting's photos, videos
 * and sound, captioned with what it shows and linked back to the sighting (with that observer's © mark).
 */
function shownFor(e: Exploration, evidence: Map<string, Observation>): ShownItem[] {
  const groups: { order: number; items: ShownItem[] }[] = [
    ...e.files.map((f) => ({ order: f.position, items: [{ file_key: f.file_key, media_type: f.media_type, url: f.url, thumb: f.thumb, caption: f.caption }] })),
    ...e.sightingLinks.flatMap((l) => {
      const obs = evidence.get(l.id);
      if (!obs) return [];
      const link = { href: `/observations/${obs.id}`, label: `From the sighting: ${obs.title}` };
      const caption = l.caption ?? "";
      const media = obs.media.filter((m) => m.media_type === "photo" || m.media_type === "video" || m.media_type === "audio");
      const items: ShownItem[] = media.length
        ? media.map((m) => ({
            file_key: `${l.id}:${m.file_key}`,
            media_type: m.media_type as ShownItem["media_type"],
            url: m.url,
            thumb: m.thumb,
            caption,
            credit: obs.observer?.name ?? undefined,
            link,
          }))
        : [{ file_key: `${l.id}:none`, media_type: "none", url: null, thumb: null, caption, link }];
      return [{ order: l.position, items }];
    }),
  ];
  return groups.sort((a, b) => a.order - b.order).flatMap((g) => g.items);
}

/** A question as an encyclopedia entry: the question, the sightings, and the explorations ("Best so far" first). */
export default async function QuestionPage({ params }: PageProps<"/curiosity/[id]">) {
  const member = await getCurrentMember();
  const { id } = await params;
  const found = await getQuestion(id);
  if (!found) notFound();
  const { question: q, explorations } = found;
  const evidenceIds = [...new Set(explorations.flatMap((e) => e.sightingIds))];
  // Sightings attached to answers, with all their photos, videos and sound, to show inside those answers.
  const [sightings, evidence] = await Promise.all([inspiringSightings([...new Set([...q.sightingIds, ...evidenceIds])]), getObservations(evidenceIds)]);
  const byId = new Map(sightings.map((s) => [s.id, s]));
  // The top lists every sighting in this curiosity: attached ones first, then those used in answers (each once),
  // with the answers that use it.
  const inAnswers = new Map<string, { id: string; who: string }[]>();
  for (const e of explorations) {
    for (const sid of e.sightingIds) {
      const who = e.author_id === member.id ? "your" : `${e.author?.name ?? "a teammate"}'s`;
      inAnswers.set(sid, [...(inAnswers.get(sid) ?? []), { id: e.id, who }]);
    }
  }
  const raisedBy = [...new Set([...q.sightingIds, ...evidenceIds])].flatMap((s) => byId.get(s) ?? []);
  const mine = q.asker_id === member.id;
  const admin = member.role === "admin";
  const reviewer = isReviewerRole(member.role);
  const nameOf = (authorId: string, name: string | null | undefined) => (authorId === member.id ? "you" : (name ?? "a teammate"));

  return (
    <article className="mx-auto max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/curiosity" className="text-sm text-muted hover:text-ink">
          ← Curiosity
        </Link>
        {/* Another question about the same sightings starts with them already attached (they can be removed). */}
        <Link
          href={q.sightingIds.length ? `/curiosity/new?${q.sightingIds.map((s) => `obs=${s}`).join("&")}` : "/curiosity/new"}
          className={NEW_BUTTON}
        >
          + Ask a question
        </Link>
      </div>
      <header className="mt-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusTag status={q.status} />
          {q.topics.map((t) => (
            <Link key={t} href={`/curiosity?topic=${t}`} className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted hover:text-ink">
              {topicLabel(t)}
            </Link>
          ))}
        </div>
        <h1 className="mt-3 font-serif text-[2.1rem] font-semibold leading-tight">{q.question}</h1>
        <p className="mt-1 text-muted">
          Asked by {nameOf(q.asker_id, q.asker?.name)}, {formatWhen(q.created_at, false)}
        </p>
        <AdminEditedNote at={q.admin_edited_at} />
        {(mine || admin) && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <Link href={`/curiosity/${q.id}/edit`} className={EDIT_BUTTON}>
              <span aria-hidden className="mr-1">✎</span>Edit question
            </Link>
            <DeleteQuestionButton id={q.id} />
          </div>
        )}
        {!mine && (
          <div className="mt-1">
            <ReportButton targetType="question" targetId={q.id} />
          </div>
        )}
        {q.details && <p className="mt-4 whitespace-pre-line text-[17px] leading-relaxed">{q.details}</p>}
      </header>

      {raisedBy.length > 0 && <h2 className="mt-6 text-sm font-medium">Sightings</h2>}
      {raisedBy.length > 0 && (
        <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {raisedBy.map((s) => (
            <li key={s.id}>
              <Link href={`/observations/${s.id}`} className="block overflow-hidden rounded-md border border-line bg-paper hover:border-forest-600">
                {s.thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.thumb} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
                ) : (
                  <div className="aspect-[4/3] bg-wash" />
                )}
                <span className="block px-2.5 py-2">
                  <span className="block truncate font-serif font-semibold">{s.title}</span>
                  <span className="block text-xs text-muted">
                    {s.observer_id === member.id ? "Your sighting" : `${s.observer_name ?? "A teammate"}'s sighting`}
                  </span>
                </span>
              </Link>
              {inAnswers.has(s.id) && (
                <a href={`#answer-${inAnswers.get(s.id)![0].id}`} className="mt-1 inline-block text-xs text-forest-700 hover:underline">
                  In {[...new Set(inAnswers.get(s.id)!.map((a) => a.who))].join(" and ")} answer{inAnswers.get(s.id)!.length > 1 ? "s" : ""} ↓
                </a>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* The research trail */}
      <section className="mt-10">
        <h2 className="font-serif text-xl font-medium">
          Answers{explorations.length ? <span className="ml-2 text-base text-muted">{explorations.length}</span> : null}
        </h2>
        {explorations.length === 0 && <p className="mt-1 text-muted">Nobody has answered this yet. Be the first: a hunch is welcome.</p>}
        {explorations.length > 1 && !q.pinned_exploration_id && reviewer && (
          <p className="mt-1 text-sm text-muted">Researchers: pin the most helpful answer as &ldquo;Best so far&rdquo; so it shows first.</p>
        )}
        <div className="mt-4 space-y-4">
          {explorations.map((e) => (
            <ExplorationItem
              key={e.id}
              questionId={q.id}
              e={{
                id: e.id,
                body: e.body,
                sources: e.sources,
                confidence: e.confidence,
                byLine: `${nameOf(e.author_id, e.author?.name).replace(/^you$/, "You")}, ${formatWhen(e.created_at, false)}`,
                mine: e.author_id === member.id,
                canEdit: e.author_id === member.id || admin,
                adminEdited: e.admin_edited_at ? formatWhen(e.admin_edited_at, false) : null,
                canDelete: e.author_id === member.id || admin,
                pinned: e.id === q.pinned_exploration_id,
                canPin: reviewer,
                evidence: e.sightingLinks.flatMap((l) =>
                  byId.get(l.id) ? [{ ...asDay(byId.get(l.id)!, member.id), caption: l.caption, position: l.position }] : [],
                ),
                files: e.files.map((f) => ({ id: f.id, file_key: f.file_key, media_type: f.media_type, url: f.url, thumb: f.thumb, caption: f.caption, position: f.position })),
                shown: shownFor(e, evidence),
                author: e.author?.name ?? "",
              }}
            />
          ))}
        </div>
        <div className="mt-6 rounded-xl border border-line bg-wash p-4 sm:p-5">
          <h3 className="mb-3 font-serif text-lg font-medium">Add your answer</h3>
          <ExplorationForm questionId={q.id} />
        </div>
      </section>

      <p className="sr-only">Status: {statusLabel(q.status)}</p>
    </article>
  );
}
