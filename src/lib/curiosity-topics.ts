/** Curiosity: topics, statuses and how solid an exploration is. Shared by pages and forms. */

export const TOPICS = [
  { key: "behaviour", label: "Behaviour" },
  { key: "feeding", label: "Feeding" },
  { key: "breeding", label: "Breeding" },
  { key: "habitat", label: "Habitat" },
  { key: "sounds", label: "Sounds" },
  { key: "interactions", label: "Plants and animals together" },
  { key: "seasons", label: "Seasons" },
  { key: "people", label: "People and forest" },
] as const;
export type Topic = (typeof TOPICS)[number]["key"];
export const isTopic = (v: unknown): v is Topic => TOPICS.some((t) => t.key === v);
export const topicLabel = (k: string) => TOPICS.find((t) => t.key === k)?.label ?? k;

export const STATUSES = [
  { key: "open", label: "Open" },
  { key: "exploring", label: "Being explored" },
  { key: "answered", label: "Answered" },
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
