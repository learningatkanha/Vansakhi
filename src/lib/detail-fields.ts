/**
 * The "More details" of a sighting. Animals and plants get different fields: sex and behaviour mean nothing for a
 * sal tree, and flowering, girth and condition mean nothing for a langur. Most are picked from short lists (each
 * with "Other…" for anything missing), so the same words are used every time.
 */

export const OTHER = "Other…";

export const ANIMAL_LIFE_STAGES = ["Adult", "Juvenile", "Young", "Egg", "Larva", "Pupa", "Nymph"];
export const SEXES = ["Male", "Female", "Both", "Unknown"];
export const GROWTH_STAGES = ["Seedling", "Sapling", "Young", "Mature", "Old"];
export const PHENOLOGY = ["New leaves", "In bud", "In flower", "In fruit", "Seeding", "Leaf fall", "Leafless", "Dry"];
export const CONDITIONS = ["Healthy", "Browsed", "Lopped", "Cut", "Burnt", "Diseased", "Termite damage", "Fallen"];

export const FUNGUS_STAGES = ["Just emerging", "Young (button)", "Mature (open)", "Old / decaying", "Dried"];
export const SUBSTRATES = ["Soil", "Dead wood / log", "Living tree", "Bark", "Leaf litter", "Dung", "Termite mound", "Other fungi"];
export const GROWTH_FORMS = ["Single", "Scattered", "Cluster", "Ring", "Bracket / shelf", "Crust / patch"];

/** Weather is several things at once ("sunny, cold, breezy"), so it's ticked from groups. */
export const WEATHER = [
  { group: "Sky", items: ["Sunny", "Partly cloudy", "Overcast", "Misty / foggy"] },
  { group: "Rain", items: ["Drizzle", "Raining", "Just after rain"] },
  { group: "Temperature", items: ["Cold", "Cool", "Pleasant", "Warm", "Hot"] },
  { group: "Wind", items: ["Still", "Breezy", "Windy"] },
] as const;

/** Weather is saved as one line ("Sunny, Cold, Breezy"); this splits it back for the form. */
export const weatherList = (w: string | null | undefined) => (w ? w.split(/\s*,\s*/).filter(Boolean) : []);

/** The details as the form keeps them. */
export type Details = {
  life_stage: string; // an animal's life stage, or a plant's growth stage
  sex: string;
  behaviour: string;
  habitat: string;
  weather: string[]; // ticked: sunny, cold…
  phenology: string[]; // flowering and fruiting
  condition: string[];
  height_m: string;
  girth_cm: string;
  visitors: string; // bees on the flowers, langurs eating the fruit…
  substrate: string[]; // fungi: what it grows on
  growth_form: string; // fungi: cluster, bracket / shelf…
  cap_cm: string;
  height_cm: string;
  host: string; // fungi: the tree it grows on
  texture: string; // fungi: hard and woody, slimy; smell
  season: string; // empty = worked out from the date
};

export const EMPTY_DETAILS: Details = {
  life_stage: "",
  sex: "",
  behaviour: "",
  habitat: "",
  weather: [],
  phenology: [],
  condition: [],
  height_m: "",
  girth_cm: "",
  visitors: "",
  substrate: [],
  growth_form: "",
  cap_cm: "",
  height_cm: "",
  host: "",
  texture: "",
  season: "",
};

/** True for the kinds that get plant details. */
export const isPlantKind = (kind: string | null | undefined) => kind === "plants" || kind === "trees";

/** Whether anything is filled in (to open "More details" when editing). */
export const hasDetails = (d: Details) =>
  Object.values(d).some((v) => (Array.isArray(v) ? v.length > 0 : Boolean(v && String(v).trim())));

/** True for fungi, which get their own details. */
export const isFungusKind = (kind: string | null | undefined) => kind === "fungi";

/** Keeps only the fields that belong to the kind, so a sex typed before switching to "Trees" isn't saved. */
export function detailsForKind(d: Details, kind: string | null | undefined): Details {
  const noPlant = { phenology: [], condition: [], height_m: "", girth_cm: "", visitors: "" };
  const noFungus = { substrate: [], growth_form: "", cap_cm: "", height_cm: "", host: "", texture: "" };
  const noAnimal = { sex: "", behaviour: "" };
  if (isPlantKind(kind)) return { ...d, ...noAnimal, ...noFungus, girth_cm: kind === "trees" ? d.girth_cm : "" };
  if (isFungusKind(kind)) return { ...d, ...noAnimal, ...noPlant };
  return { ...d, ...noPlant, ...noFungus };
}

/** A fungus's size: "cap 8 cm, 5 cm tall" */
export function fungusSizeText(cap: number | null, height: number | null): string | null {
  const parts = [cap ? `cap ${cap} cm` : null, height ? `${height} cm tall` : null].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

/** "12 m tall, 180 cm girth" */
export function sizeText(height: number | null, girth: number | null): string | null {
  const parts = [height ? `${height} m tall` : null, girth ? `${girth} cm girth` : null].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}
