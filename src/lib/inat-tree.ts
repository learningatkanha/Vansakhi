import "server-only";
import { type InatTaxon, treeColumns, treeOf } from "./inat-taxa";

const HEADERS = { Accept: "application/json", "User-Agent": "Vansakhi/1.0 (family trees)" };
const DAY = 24 * 60 * 60;

async function inatJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(8000), next: { revalidate: DAY } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** iNaturalist taxa with their ancestors, by number (up to 30 at a time). */
export async function taxaWithTrees(ids: number[]): Promise<Map<number, InatTaxon>> {
  const found = new Map<number, InatTaxon>();
  for (let i = 0; i < ids.length; i += 30) {
    const batch = ids.slice(i, i + 30);
    const body = await inatJson<{ results?: InatTaxon[] }>(`https://api.inaturalist.org/v1/taxa/${batch.join(",")}?locale=en`);
    for (const t of body?.results ?? []) found.set(t.id, t);
  }
  return found;
}

/** The iNaturalist taxon with exactly this scientific name (and rank), for names saved before trees were kept. */
export async function findTaxon(scientificName: string, rank = "species"): Promise<InatTaxon | null> {
  const q = encodeURIComponent(scientificName);
  const body = await inatJson<{ results?: InatTaxon[] }>(`https://api.inaturalist.org/v1/taxa?q=${q}&rank=${rank}&is_active=true&per_page=10&locale=en`);
  const exact = (body?.results ?? []).find((t) => t.name.toLowerCase() === scientificName.toLowerCase());
  return exact ?? null;
}

/** The columns to save for a taxon: its number, rank and tree. */
export function taxonColumns(t: InatTaxon) {
  return { inat_id: t.id, rank: t.rank ?? "species", ...treeColumns(treeOf(t)), classified_at: new Date().toISOString() };
}
