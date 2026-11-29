import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Confidence, QuestionStatus, Topic } from "@/lib/curiosity-topics";

/** Curiosity: questions raised by sightings, the team's explorations, and answer summaries. */

export type Question = {
  id: string;
  asker_id: string;
  question: string;
  details: string | null;
  topics: Topic[];
  status: QuestionStatus;
  summary: string | null;
  summary_at: string | null;
  checked_at: string | null;
  created_at: string;
  asker: { name: string | null } | null;
  summarizer: { name: string | null } | null;
  checker: { name: string | null } | null;
  sightingIds: string[];
  explorationCount: number;
};

export type Exploration = {
  id: string;
  author_id: string;
  body: string;
  sources: string | null;
  confidence: Confidence;
  created_at: string;
  updated_at: string;
  author: { name: string | null } | null;
  sightingIds: string[];
};

const FIELDS = `
  id, asker_id, question, details, topics, status, summary, summary_at, checked_at, created_at,
  asker:asker_id (name), summarizer:summary_by (name), checker:checked_by (name),
  question_links (observation_id), explorations (id)
`;

type Row = Omit<Question, "sightingIds" | "explorationCount"> & {
  question_links: { observation_id: string }[];
  explorations: { id: string }[];
};

const shape = ({ question_links, explorations, ...q }: Row): Question => ({
  ...q,
  sightingIds: question_links.map((l) => l.observation_id),
  explorationCount: explorations.length,
});

/** Words safe inside a PostgREST filter. */
const clean = (q: string) => q.replace(/[^\p{L}\p{N}\s'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);

/**
 * Questions for the Curiosity page, newest first. `q` searches the question, details, answer and every
 * exploration (English or Hindi).
 */
export async function listQuestions(
  f: { status?: QuestionStatus; topic?: Topic; q?: string; between?: { from: string; to: string } } = {},
  limit = 60,
): Promise<Question[]> {
  const supabase = await createClient();
  let query = supabase.from("questions").select(FIELDS).order("created_at", { ascending: false }).limit(limit);
  if (f.status) query = query.eq("status", f.status);
  if (f.topic) query = query.contains("topics", [f.topic]);
  if (f.between) query = query.gte("created_at", f.between.from).lt("created_at", f.between.to);
  const words = clean(f.q ?? "");
  if (words) {
    const like = `%${words}%`;
    const { data: hits } = await supabase.from("explorations").select("question_id").or(`body.ilike.${like},sources.ilike.${like}`).limit(500);
    const ids = [...new Set((hits ?? []).map((h: { question_id: string }) => h.question_id))];
    const conditions = [`question.ilike.${like}`, `details.ilike.${like}`, `summary.ilike.${like}`];
    if (ids.length) conditions.push(`id.in.(${ids.join(",")})`);
    query = query.or(conditions.join(","));
  }
  const { data, error } = await query;
  if (error) {
    console.error("list questions:", error.message);
    return [];
  }
  return (data as unknown as Row[]).map(shape);
}

export async function questionCounts(): Promise<Record<"all" | QuestionStatus, number>> {
  const supabase = await createClient();
  const { data } = await supabase.from("questions").select("status").limit(10000);
  const c = { all: 0, open: 0, exploring: 0, answered: 0 };
  for (const r of (data ?? []) as { status: QuestionStatus }[]) {
    c.all++;
    c[r.status]++;
  }
  return c;
}

export async function getQuestion(id: string): Promise<{ question: Question; explorations: Exploration[]; versions: number } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("questions").select(FIELDS).eq("id", id).maybeSingle();
  if (error) console.error("get question:", error.message);
  if (!data) return null;
  const [{ data: ex }, { count }] = await Promise.all([
    supabase
      .from("explorations")
      .select("id, author_id, body, sources, confidence, created_at, updated_at, author:author_id (name), exploration_links (observation_id)")
      .eq("question_id", id)
      .order("created_at", { ascending: true }),
    supabase.from("question_summary_history").select("id", { count: "exact", head: true }).eq("question_id", id),
  ]);
  type ExRow = Omit<Exploration, "sightingIds"> & { exploration_links: { observation_id: string }[] };
  return {
    question: shape(data as unknown as Row),
    explorations: ((ex ?? []) as unknown as ExRow[]).map(({ exploration_links, ...e }) => ({
      ...e,
      sightingIds: exploration_links.map((l) => l.observation_id),
    })),
    versions: count ?? 0,
  };
}

export type SummaryVersion = { id: number; summary: string | null; edited_at: string; editor: { name: string | null } | null };

export async function summaryHistory(id: string): Promise<SummaryVersion[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("question_summary_history")
    .select("id, summary, edited_at, editor:edited_by (name)")
    .eq("question_id", id)
    .order("edited_at", { ascending: false });
  return (data ?? []) as unknown as SummaryVersion[];
}

/** Questions a sighting raised (for the sighting page). */
export async function questionsForSighting(observationId: string): Promise<Question[]> {
  const supabase = await createClient();
  const { data: links } = await supabase.from("question_links").select("question_id").eq("observation_id", observationId);
  const ids = (links ?? []).map((l: { question_id: string }) => l.question_id);
  if (!ids.length) return [];
  const { data } = await supabase.from("questions").select(FIELDS).in("id", ids).order("created_at", { ascending: false });
  return ((data ?? []) as unknown as Row[]).map(shape);
}

/** For sighting cards: how many questions each sighting raised. */
export async function questionCountsBySighting(observationIds: string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (!observationIds.length) return map;
  const supabase = await createClient();
  const { data } = await supabase.from("question_links").select("observation_id").in("observation_id", observationIds.slice(0, 300));
  for (const r of (data ?? []) as { observation_id: string }[]) map.set(r.observation_id, (map.get(r.observation_id) ?? 0) + 1);
  return map;
}
