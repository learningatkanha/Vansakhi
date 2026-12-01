import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { inspiringSightings, type InspiringSighting } from "@/lib/creations";
import { getQuestion } from "@/lib/curiosity";
import { statusLabel, topicLabel } from "@/lib/curiosity-topics";
import { isReviewerRole } from "@/lib/id-status";
import type { DaySighting } from "@/lib/journal";
import { formatWhen } from "@/lib/media";
import { setChecked } from "../actions";
import { DeleteQuestionButton } from "../delete-question";
import { ExplorationForm } from "../exploration-form";
import { ExplorationItem } from "../exploration-item";
import { SummaryForm } from "../summary-form";
import { ReportButton } from "@/components/report-button";
import { StatusTag } from "../status-tag";

const asDay = (s: InspiringSighting, me: string): DaySighting => ({
  id: s.id,
  title: s.title,
  when: formatWhen(s.observed_at, false),
  thumb: s.photo,
  place: null,
  by: s.observer_id === me ? null : (s.observer_name ?? "a teammate"),
});

/** A question as an encyclopedia entry: the question, the answer on top, the sightings, and the research trail. */
export default async function QuestionPage({ params }: PageProps<"/curiosity/[id]">) {
  const member = await getCurrentMember();
  const { id } = await params;
  const found = await getQuestion(id);
  if (!found) notFound();
  const { question: q, explorations, versions } = found;
  const sightings = await inspiringSightings([...new Set([...q.sightingIds, ...explorations.flatMap((e) => e.sightingIds)])]);
  const byId = new Map(sightings.map((s) => [s.id, s]));
  const raisedBy = q.sightingIds.flatMap((s) => byId.get(s) ?? []);
  const mine = q.asker_id === member.id;
  const admin = member.role === "admin";
  const reviewer = isReviewerRole(member.role);
  const nameOf = (authorId: string, name: string | null | undefined) => (authorId === member.id ? "you" : (name ?? "a teammate"));

  return (
    <article className="mx-auto max-w-3xl">
      <Link href="/curiosity" className="text-sm text-muted hover:text-ink">
        ← Curiosity
      </Link>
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
        {!mine && (
          <div className="mt-1">
            <ReportButton targetType="question" targetId={q.id} />
          </div>
        )}
        {q.details && <p className="mt-4 whitespace-pre-line text-[17px] leading-relaxed">{q.details}</p>}
      </header>

      {raisedBy.length > 0 && (
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {raisedBy.map((s) => (
            <li key={s.id}>
              <Link href={`/observations/${s.id}`} className="block overflow-hidden rounded-md border border-line bg-paper hover:border-forest-600">
                {s.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.photo} alt="" className="aspect-[4/3] w-full object-cover" />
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
            </li>
          ))}
        </ul>
      )}

      {/* The answer */}
      <section className={`mt-8 rounded-xl border p-5 sm:p-6 ${q.summary ? "border-forest-600 bg-paper" : "border-dashed border-line bg-paper"}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-xl font-medium">The answer so far</h2>
          {q.checked_at && (
            <span className="specimen-tag bg-forest-600 text-white">Checked by {q.checker?.name ?? "a researcher"}</span>
          )}
        </div>
        {q.summary ? (
          <>
            <div className="mt-3 whitespace-pre-line font-serif text-[18px] leading-[1.8]">{q.summary}</div>
            <p className="mt-3 text-xs text-muted">
              Last written by {q.summarizer?.name ?? "a teammate"}
              {q.summary_at ? `, ${formatWhen(q.summary_at, false)}` : ""}.{" "}
              {versions > 1 && (
                <Link href={`/curiosity/${q.id}/history`} className="text-forest-700 hover:underline">
                  See all {versions} versions
                </Link>
              )}
            </p>
          </>
        ) : (
          <p className="mt-2 text-muted">
            No answer yet. When the explorations below point somewhere, anyone can write a short answer here.
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <SummaryForm id={q.id} current={q.summary} />
          {reviewer && q.summary && (
            <form action={setChecked}>
              <input type="hidden" name="id" value={q.id} />
              <input type="hidden" name="checked" value={q.checked_at ? "0" : "1"} />
              <button type="submit" className="text-sm font-medium text-forest-700 hover:underline">
                {q.checked_at ? "Take back the check" : "✓ Mark as checked by a researcher"}
              </button>
            </form>
          )}
        </div>
      </section>

      {/* The research trail */}
      <section className="mt-10">
        <h2 className="font-serif text-xl font-medium">
          Explorations{explorations.length ? <span className="ml-2 text-base text-muted">{explorations.length}</span> : null}
        </h2>
        {explorations.length === 0 && <p className="mt-1 text-muted">Nobody has explored this yet. Be the first: a hunch is welcome.</p>}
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
                canDelete: e.author_id === member.id || admin,
                evidence: e.sightingIds.flatMap((s) => (byId.get(s) ? [asDay(byId.get(s)!, member.id)] : [])),
              }}
            />
          ))}
        </div>
        <div className="mt-6 rounded-xl border border-line bg-wash p-4 sm:p-5">
          <h3 className="mb-3 font-serif text-lg font-medium">Add your exploration</h3>
          <ExplorationForm questionId={q.id} />
        </div>
      </section>

      {(mine || admin) && (
        <div className="mt-10 flex items-center gap-4 border-t border-line pt-6 text-sm">
          {mine && (
            <Link href={`/curiosity/${q.id}/edit`} className="font-medium text-forest-700 hover:underline">
              Edit question
            </Link>
          )}
          <div className="ml-auto">
            <DeleteQuestionButton id={q.id} />
          </div>
        </div>
      )}
      <p className="sr-only">Status: {statusLabel(q.status)}</p>
    </article>
  );
}
