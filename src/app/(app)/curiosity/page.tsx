import Link from "next/link";
import { FolderTabs } from "@/components/folder-tabs";
import { Card, PageHeader } from "@/components/ui";
import { QuestionList } from "@/components/question-list";
import { SearchBar } from "@/components/search-bar";
import { instants, rangeParams, readRange, todayIST } from "@/lib/date-range";
import { listQuestions, questionCounts } from "@/lib/curiosity";
import { STATUSES, TOPICS, isTopic, type QuestionStatus } from "@/lib/curiosity-topics";

/** Curiosity: the team's questions and what we've found, searchable by everyone. */
export default async function CuriosityPage({ searchParams }: PageProps<"/curiosity">) {
  const sp = await searchParams;
  const status = STATUSES.find((s) => s.key === sp.show)?.key as QuestionStatus | undefined;
  const topic = isTopic(sp.topic) ? sp.topic : undefined;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  const today = todayIST();
  const range = readRange(sp, today);
  const [questions, counts] = await Promise.all([
    listQuestions({ status, topic, q, between: range ? instants(range) : undefined }),
    questionCounts(),
  ]);

  const href = (o: { show?: string; topic?: string; q?: string }) => {
    const p = new URLSearchParams();
    const next = { show: status, topic, q, ...o };
    if (next.show) p.set("show", next.show);
    if (next.topic) p.set("topic", next.topic);
    if (next.q) p.set("q", next.q);
    for (const [k, v] of Object.entries(rangeParams(range))) p.set(k, v);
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

      <SearchBar
        action="/curiosity"
        q={q}
        range={range}
        today={today}
        keep={{ show: status, topic }}
        placeholder="Search questions, answers and explorations"
      />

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
            <p className="font-serif text-xl font-medium">{q || topic || status || range ? "Nothing matches yet" : "Ask the first question"}</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">
              Open any sighting and tap &ldquo;This made me wonder…&rdquo;, or ask one here.
            </p>
          </Card>
        ) : (
          <QuestionList questions={questions} />
        )}
      </FolderTabs>
    </>
  );
}
