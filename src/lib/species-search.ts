/**
 * Name search for the app. Uses iNaturalist, which knows everyday names far better than GBIF
 * ("tiger", "sal", "mahua", "langur", "jewel beetle"), and puts species actually recorded in India first.
 * Finds species and, for when that's as far as anyone can tell, genera, tribes, subfamilies and families.
 * Each result also gets its GBIF number where GBIF knows it (subfamilies and tribes often aren't there).
 * If iNaturalist can't be reached, falls back to the plain GBIF species search.
 */

import { gbifKeyFor, searchGbif, type SpeciesMatch } from "./gbif";
import { LEPIDOPTERA, NAME_RANKS, mergeTaxa, type InatTaxon } from "./inat-taxa";

const INDIA = 6681; // iNaturalist place id
const DAY = 24 * 60 * 60;
const HEADERS = { Accept: "application/json", "User-Agent": "FieldJournal/1.0 (species search)" };

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(5000), next: { revalidate: DAY } });
  if (!res.ok) throw new Error(`iNaturalist search failed (${res.status})`);
  return (await res.json()) as T;
}

async function searchInat(q: string): Promise<SpeciesMatch[]> {
  const enc = encodeURIComponent(q);
  const [india, worldwide] = await Promise.all([
    getJson<{ results?: { taxon: InatTaxon }[] }>(
      `https://api.inaturalist.org/v1/observations/species_counts?place_id=${INDIA}&q=${enc}&search_on=names&per_page=10&locale=en&preferred_place_id=${INDIA}`,
    ),
    getJson<{ results?: InatTaxon[] }>(
      `https://api.inaturalist.org/v1/taxa/autocomplete?q=${enc}&rank=${NAME_RANKS.join(",")}&is_active=true&per_page=10&locale=en&preferred_place_id=${INDIA}`,
    ),
  ]);
  const taxa = mergeTaxa(q, (india.results ?? []).map((r) => r.taxon), worldwide.results ?? []);

  const matched = await Promise.all(
    taxa.map(async (t): Promise<SpeciesMatch> => {
      const rank = t.rank ?? "species";
      const g = await gbifKeyFor(t.name, rank);
      const lepidoptera = t.ancestor_ids?.includes(LEPIDOPTERA) || g?.group === "Lepidoptera";
      return {
        gbifKey: g?.key ?? null,
        inatId: t.id,
        rank,
        scientificName: t.name,
        commonName: t.preferred_common_name ?? null,
        hindiName: null,
        group: lepidoptera ? "Lepidoptera" : (t.iconic_taxon_name ?? g?.group ?? null),
      };
    }),
  );
  return matched;
}

export async function searchSpecies(query: string): Promise<SpeciesMatch[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  try {
    const results = await searchInat(q);
    if (results.length > 0) return results;
  } catch (error) {
    console.error("species search (iNaturalist):", error);
  }
  return searchGbif(q);
}
