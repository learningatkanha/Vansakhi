import Link from "next/link";
import { FolderTabs } from "@/components/folder-tabs";
import { Card, PageHeader } from "@/components/ui";
import { inspiringSightings } from "@/lib/creations";
import { listQuestions, questionCounts } from "@/lib/curiosity";
import { STATUSES, TOPICS, isTopic, topicLabel, type QuestionStatus } from "@/lib/curiosity-topics";
import { formatWhen } from "@/lib/media";
import { StatusTag } from "./status-tag";

/** Curiosity: the team's questions and what we've found, searchable by everyone. */
export default async function CuriosityPage({ searchParams }: PageProps<"/curiosity">) {
  const sp = await searchParams;
  const status = STATUSES.find((s) => s.key === sp.show)?.key as QuestionStatus | undefined;
  const topic = isTopic(sp.topic) ? sp.topic : undefined;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  const [questions, counts] = await Promise.all([listQuestions({ status, topic, q }), questionCounts()]);
  const sightings = await inspiringSightings([...new Set(questions.map((x) => x.sightingIds[0]).filter(Boolean))]);
  const photoOf = new Map(sightings.map((s) => [s.id, s.photo]));

  const href = (o: { show?: string; topic?: string; q?: string }) => {
    const p = new URLSearchParams();
    const next = { show: status, topic, q, ...o };
    if (next.show) p.set("show", next.show);
    if (next.topic) p.set("topic", next.topic);
    if (next.q) p.set("q", next.q);
    const s = p.toString();
    return s ? `/curiosity?${s}` : "/curiosity";
  };

  return (
    <>
      <PageHeader title="Curiosity">
        <Link href="/curiosity/new" className="inline-flex h-10 items-center rounded-full bg-forest-600 px-5 text-sm font-medium text-white hover:bg-forest-700">
          + Ask a question
        </Link>
      </PageHeader>
      <p className="-mt-3 mb-5 max-w-2xl font-serif text-lg italic text-muted">
        What our sightings made us wonder, and what we found out. Ask, explore, answer.
      </p>

      <form action="/curiosity" className="mb-5 flex max-w-2xl gap-2">
        {status && <input type="hidden" name="show" value={status} />}
        {topic && <input type="hidden" name="topic" value={topic} />}
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Search questions, answers and explorations"
          aria-label="Search Curiosity"
          className="h-11 flex-1 rounded-full border border-line bg-paper px-5 outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-100"
        />
        <button type="submit" className="h-11 rounded-full bg-ink px-5 text-sm font-medium text-paper hover:bg-forest-800">
          Search
        </button>
      </form>

      <div className="mb-5 flex flex-wrap gap-2 text-sm">
        <Link href={href({ topic: "" })} className={`rounded-full border px-3 py-1 ${!topic ? "border-forest-600 bg-forest-50 font-medium" : "border-line bg-paper text-muted hover:text-ink"}`}>
          All topics
        </Link>
        {TOPICS.map((t) => (
          <Link
            key={t.key}
            href={href({ topic: t.key })}
            className={`rounded-full border px-3 py-1 ${topic === t.key ? "border-forest-600 bg-forest-50 font-medium" : "border-line bg-paper text-muted hover:text-ink"}`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      <FolderTabs
        label="Question status"
        active={status ?? "all"}
        tabs={[{ key: "all", label: "All" }, ...STATUSES].map((t) => ({
          key: t.key,
          label: t.label,
          count: counts[t.key as keyof typeof counts],
          href: href({ show: t.key === "all" ? "" : t.key }),
        }))}
      >
        {q && (
          <p className="mb-4 text-sm text-muted">
            {questions.length} result{questions.length === 1 ? "" : "s"} for &ldquo;{q}&rdquo;.{" "}
            <Link href={href({ q: "" })} className="text-forest-700 hover:underline">
              Clear the search
            </Link>
          </p>
        )}
        {questions.length === 0 ? (
          <Card className="border-0 py-12 text-center">
            <p className="font-serif text-xl font-medium">{q || topic || status ? "Nothing matches yet" : "Ask the first question"}</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">
              Open any sighting and tap &ldquo;This made me wonder…&rdquo;, or ask one here.
            </p>
          </Card>
        ) : (
          <ul className="divide-y divide-line">
            {questions.map((x) => {
              const photo = x.sightingIds[0] ? photoOf.get(x.sightingIds[0]) : null;
              return (
                <li key={x.id}>
                  <Link href={`/curiosity/${x.id}`} className="group flex gap-4 py-4">
                    {photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={photo} alt="" className="h-16 w-16 shrink-0 rounded-md object-cover sm:h-20 sm:w-20" />
                    ) : (
                      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md bg-wash font-serif text-3xl text-muted sm:h-20 sm:w-20" aria-hidden>
                        ?
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <StatusTag status={x.status} />
                        {x.checked_at && <span className="text-xs text-forest-700">✓ Checked by a researcher</span>}
                      </span>
                      <span className="mt-1 block font-serif text-lg font-semibold leading-snug group-hover:text-forest-700">{x.question}</span>
                      {x.summary && <span className="mt-0.5 line-clamp-2 block text-sm text-ink/80">{x.summary}</span>}
                      <span className="mt-1 block text-xs text-muted">
                        {x.asker?.name ?? "A teammate"}, {formatWhen(x.created_at, false)}
                        {x.explorationCount ? `. ${x.explorationCount} exploration${x.explorationCount > 1 ? "s" : ""}` : ""}
                        {x.topics.length ? `. ${x.topics.map(topicLabel).join(", ")}` : ""}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </FolderTabs>
    </>
  );
}
