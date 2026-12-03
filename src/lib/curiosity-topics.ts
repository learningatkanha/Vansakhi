/** Curiosity: topics, statuses and how solid an exploration is. Shared by pages and forms. */

export const TOPICS = [
  { key: "behaviour", label: "Behaviour" },
  { key: "feeding", label: "Feeding and hunting" },
  { key: "breeding", label: "Breeding and young" },
  { key: "movement", label: "Movement and migration" },
  { key: "calls", label: "Calls and signals" },
  { key: "homes", label: "Homes and shelters" },
  { key: "animals", label: "Animals together" },
  { key: "interactions", label: "Plants and animals together" },
  { key: "plants", label: "Plant life" },
  { key: "seasons", label: "Seasons and weather" },
  { key: "land", label: "Land, water and soil" },
  { key: "health", label: "Health, injury and death" },
  { key: "signs", label: "Tracks, signs and identification" },
  { key: "people", label: "People and forest" },
  { key: "change", label: "Change and conservation" },
  { key: "stories", label: "Local knowledge and stories" },
] as const;
export type Topic = (typeof TOPICS)[number]["key"];
export const isTopic = (v: unknown): v is Topic => TOPICS.some((t) => t.key === v);
export const topicLabel = (k: string) => TOPICS.find((t) => t.key === k)?.label ?? k;

export const STATUSES = [
  { key: "open", label: "Open" },
  { key: "exploring", label: "Being explored" },
] as const;
export type QuestionStatus = (typeof STATUSES)[number]["key"];
export const statusLabel = (k: QuestionStatus) => STATUSES.find((s) => s.key === k)!.label;

export const CONFIDENCE = [
  { key: "established", label: "Well established", hint: "Backed by research or long, repeated observation" },
  { key: "likely", label: "Likely", hint: "Good reasons, but not certain" },
  { key: "hunch", label: "Our hunch", hint: "A thought worth testing" },
] as const;
export type Confidence = (typeof CONFIDENCE)[number]["key"];
export const isConfidence = (v: unknown): v is Confidence => CONFIDENCE.some((c) => c.key === v);
export const confidenceLabel = (k: Confidence) => CONFIDENCE.find((c) => c.key === k)!.label;

/**
 * Everyday words (English and Hindi) that point to each topic, for tagging a question automatically as it's
 * typed. Matching is by word start, so "hunt" also catches "hunting" and "hunts". No outside service is used.
 */
const TOPIC_WORDS: Record<Topic, string[]> = {
  behaviour: ["behav", "habit", "routine", "nocturnal", "play", "sleep", "bask", "wallow", "aggress", "fight", "curious", "व्यवहार"],
  feeding: ["eat", "ate", "food", "feed", "prey", "hunt", "kill", "graz", "brows", "forag", "diet", "drink", "carcass", "scaveng", "stalk", "chase", "nectar", "खाना", "खाते", "खाता", "शिकार", "चरना", "चरते", "भोजन"],
  breeding: ["breed", "mate", "mating", "court", "rut", "nest", "egg", "cub", "calf", "calves", "fawn", "chick", "baby", "babies", "pregnan", "birth", "lay ", "hatch", "juvenile", "घोंसल", "अंड", "बच्च", "शावक", "प्रजनन"],
  movement: ["migrat", "move", "moving", "travel", "territor", "range", "wander", "disper", "cross", "corridor", "arriv", "leave", "left the", "come from", "go in", "प्रवास", "आते", "जाते"],
  calls: ["call", "alarm", "sound", "noise", "roar", "growl", "bark", "song", "sing", "croak", "chirp", "howl", "hoot", "drum", "whistle", "scent", "mark", "spray", "display", "signal", "आवाज", "आवाज़", "पुकार", "दहाड़", "गाना"],
  homes: ["where do", "where does", "live ", "lives in", "home", "roost", "den ", "dens", "burrow", "hollow", "shelter", "lair", "hide", "hiding", "sleep in", "बसेरा", "घर", "बिल", "मांद", "खोह"],
  animals: ["together", "follow", "flock", "herd", "troop", "group", "pack", "compet", "warn", "chase away", "share", "rival", "symbio", "mixed", "साथ", "झुंड"],
  interactions: ["pollinat", "pollen", "nectar", "seed dispers", "spread the seed", "spreads the seed", "spread seed", "eat the fruit", "eats the fruit", "fruit eat", "host plant", "gall", "sap ", "बीज फैला", "परागण"],
  plants: ["plant", "tree", "grass", "flower", "bloom", "fruit", "leaf", "leaves", "seed", "sal ", "mahua", "teak", "bamboo", "climber", "shrub", "herb", "fungus", "germinat", "sprout", "पेड़", "पौध", "घास", "फूल", "महुआ", "साल", "बांस"],
  seasons: ["season", "monsoon", "winter", "summer", "spring", "rain", "heat", "cold", "frost", "drought", "dry", "fire", "burn", "january", "february", "march", "april", "june", "july", "august", "september", "october", "november", "december", "बरसात", "बारिश", "सर्दी", "गर्मी", "मौसम", "आग"],
  land: ["meadow", "river", "stream", "nala", "water", "pond", "lake", "waterhole", "rock", "soil", "mud", "termite mound", "hill", "valley", "grassland", "plateau", "salt lick", "नदी", "नाला", "पानी", "मिट्टी", "चट्टान", "मैदान"],
  health: ["sick", "ill ", "illness", "disease", "injur", "wound", "limp", "hurt", "parasite", "ticks", "dead", "death", "die ", "dying", "died", "skeleton", "bones", "decay", "rotting", "rotten", "swollen", "blind", "बीमार", "घाव", "चोट", "मरा", "मौत"],
  signs: ["what is this", "what is it", "what's this", "which animal", "which bird", "what animal", "what bird", "identif", "track", "pugmark", "footprint", "print", "scat", "dropping", "dung", "pellet", "scrape", "feather", "spoor", "trace", "whose", "पगमार्क", "पंजे", "निशान", "मल", "कौन सा", "कौनसा", "क्या है"],
  people: ["people", "village", "villager", "guide", "tourist", "visitor", "gypsy", "jeep", "safari", "cattle", "livestock", "goat", "dog", "firewood", "forest department", "ranger", "conflict", "road", "गाँव", "गांव", "लोग", "पर्यटक", "मवेशी", "गाय"],
  change: ["conserv", "protect", "threat", "declin", "increas", "decreas", "number", "population", "count", "invasive", "lantana", "climate", "chang", "extinct", "rare", "poach", "manage", "restor", "संरक्षण", "कम हो", "बढ़", "लैंटाना"],
  stories: ["story", "stories", "myth", "legend", "belief", "believe", "folk", "tradition", "grandmother", "grandfather", "elders", "baiga", "gond", "local name", "sacred", "worship", "god", "goddess", "kahani", "कहानी", "मान्यता", "बैगा", "गोंड", "दादी", "नानी", "देवता"],
};

/** Topics a question seems to be about, from its words. Always at least one: "Behaviour" when nothing matches. */
export function suggestTopics(text: string): Topic[] {
  const t = ` ${text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}'\s]/gu, " ").replace(/\s+/g, " ")} `;
  const hits = (Object.keys(TOPIC_WORDS) as Topic[]).filter((topic) =>
    TOPIC_WORDS[topic].some((w) => {
      if (/[^\x00-\x7f]/.test(w)) return t.includes(w); // Hindi: anywhere in the text
      return w.includes(" ") ? t.includes(` ${w}`) : t.includes(` ${w}`); // English: at a word's start ("den " = the whole word)
    }),
  );
  return hits.length ? hits : ["behaviour"];
}
