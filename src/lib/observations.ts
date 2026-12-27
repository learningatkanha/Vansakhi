import "server-only";
import { whereBetween, type Between } from "@/lib/date-range";
import { createClient } from "@/lib/supabase/server";
import { viewUrls } from "@/lib/media";
import { byNearness } from "@/lib/journal-doc";
import type { IdStatus } from "@/lib/id-status";
import type { TreeStep } from "@/lib/inat-taxa";
import { CATEGORIES, categoryOfSighting, kindLabel, kindsInSearch, type Category } from "@/lib/categories";

const FIELDS = `id, observer_id, observed_at, place_name, lat, lng, count, notes, life_stage, sex, behaviour, habitat, weather, phenology, condition, height_m, girth_cm, visitors, substrate, growth_form, cap_cm, height_cm, host, texture, season, id_status, species_guess, kind, medicinal, heard_only, hidden_at, admin_edited_at,
  species:species_id (id, gbif_key, inat_id, rank, lineage, common_name, scientific_name, hindi_name, group_name),
  observer:observer_id (name),
  verified_at, verifier:verified_by (name),
  observation_media (position, media:media_id (id, file_key, media_type, thumb_key))`;

type Row = {
  id: string;
  observer_id: string;
  observed_at: string;
  place_name: string | null;
  lat: number | null;
  lng: number | null;
  count: number | null;
  notes: string | null;
  life_stage: string | null;
  sex: string | null;
  behaviour: string | null;
  habitat: string | null;
  weather: string | null;
  season: string | null;
  phenology: string[] | null; // plants: in flower, in fruit…
  condition: string[] | null; // plants: browsed, lopped…
  height_m: number | null;
  girth_cm: number | null; // trees: girth at chest height
  visitors: string | null; // plants: bees on the flowers…
  substrate: string[] | null; // fungi: what it grows on
  growth_form: string | null; // fungi: cluster, bracket / shelf…
  cap_cm: number | null;
  height_cm: number | null;
  host: string | null; // fungi: the tree it grows on
  texture: string | null; // fungi: hard and woody, slimy; smell
  id_status: IdStatus;
  heard_only: boolean; // heard but not seen
  verified_at: string | null;
  verifier: { name: string | null } | null;
  species_guess: string | null; // the name as the person gave it (shown first); may sit alongside a species
  kind: string | null; // "What is it?" (mammals, birds, …)
  admin_edited_at: string | null; // set when the admin changed someone else's sighting
  medicinal: boolean; // a plant or tree with medicinal value (leaf mark)
  hidden_at: string | null; // hidden after 3 reports
  species: {
    id: number;
    gbif_key: number | null;
    inat_id: number | null;
    rank: string; // species, genus, tribe, subfamily or family
    lineage: TreeStep[]; // the family tree, class down
    common_name: string | null;
    scientific_name: string;
    hindi_name: string | null;
    group_name: string | null;
  } | null;
  observer: { name: string | null } | null;
  observation_media: { position: number; media: { id: string; file_key: string; media_type: string; thumb_key: string | null } | null }[];
};

export type Observation = Omit<Row, "observation_media"> & {
  title: string;
  media: { id: string; file_key: string; media_type: string; thumb_key: string | null; url: string | null; thumb: string | null }[];
};

/** A sighting's name: the person's own wording first, else the species' name, else its kind ("Unnamed fungus"). */
export function sightingTitle(
  species: { common_name: string | null; scientific_name: string } | null,
  ownName: string | null,
  kind?: string | null,
) {
  const own = ownName?.replace(/\?+$/, "").trim();
  const k = kindLabel(kind);
  return own || species?.common_name || species?.scientific_name || (k && k !== "Something else" ? `Unnamed ${k.toLowerCase()}` : "Unknown species");
}

async function withMedia(row: Row): Promise<Observation> {
  const ordered = [...row.observation_media].sort((a, b) => a.position - b.position).flatMap((om) => (om.media ? [om.media] : []));
  return { ...row, title: sightingTitle(row.species, row.species_guess, row.kind), media: await viewUrls(ordered) };
}

