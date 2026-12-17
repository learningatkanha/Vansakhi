import { Card, Label, PageHeader } from "@/components/ui";
import { getCurrentMember } from "@/lib/auth";
import { formatWhen } from "@/lib/media";
import {
  categoryCounts,
  listObservations,
  myRecentSightings,
} from "@/lib/observations";
import { ObservationCard } from "@/components/observation-card";
import { creationsBySighting } from "@/lib/creations";
import { questionCountsBySighting } from "@/lib/curiosity";
import { BATCH, ShowMore, SightingFilters, readFilters, readMore } from "@/components/sighting-filters";
import { ExploreSpecies } from "./explore-species";
import { SearchResults } from "./search-results";
import { SearchBar } from "@/components/search-bar";
import { readRange, todayIST } from "@/lib/date-range";
import { isReviewerRole } from "@/lib/id-status";

export default async function ExplorePage({
  searchParams,
}: PageProps<"/explore">) {
  const member = await getCurrentMember();
  const sp = await searchParams;
  const today = todayIST();
  const range = readRange(sp, today);
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";

  // Searching (words and/or dates): one set of results across sightings, questions, creations and journal.
  if (q || range) {
    return (
      <>
        <PageHeader title="Explore" />
        <SearchBar action="/explore" q={q} range={range} today={today} placeholder="Search sightings, questions, creations and journal entries" />
        <SearchResults member={member} q={q} range={range} tab={typeof sp.in === "string" ? sp.in : undefined} />
      </>
    );
  }

  const { type, show } = readFilters(sp);
  const more = readMore(sp);
  const base = {
    needsId: show === "needs-id",
    observerId: show === "mine" ? member.id : undefined,
  };
  const [mine, observations, counts] = await Promise.all([
    myRecentSightings(member.id),
    listObservations(
      { ...base, category: type === "all" ? undefined : type },
      BATCH * more,
    ),
    categoryCounts(base),
  ]);
  const [inspired, wondered] = await Promise.all([
    creationsBySighting(observations.map((o) => o.id)),
    questionCountsBySighting(observations.map((o) => o.id)),
  ]);
  const sightings = mine.map((s) => ({
    id: s.id,
    title: s.title,
    dateLabel: formatWhen(s.observedAt, false),
    place: s.place,
    named: s.named,
  }));

  return (
    <>
      <PageHeader title="Explore" />
      <SearchBar action="/explore" q="" range={null} today={today} placeholder="Search sightings, questions, creations and journal entries" />
      <Card className="mb-8 max-w-xl">
        <Label htmlFor="species">Look up any species</Label>
        <ExploreSpecies
          sightings={sightings}
          reviewer={isReviewerRole(member.role)}
        />
        <p className="mt-3 text-xs text-muted">
          Suggestions come from iNaturalist, with species recorded in India
          listed first.
        </p>
      </Card>

      <h2 className="mb-4 font-serif text-2xl font-medium">The team&apos;s sightings</h2>
      <SightingFilters
        basePath="/explore"
        type={type}
        show={show}
        counts={counts}
      >
        {observations.length === 0 ? (
          <Card className="py-12 text-center">
            <p className="font-medium">Nothing here yet.</p>
            <p className="mt-2 text-sm text-muted">
              Try another tab, or Everyone.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {observations.map((obs) => (
              <ObservationCard key={obs.id} obs={obs} me={member.id} creations={inspired.get(obs.id)} questions={wondered.get(obs.id)} />
            ))}
          </div>
        )}
        <ShowMore basePath="/explore" type={type} show={show} more={more} shown={observations.length} total={counts[type]} />
      </SightingFilters>
      <p className="mt-8 text-sm text-muted">
        Coming later: a map view, a list view, and filters by date, place or
        person.
      </p>
    </>
  );
}
