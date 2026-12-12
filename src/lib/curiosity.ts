import "server-only";
import { whereBetween, type Between } from "@/lib/date-range";
import { createClient } from "@/lib/supabase/server";
import { suggestTopics, type Confidence, type QuestionStatus, type Topic } from "@/lib/curiosity-topics";
import { createAdminClient } from "@/lib/supabase/admin";
import { viewUrls } from "@/lib/media";

/** Curiosity: questions raised by sightings and the team's explorations (one can be pinned as "Best so far"). */

export type Question = {
  id: string;
  asker_id: string;
  question: string;
  details: string | null;
  topics: Topic[];
  status: QuestionStatus;
  pinned_exploration_id: string | null;
  admin_edited_at: string | null;
  noticed_at: string; // when the thing was seen (the linked sighting's time, or when asked)
  created_at: string;
  asker: { name: string | null } | null;
  pinned: { body: string } | null; // the "Best so far" exploration, for list previews
  sightingIds: string[];
  explorationCount: number;
  /** Every sighting in the curiosity, each once: attached to the question, then used in answers. */
  allSightingIds: string[];
};

export type Exploration = {
  id: string;
  author_id: string;
  body: string;
  sources: string | null;
  confidence: Confidence;
  created_at: string;
  updated_at: string;
  admin_edited_at: string | null;
  author: { name: string | null } | null;
  sightingIds: string[];
  /** The sightings attached as evidence, in order, each with what it shows (older ones may have none). */
  sightingLinks: { id: string; caption: string | null; position: number }[];
  /** Photos, videos and sound on the answer, in order, each with what it shows. */
  files: AnswerFile[];
};

export type AnswerFile = {
  id: string;
  file_key: string;
  media_type: "photo" | "video" | "audio";
  thumb_key: string | null;
  caption: string;
  url: string | null;
  thumb: string | null;
  position: number; // place among the answer's files and sightings, as arranged when writing
};

const FIELDS = `
  id, asker_id, question, details, topics, status, pinned_exploration_id, admin_edited_at, noticed_at, created_at,
  asker:asker_id (name), pinned:explorations!questions_pinned_exploration_id_fkey (body),
  question_links (observation_id), explorations!explorations_question_id_fkey (id, exploration_links (observation_id))
`;

type Row = Omit<Question, "sightingIds" | "explorationCount" | "allSightingIds"> & {
  question_links: { observation_id: string }[];
  explorations: { id: string; exploration_links: { observation_id: string }[] | null }[];
};

const shape = ({ question_links, explorations, ...q }: Row): Question => ({
  ...q,
  sightingIds: question_links.map((l) => l.observation_id),
  explorationCount: explorations.length,
  allSightingIds: [
    ...new Set([...question_links.map((l) => l.observation_id), ...explorations.flatMap((e) => (e.exploration_links ?? []).map((l) => l.observation_id))]),
  ],
});

