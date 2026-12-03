/**
 * Type tabs: which group of living things a sighting belongs to, from the species' scientific classification
 * (species.group_name holds GBIF's class, or the kingdom when there is no class; butterflies and moths are kept
 * apart from other insects as "Lepidoptera", their order). Sightings without a species
 * picked from the list are "Not named yet".
 */
export const CATEGORIES = [
  { key: "mammals", label: "Mammals" },
  { key: "birds", label: "Birds" },
  { key: "reptiles", label: "Reptiles" },
  { key: "amphibians", label: "Amphibians" },
  { key: "insects", label: "Insects" },
  { key: "butterflies", label: "Butterflies & moths" },
  { key: "arachnids", label: "Spiders & scorpions" },
  { key: "fungi", label: "Fungi" },
  { key: "plants", label: "Plants & grasses" },
  { key: "trees", label: "Trees" },
  { key: "others", label: "Others" },
  { key: "unnamed", label: "Not named yet" },
] as const;

export type Category = (typeof CATEGORIES)[number]["key"];

/** Classes (and kingdoms) in each named group. Anything else that has a species is "Others". */
export const GROUPS: Record<Exclude<Category, "others" | "unnamed">, string[]> = {
  mammals: ["Mammalia"],
  birds: ["Aves"],
  // GBIF files reptiles under several classes.
  reptiles: ["Reptilia", "Squamata", "Testudines", "Crocodylia", "Sauria"],
  amphibians: ["Amphibia"],
  insects: ["Insecta"],
  butterflies: ["Lepidoptera"],
  arachnids: ["Arachnida"],
  fungi: [
    "Fungi",
    "Agaricomycetes",
    "Sordariomycetes",
    "Leotiomycetes",
    "Pezizomycetes",
    "Dothideomycetes",
    "Lecanoromycetes",
    "Eurotiomycetes",
    "Tremellomycetes",
    "Dacrymycetes",
    "Pucciniomycetes",
    "Ustilaginomycetes",
    "Exobasidiomycetes",
    "Arthoniomycetes",
    "Lichinomycetes",
    "Geoglossomycetes",
    "Saccharomycetes",
  ],
  trees: [], // a growth form, not a class: chosen by hand under "What is it?"
  plants: [
    "Plantae",
    "Magnoliopsida",
    "Liliopsida",
    "Polypodiopsida",
    "Pinopsida",
    "Cycadopsida",
    "Gnetopsida",
    "Ginkgoopsida",
    "Lycopodiopsida",
    "Equisetopsida",
    "Bryopsida",
    "Sphagnopsida",
    "Polytrichopsida",
    "Andreaeopsida",
    "Marchantiopsida",
    "Jungermanniopsida",
    "Anthocerotopsida",
  ],
};

/** Every class/kingdom that belongs to a named group (used to find "Others"). */
export const NAMED_GROUPS = Object.values(GROUPS).flat();

export function isCategory(value: unknown): value is Category {
  return CATEGORIES.some((c) => c.key === value);
}

/** The tab for a sighting: by its species' group, or "unnamed" when no species was picked. */
export function categoryOf(species: { group_name: string | null } | null): Category {
  if (!species) return "unnamed";
  const group = species.group_name ?? "";
  for (const [key, list] of Object.entries(GROUPS)) if (list.includes(group)) return key as Category;
  return "others";
}

/** "What is it?" choices on a sighting: the same groups as the tabs (without "Not named yet"). */
export const KIND_CHOICES = [
  { key: "mammals", label: "Mammal" },
  { key: "birds", label: "Bird" },
  { key: "reptiles", label: "Reptile" },
  { key: "amphibians", label: "Amphibian" },
  { key: "insects", label: "Insect" },
  { key: "butterflies", label: "Butterfly or moth" },
  { key: "arachnids", label: "Spider or scorpion" },
  { key: "fungi", label: "Fungus" },
  { key: "plants", label: "Plant or grass" },
  { key: "trees", label: "Tree" },
  { key: "others", label: "Something else" },
] as const;
export type Kind = (typeof KIND_CHOICES)[number]["key"];
export const isKind = (v: unknown): v is Kind => KIND_CHOICES.some((k) => k.key === v);

/** Everyday words for each kind, so a search for "fungus" or "mushroom" finds sightings of that kind even unnamed. */
const KIND_WORDS: Record<Kind, string[]> = {
  mammals: ["mammal", "mammals"],
  birds: ["bird", "birds"],
  reptiles: ["reptile", "reptiles", "snake", "snakes", "lizard", "lizards"],
  amphibians: ["amphibian", "amphibians", "frog", "frogs", "toad", "toads"],
  insects: ["insect", "insects", "bug", "bugs"],
  butterflies: ["butterfly", "butterflies", "moth", "moths", "caterpillar", "caterpillars"],
  arachnids: ["spider", "spiders", "scorpion", "scorpions", "arachnid", "arachnids"],
  fungi: ["fungus", "fungi", "mushroom", "mushrooms", "toadstool", "toadstools"],
  plants: ["plant", "plants", "grass", "grasses", "herb", "herbs", "shrub", "shrubs", "climber", "climbers"],
  trees: ["tree", "trees"],
  others: [],
};
export function kindsInSearch(q: string): Kind[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return (Object.keys(KIND_WORDS) as Kind[]).filter((k) => words.some((w) => KIND_WORDS[k].includes(w)));
}

/** "Fungus", "Bird" … for naming an unnamed sighting by its kind. */
export function kindLabel(kind: string | null | undefined): string | null {
  return KIND_CHOICES.find((k) => k.key === kind)?.label ?? null;
}

/** The kind a species belongs to, from its group (what the tabs used before kinds were stored). */
export function kindOfGroup(group: string | null | undefined): Kind {
  return categoryOf({ group_name: group ?? null }) as Kind;
}

/** A sighting's tab: its stored kind; else from its species; else "Not named yet". */
export function categoryOfSighting(o: { kind: string | null; species: { group_name: string | null } | null }): Category {
  if (isKind(o.kind)) return o.kind;
  return categoryOf(o.species);
}