export async function listObservations(
  filter: {
    needsId?: boolean;
    status?: IdStatus;
    observerId?: string;
    between?: Between;
    ids?: string[];
    notVerified?: boolean;
    category?: Category;
  },
  limit = 48,
) {
  if (filter.ids && filter.ids.length === 0) return [];
  const supabase = await createClient();
  let query = supabase.from("observations").select(FIELDS).order("observed_at", { ascending: false }).limit(limit);
  // Tabs: by the sighting's kind ("What is it?"); "Not named yet" = no species and no name given.
  if (filter.category === "unnamed") query = query.is("species_id", null).or("species_guess.is.null,species_guess.eq.");
  else if (filter.category) query = query.eq("kind", filter.category);
  if (filter.needsId) query = query.eq("id_status", "needs_id");
  if (filter.status) query = query.eq("id_status", filter.status);
  if (filter.notVerified) query = query.neq("id_status", "verified");
  if (filter.observerId) query = query.eq("observer_id", filter.observerId);
  query = whereBetween(query, "observed_at", filter.between);
  if (filter.ids) query = query.in("id", filter.ids);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return Promise.all((data as unknown as Row[]).map(withMedia));
}

/** Words safe to put inside a PostgREST `or(...)` filter: letters, digits, spaces and a few name characters. */
export function cleanSearch(q: string) {
  return q.replace(/[^\p{L}\p{N}\s.'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

/**
 * Sightings from any day whose species name (English, scientific or Hindi), family tree, guess or place contains `q`,
 * or whose kind it names ("fungus", "birds", "snake" …)
 * (empty `q` = all). Your teammates' sightings are included (the database's privacy rules decide what you can see).
 * Newest first; or, given a `day`, that day's first and then the nearest days.
 */
export async function searchObservations(
  q: string,
  limit = 20,
  day?: { from: string; to: string },
  between?: Between,
) {
  const words = cleanSearch(q);
  const supabase = await createClient();
  let match: string | null = null;
  if (words) {
    const like = `%${words}%`;
    const { data: species } = await supabase
      .from("species")
      .select("id")
      // lineage_names holds the whole family tree, so "Nymphalidae" or "milkweed" finds everything inside it.
      .or(`common_name.ilike.${like},scientific_name.ilike.${like},hindi_name.ilike.${like},lineage_names.ilike.${like}`)
      .limit(500);
    const speciesIds = (species ?? []).map((s: { id: number }) => s.id);
    const conditions = [`species_guess.ilike.${like}`, `place_name.ilike.${like}`];
    if (speciesIds.length) conditions.push(`species_id.in.(${speciesIds.join(",")})`);
    const kinds = kindsInSearch(words);
    if (kinds.length) conditions.push(`kind.in.(${kinds.join(",")})`);
    if (/\bmedicinal\b/i.test(words)) conditions.push("medicinal.is.true");
    match = conditions.join(",");
  }
  const base = () => {
    let query = supabase.from("observations").select(FIELDS);
    query = whereBetween(query, "observed_at", between);
    return match ? query.or(match) : query;
  };
  const rows = async (query: ReturnType<typeof base>) => {
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data as unknown as Row[];
  };

  if (!day) return Promise.all((await rows(base().order("observed_at", { ascending: false }).limit(limit))).map(withMedia));

  // Up to `limit` on or before the day (going back) and up to `limit` after it (going forward), then the closest.
  const [before, after] = await Promise.all([
    rows(base().lt("observed_at", day.to).order("observed_at", { ascending: false }).limit(limit)),
    rows(base().gte("observed_at", day.to).order("observed_at", { ascending: true }).limit(limit)),
  ]);
  return Promise.all(byNearness([...before, ...after], day).slice(0, limit).map(withMedia));
}

export async function getObservation(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("observations").select(FIELDS).eq("id", id).maybeSingle();
  return data ? withMedia(data as unknown as Row) : null;
}

/** Several sightings by id, each with all its photos, videos and sound (for evidence in Curiosity answers). */
export async function getObservations(ids: string[]): Promise<Map<string, Observation>> {
  const wanted = [...new Set(ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 200);
  if (wanted.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase.from("observations").select(FIELDS).in("id", wanted);
  if (error) console.error("get sightings:", error.message);
  const rows = await Promise.all(((data ?? []) as unknown as Row[]).map(withMedia));
  return new Map(rows.map((o) => [o.id, o]));
}

/** Your own recent sightings, light (no photos), for pick-lists. Unnamed ones first. */
export async function myRecentSightings(memberId: string, limit = 40) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("observations")
    .select("id, observed_at, place_name, species_guess, species:species_id (common_name, scientific_name)")
    .eq("observer_id", memberId)
    .order("observed_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  type R = { id: string; observed_at: string; place_name: string | null; species_guess: string | null; species: { common_name: string | null; scientific_name: string } | null };
  const rows = (data as unknown as R[]).map((r) => ({
    id: r.id,
    observedAt: r.observed_at,
    place: r.place_name,
    named: !!r.species,
    title: sightingTitle(r.species, r.species_guess),
  }));
  return [...rows.filter((r) => !r.named), ...rows.filter((r) => r.named)];
}

export type RecentSighting = Awaited<ReturnType<typeof myRecentSightings>>[number];

export { STATUS_LABEL } from "@/lib/id-status";

export type Suggestion = {
  id: number;
  member_id: string;
  comment: string | null;
  created_at: string;
  species: { id: number; common_name: string | null; scientific_name: string; hindi_name: string | null } | null;
  member: { name: string | null } | null;
};

/** Names suggested for a sighting (by anyone, the owner included), oldest first. */
export async function suggestionsFor(observationId: string): Promise<Suggestion[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("identifications")
    .select("id, member_id, comment, created_at, species:species_id (id, common_name, scientific_name, hindi_name), member:member_id (name)")
    .eq("observation_id", observationId)
    .eq("source", "suggestion")
    .order("created_at", { ascending: true });
  if (error) {
    console.error("suggestions:", error.message);
    return [];
  }
  return data as unknown as Suggestion[];
}

/** Sightings with at least one name suggestion. */
async function idsWithSuggestions(): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("identifications").select("observation_id").eq("source", "suggestion").limit(2000);
  return [...new Set((data ?? []).map((r: { observation_id: string }) => r.observation_id))];
}

export type ReviewTab = "needs-id" | "named" | "suggestions";

/** The researchers' Review page: sightings waiting for an expert eye (Self-confirmed and Verified ones aren't listed). */
export async function reviewList(tab: ReviewTab, limit = 60) {
  if (tab === "needs-id") return listObservations({ status: "needs_id" }, limit);
  if (tab === "named") return listObservations({ status: "suggested" }, limit);
  return listObservations({ ids: await idsWithSuggestions(), notVerified: true }, limit);
}

/** How many sightings wait in each Review tab. */
export async function reviewCounts(): Promise<Record<ReviewTab, number>> {
  const supabase = await createClient();
  const count = async (status: IdStatus) => {
    const { count: n } = await supabase.from("observations").select("id", { count: "exact", head: true }).eq("id_status", status);
    return n ?? 0;
  };
  const suggestionsWaiting = async () => {
    const ids = await idsWithSuggestions();
    if (!ids.length) return 0;
    const r = await supabase.from("observations").select("id", { count: "exact", head: true }).in("id", ids.slice(0, 500)).neq("id_status", "verified");
    return r.count ?? 0;
  };
  const [needsId, named, suggestions] = await Promise.all([count("needs_id"), count("suggested"), suggestionsWaiting()]);
  return { "needs-id": needsId, named, suggestions };
}

/** How many sightings are in each type tab (and in total), with the same person / Needs ID filter as the list. */
export async function categoryCounts(filter: { needsId?: boolean; observerId?: string }) {
  const supabase = await createClient();
  let query = supabase.from("observations").select("kind, species_id, species_guess, species:species_id (group_name)").limit(10000);
  if (filter.needsId) query = query.eq("id_status", "needs_id");
  if (filter.observerId) query = query.eq("observer_id", filter.observerId);
  const { data, error } = await query;
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c.key, 0])) as Record<Category, number>;
  if (error) {
    console.error("category counts:", error.message);
    return { all: 0, ...counts };
  }
  type R = { kind: string | null; species_id: number | null; species_guess: string | null; species: { group_name: string | null } | null };
  for (const row of data as unknown as R[]) {
    const unnamed = row.species_id === null && !row.species_guess?.trim();
    if (unnamed) counts.unnamed++;
    const cat = categoryOfSighting(row);
    if (cat !== "unnamed") counts[cat]++;
  }
  return { all: data.length, ...counts };
}

/**
 * Each photo's or video's own caption and date on a sighting (media id → note). The date is the one set for it on
 * the sighting, else its camera's; null when neither is known. Asked separately, so that until database update 0033
 * is run the photos still show (with their camera dates, and no captions).
 */
export async function photoNotes(observationId: string): Promise<Map<string, { caption: string | null; takenAt: string | null }>> {
  const supabase = await createClient();
  type R = { media_id: string; caption?: string | null; taken_at?: string | null; media: { taken_at: string | null } | null };
  const full = await supabase.from("observation_media").select("media_id, caption, taken_at, media:media_id (taken_at)").eq("observation_id", observationId);
  const res = full.error
    ? await supabase.from("observation_media").select("media_id, media:media_id (taken_at)").eq("observation_id", observationId)
    : full;
  const data = res.data as unknown;
  if (res.error || !data) return new Map();
  return new Map(
    (data as unknown as R[]).map((r) => [r.media_id, { caption: r.caption?.trim() || null, takenAt: r.taken_at ?? r.media?.taken_at ?? null }]),
  );
}