/** Words safe inside a PostgREST filter. */
const clean = (q: string) => q.replace(/[^\p{L}\p{N}\s'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);

/**
 * Questions for the Curiosity page, newest first. `q` searches the question, details and every
 * exploration (English or Hindi).
 */
export async function listQuestions(
  f: { status?: QuestionStatus; topic?: Topic; q?: string; between?: Between } = {},
  limit = 60,
): Promise<Question[]> {
  const supabase = await createClient();
  let query = supabase.from("questions").select(FIELDS).order("created_at", { ascending: false }).limit(limit);
  if (f.status) query = query.eq("status", f.status);
  if (f.topic) query = query.contains("topics", [f.topic]);
  query = whereBetween(query, "noticed_at", f.between); // like Explore: by when it was noticed
  const words = clean(f.q ?? "");
  if (words) {
    const like = `%${words}%`;
    const { data: hits } = await supabase.from("explorations").select("question_id").or(`body.ilike.${like},sources.ilike.${like}`).limit(500);
    const ids = [...new Set((hits ?? []).map((h: { question_id: string }) => h.question_id))];
    const conditions = [`question.ilike.${like}`, `details.ilike.${like}`];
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
  const c = { all: 0, open: 0, exploring: 0 };
  for (const r of (data ?? []) as { status: QuestionStatus }[]) {
    c.all++;
    c[r.status]++;
  }
  return c;
}

export async function getQuestion(id: string): Promise<{ question: Question; explorations: Exploration[] } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("questions").select(FIELDS).eq("id", id).maybeSingle();
  if (error) console.error("get question:", error.message);
  if (!data) return null;
  const { data: ex } = await supabase
    .from("explorations")
    .select("id, author_id, body, sources, confidence, created_at, updated_at, admin_edited_at, author:author_id (name), exploration_links (observation_id, caption, position), exploration_media (position, caption, media:media_id (id, file_key, media_type, thumb_key))")
    .eq("question_id", id)
    .order("created_at", { ascending: true });
  type MediaRow = { id: string; file_key: string; media_type: AnswerFile["media_type"]; thumb_key: string | null };
  type ExRow = Omit<Exploration, "sightingIds" | "sightingLinks" | "files"> & {
    exploration_links: { observation_id: string; caption: string | null; position: number | null }[];
    exploration_media: { position: number; caption: string; media: MediaRow | null }[] | null;
  };
  const question = shape(data as unknown as Row);
  const explorations = await Promise.all(
    ((ex ?? []) as unknown as ExRow[]).map(async ({ exploration_links, exploration_media, ...e }) => {
      const ordered = [...(exploration_media ?? [])]
        .sort((a, b) => a.position - b.position)
        .flatMap((em) => (em.media ? [{ ...em.media, caption: em.caption, position: em.position }] : []));
      const links = [...exploration_links].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
      return {
        ...e,
        sightingIds: links.map((l) => l.observation_id),
        sightingLinks: links.map((l) => ({ id: l.observation_id, caption: l.caption, position: l.position ?? 0 })),
        files: (await viewUrls(ordered)) as AnswerFile[],
      };
    }),
  );
  // "Best so far" first, then the rest in the order they were added.
  explorations.sort((a, b) => Number(b.id === question.pinned_exploration_id) - Number(a.id === question.pinned_exploration_id));
  return { question, explorations };
}

/** Questions a sighting raised (for the sighting page). */
/** How a sighting is part of a curiosity: attached to the question, and/or evidence in answers (whose). */
export type SightingRole = { attached: boolean; answers: { id: string; author: string | null; authorId: string }[] };

/**
 * The curiosities a sighting is part of, newest first: ones it was attached to, and ones where it is evidence
 * in an answer, so a sighting always leads to every question it helps with.
 */
export async function questionsForSighting(observationId: string): Promise<(Question & { role: SightingRole })[]> {
  const supabase = await createClient();
  const [{ data: links }, { data: evidence }] = await Promise.all([
    supabase.from("question_links").select("question_id").eq("observation_id", observationId),
    supabase
      .from("exploration_links")
      .select("exploration:exploration_id (id, question_id, author_id, author:author_id (name))")
      .eq("observation_id", observationId),
  ]);
  type Ev = { exploration: { id: string; question_id: string; author_id: string; author: { name: string | null } | null } | null };
  const roles = new Map<string, SightingRole>();
  const role = (q: string) => roles.get(q) ?? roles.set(q, { attached: false, answers: [] }).get(q)!;
  for (const l of (links ?? []) as { question_id: string }[]) role(l.question_id).attached = true;
  for (const e of (evidence ?? []) as unknown as Ev[]) {
    if (e.exploration) role(e.exploration.question_id).answers.push({ id: e.exploration.id, author: e.exploration.author?.name ?? null, authorId: e.exploration.author_id });
  }
  if (!roles.size) return [];
  const { data } = await supabase.from("questions").select(FIELDS).in("id", [...roles.keys()]).order("created_at", { ascending: false });
  return ((data ?? []) as unknown as Row[]).map((r) => ({ ...shape(r), role: roles.get(r.id)! }));
}

/** For sighting cards: how many curiosities each sighting is part of (attached, or evidence in an answer). */
export async function questionCountsBySighting(observationIds: string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (!observationIds.length) return map;
  const ids = observationIds.slice(0, 300);
  const supabase = await createClient();
  const [{ data: links }, { data: evidence }] = await Promise.all([
    supabase.from("question_links").select("observation_id, question_id").in("observation_id", ids),
    supabase.from("exploration_links").select("observation_id, exploration:exploration_id (question_id)").in("observation_id", ids),
  ]);
  const seen = new Map<string, Set<string>>();
  const add = (o: string, q: string) => (seen.get(o) ?? seen.set(o, new Set()).get(o)!).add(q);
  for (const r of (links ?? []) as { observation_id: string; question_id: string }[]) add(r.observation_id, r.question_id);
  for (const r of (evidence ?? []) as unknown as { observation_id: string; exploration: { question_id: string } | null }[]) {
    if (r.exploration) add(r.observation_id, r.exploration.question_id);
  }
  for (const [o, qs] of seen) map.set(o, qs.size);
  return map;
}

/**
 * Questions saved without topics (from before topics were filled in automatically) get them from their words,
 * once. Uses the admin key because the asker may be someone else; it only ever fills empty topic lists.
 */
export async function tagUntaggedQuestions(): Promise<void> {
  const admin = createAdminClient();
  const { data } = await admin.from("questions").select("id, question, details").eq("topics", "{}").limit(200);
  for (const q of (data ?? []) as { id: string; question: string; details: string | null }[]) {
    await admin.from("questions").update({ topics: suggestTopics(`${q.question} ${q.details ?? ""}`) }).eq("id", q.id).eq("topics", "{}");
  }
}
