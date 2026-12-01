import Link from "next/link";
import { CreationCard } from "@/components/creation-card";
import { FolderTabs } from "@/components/folder-tabs";
import { ObservationCard } from "@/components/observation-card";
import { QuestionList } from "@/components/question-list";
import { Card } from "@/components/ui";
import type { Member } from "@/lib/auth";
import { creationsBySighting, inspiringSightings, listCreations } from "@/lib/creations";
import { listQuestions, questionCountsBySighting } from "@/lib/curiosity";
import { instants, prettyDay, rangeParams, type DayRange } from "@/lib/date-range";
import { listEntries } from "@/lib/journal";
import { listObservations, searchObservations } from "@/lib/observations";

const TABS = [
  { key: "sightings", label: "Sightings" },
  { key: "questions", label: "Questions" },
  { key: "creations", label: "Creations" },
  { key: "journal", label: "Journal" },
] as const;
type Tab = (typeof TABS)[number]["key"];

/**
 * One search across the team's sightings, Curiosity questions, Adda creations and journal entries,
 * by words and/or a date range. Each kind is a tab; the first tab with results opens.
 */
export async function SearchResults({ member, q, range, tab }: { member: Member; q: string; range: DayRange | null; tab?: string }) {
  const between = range ? instants(range) : undefined;
  const [sightings, questions, creations, entries] = await Promise.all([
    q ? searchObservations(q, 60, undefined, between) : listObservations({ between }, 60),
    listQuestions({ q, between }),
    listCreations("all", 60, { q, between }),
    listEntries({ scope: "all", memberId: member.id, isAdmin: member.role === "admin", q, from: range?.from, to: range?.to, spans: range?.spans }).catch(() => []),
  ]);
  const counts: Record<Tab, number> = { sightings: sightings.length, questions: questions.length, creations: creations.length, journal: entries.length };
  const active: Tab = (TABS.find((t) => t.key === tab)?.key ?? TABS.find((t) => counts[t.key] > 0)?.key ?? "sightings") as Tab;

  const href = (t: Tab) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    for (const [k, v] of Object.entries(rangeParams(range))) p.set(k, v);
    p.set("in", t);
    return `/explore?${p.toString()}`;
  };
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const what = [q && `“${q}”`, range?.label].filter(Boolean).join(", ");

  // Extra details for the cards on the open tab only.
  const [inspired, wondered] =
    active === "sightings"
      ? await Promise.all([creationsBySighting(sightings.map((o) => o.id)), questionCountsBySighting(sightings.map((o) => o.id))])
      : [new Map(), new Map()];
  const behind = active === "creations" ? await inspiringSightings([...new Set(creations.flatMap((c) => c.sightingIds))]) : [];
  const behindById = new Map(behind.map((s) => [s.id, s]));

  return (
    <>
      <p className="mb-4 text-sm text-muted">
        {total === 0 ? "Nothing found" : `${total} found`} for {what}.{" "}
        <Link href="/explore" className="text-forest-700 hover:underline">
          Back to browsing
        </Link>
      </p>
      <FolderTabs
        label="Kind of result"
        active={active}
        tabs={TABS.map((t) => ({ key: t.key, label: t.label, count: counts[t.key], href: href(t.key) }))}
      >
        {counts[active] === 0 ? (
          <Card className="border-0 py-12 text-center">
            <p className="font-serif text-xl font-medium">No {TABS.find((t) => t.key === active)!.label.toLowerCase()} match</p>
            <p className="mt-2 text-sm text-muted">Try other words, a wider date range, or another tab.</p>
          </Card>
        ) : active === "sightings" ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {sightings.map((obs) => (
              <ObservationCard key={obs.id} obs={obs} me={member.id} creations={inspired.get(obs.id)} questions={wondered.get(obs.id)} />
            ))}
          </div>
        ) : active === "questions" ? (
          <QuestionList questions={questions} />
        ) : active === "creations" ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {creations.map((c) => (
              <CreationCard key={c.id} c={c} me={member.id} inspiredBy={c.sightingIds.flatMap((id) => behindById.get(id) ?? [])} />
            ))}
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {entries.map((e) => (
              <li key={e.id}>
                <Link href={`/journal/${e.id}`} className="group block py-4">
                  <span className="block font-serif text-lg font-semibold leading-snug group-hover:text-forest-700">{e.title || "Untitled entry"}</span>
                  <span className="mt-0.5 block text-xs text-muted">
                    {prettyDay(e.entry_date)}
                    {e.place_name ? `, ${e.place_name}` : ""}, {e.owner_id === member.id ? "you" : (e.owner?.name ?? "a teammate")}
                    {e.owner_id === member.id && !e.is_shared ? " (private)" : ""}
                  </span>
                  {e.preview && <span className="mt-1 line-clamp-2 block text-sm text-ink/80">{e.preview}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </FolderTabs>
    </>
  );
}
