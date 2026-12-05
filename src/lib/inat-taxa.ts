// Ordering of iNaturalist species suggestions. Kept free of imports so it can be tested directly.

export type InatTaxon = {
  id: number;
  name: string;
  rank?: string;
  preferred_common_name?: string | null;
  iconic_taxon_name?: string | null;
  ancestor_ids?: number[];
  ancestors?: InatTaxon[];
};

/** The levels a sighting can be named to, from most to least exact. */
export const NAME_RANKS = ["species", "genus", "tribe", "subfamily", "family"] as const;
export type NameRank = (typeof NAME_RANKS)[number];
export const isNameRank = (r: unknown): r is NameRank => typeof r === "string" && (NAME_RANKS as readonly string[]).includes(r);

/** "Family", "Subfamily", …; nothing for a species, which needs no label. */
export function rankLabel(rank: string | null | undefined): string | null {
  if (!rank || rank === "species") return null;
  return rank.charAt(0).toUpperCase() + rank.slice(1);
}

/** iNaturalist's number for butterflies and moths (Lepidoptera), which the app keeps as their own group. */
export const LEPIDOPTERA = 47157;

/** One step of a name's family tree. */
export type TreeStep = { rank: string; name: string; common: string | null };

/** The steps worth showing and searching, from class down. */
const TREE_RANKS = ["class", "order", "family", "subfamily", "tribe", "genus", "species"];

/** A taxon's tree (its ancestors, then itself), keeping only the main steps. */
export function treeOf(t: InatTaxon): TreeStep[] {
  return [...(t.ancestors ?? []), t]
    .filter((a) => a.rank && TREE_RANKS.includes(a.rank))
    .map((a) => ({ rank: a.rank!, name: a.name, common: a.preferred_common_name ?? null }));
}

/** The columns saved with a name: its tree, the main steps by name, and every name in one searchable line. */
export function treeColumns(tree: TreeStep[]) {
  const at = (rank: string) => tree.find((s) => s.rank === rank)?.name ?? null;
  return {
    lineage: tree,
    order_name: at("order"),
    family: at("family"),
    subfamily: at("subfamily"),
    genus: at("genus"),
    lineage_names: tree.flatMap((s) => [s.name, s.common ?? ""]).filter(Boolean).join(" · "),
  };
}

/**
 * Puts the two iNaturalist lists in one order:
 *  1. a name whose common or scientific name is exactly what was typed ("tiger" → Tiger, "Danainae"),
 *  2. species recorded in India, most-recorded first ("langur" → Bengal Sacred Langur),
 *  3. other names worldwide that match: species, genera, tribes, subfamilies and families ("jewel beetle").
 */
export function mergeTaxa(query: string, india: InatTaxon[], worldwide: InatTaxon[], limit = 10): InatTaxon[] {
  const q = query.trim().toLowerCase();
  const isExact = (t: InatTaxon) => t.name.toLowerCase() === q || (t.preferred_common_name ?? "").toLowerCase() === q;
  const all = [...india, ...worldwide].filter((t) => t.rank === undefined || isNameRank(t.rank));
  const ordered = [...all.filter(isExact), ...all];
  const seen = new Set<number>();
  return ordered.filter((t) => !seen.has(t.id) && seen.add(t.id)).slice(0, limit);
}
