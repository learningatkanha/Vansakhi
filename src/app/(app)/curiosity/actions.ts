"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isConfidence, isTopic, suggestTopics } from "@/lib/curiosity-topics";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, n) : "");
const ids = (v: unknown, max = 12) =>
  [...new Set((Array.isArray(v) ? v : []).filter((s): s is string => typeof s === "string" && UUID.test(s)))].slice(0, max);

export type FormState = { error?: string; done?: boolean };

/** A photo, video or sound on an answer: already saved (mediaId) or just uploaded (key), with what it shows. */
export type AnswerFileInput = {
  mediaId?: string;
  key?: string;
  kind?: string;
  mime?: string;
  size?: number;
  flagged?: boolean;
  thumbKey?: string;
  caption?: string;
  at?: number; // place in the answer's list of files and sightings
};
const FILE_KINDS = ["photo", "video", "audio"] as const;
const MAX_FILES = 10;

/** Ask a question (or edit your own): the question, more detail, topics, and the sightings that raised it. */
export async function saveQuestion(_prev: FormState, formData: FormData): Promise<FormState> {
  const member = await getCurrentMember();
  let input: { id?: string; question?: string; details?: string; topics?: string[]; noticedAt?: string; sightingIds?: string[] };
  try {
    input = JSON.parse(String(formData.get("input") ?? ""));
  } catch {
    return { error: "Something went wrong reading the form. Please try again." };
  }
  const question = text(input.question, 300);
  if (question.length < 5) return { error: "Write your question in a few words." };
  const details = text(input.details, 5000);
  // Topics: what the person ticked, or (if none) what the question's words suggest. Always from the fixed list.
  const ticked = [...new Set((Array.isArray(input.topics) ? input.topics : []).filter(isTopic))];
  const sightingIds = ids(input.sightingIds);
  const supabase = await createClient();

  // When it was noticed: the date given; else the earliest linked sighting's time; else now.
  const given = typeof input.noticedAt === "string" ? new Date(input.noticedAt) : null;
  let noticedAt = given && !isNaN(+given) && +given <= Date.now() + 86_400_000 ? given.toISOString() : null;
  if (!noticedAt && sightingIds.length) {
    const { data } = await supabase.from("observations").select("observed_at").in("id", sightingIds).order("observed_at").limit(1);
    noticedAt = (data?.[0]?.observed_at as string | undefined) ?? null;
  }
  const row = {
    question,
    details: details || null,
    topics: ticked.length ? ticked : suggestTopics(`${question} ${details}`),
    ...(noticedAt ? { noticed_at: noticedAt } : {}),
    updated_at: new Date().toISOString(),
  };

  let id = input.id && UUID.test(input.id) ? input.id : null;
  if (id) {
    // The admin may fix anyone's question (it stays theirs, with a note); everyone else only their own.
    const { data: current } = await supabase.from("questions").select("asker_id").eq("id", id).maybeSingle();
    if (!current || (current.asker_id !== member.id && member.role !== "admin"))
      return { error: "Could not save. Only the person who asked can edit the question." };
    const adminEdit = current.asker_id !== member.id;
    const { data, error } = await supabase
      .from("questions")
      .update(adminEdit ? { ...row, admin_edited_at: new Date().toISOString() } : row)
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error || !data) {
      console.error("edit question:", error?.message ?? "not saved");
      return { error: "Could not save. Please try again." };
    }
  } else {
    const { data, error } = await supabase.from("questions").insert({ ...row, asker_id: member.id }).select("id").single();
    if (error || !data) {
      console.error("ask question:", error?.message);
      return { error: "Could not save your question. Has database update 0013 been run in Supabase?" };
    }
    id = data.id as string;
  }
  await supabase.from("question_links").delete().eq("question_id", id);
  if (sightingIds.length) {
    const { error } = await supabase.from("question_links").insert(sightingIds.map((s) => ({ question_id: id!, observation_id: s })));
    if (error) console.error("link question:", error.message);
  }
  revalidatePath("/curiosity");
  for (const s of sightingIds) revalidatePath(`/observations/${s}`);
  redirect(`/curiosity/${id}`);
}

export async function deleteQuestion(formData: FormData) {
  await getCurrentMember();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  const { error } = await supabase.from("questions").delete().eq("id", id);
  if (error) console.error("delete question:", error.message);
  revalidatePath("/curiosity");
  redirect("/curiosity");
}

/** Add what you found (or edit your own): words, optional sources, how solid it is, and evidence sightings. */
export async function saveExploration(_prev: FormState, formData: FormData): Promise<FormState> {
  const member = await getCurrentMember();
  let input: {
    id?: string;
    questionId?: string;
    body?: string;
    sources?: string;
    confidence?: string;
    sightings?: { id?: string; caption?: string; at?: number }[];
    files?: AnswerFileInput[];
  };
  try {
    input = JSON.parse(String(formData.get("input") ?? ""));
  } catch {
    return { error: "Something went wrong reading the form. Please try again." };
  }
  if (!input.questionId || !UUID.test(input.questionId)) return { error: "Missing question." };
  // The words may be left out when nobody knows the answer yet, as long as there's evidence (checked below).
  const body = text(input.body, 20000);

  // Every photo, video and sound must say what it shows: a file without that is no use to the reader.
  const files = (Array.isArray(input.files) ? input.files : []).map((f) => ({ ...f, caption: text(f?.caption, 300) }));
  if (files.length > MAX_FILES) return { error: `Up to ${MAX_FILES} photos, videos and sounds on one answer.` };
  if (files.some((f) => !f.caption)) return { error: "Say what each photo, video or sound shows." };
  // Sightings attached as evidence: each says what it shows too.
  const seen = new Set<string>();
  const sightings = (Array.isArray(input.sightings) ? input.sightings : [])
    .filter((s) => typeof s?.id === "string" && UUID.test(s.id) && !seen.has(s.id) && Boolean(seen.add(s.id)))
    .map((s) => ({ id: s.id as string, caption: text(s.caption, 300), at: Number.isInteger(s.at) ? Number(s.at) : null }));
  if (sightings.length > 50) return { error: "Up to 50 sightings on one answer." };
  if (sightings.some((s) => !s.caption)) return { error: "Say what each sighting shows." };
  if (!body && files.length === 0 && sightings.length === 0) return { error: "Write an answer, or add a photo, video, sound or sighting." };
  for (const f of files) {
    const saved = typeof f.mediaId === "string" && UUID.test(f.mediaId);
    const fresh = typeof f.key === "string" && f.key.startsWith(`${member.id}/`) && !/[^\w/.-]/.test(f.key);
    if (!saved && !fresh) return { error: "One of the files is not yours, or didn't finish uploading." };
    if (!saved && !FILE_KINDS.includes(f.kind as (typeof FILE_KINDS)[number])) return { error: "Only photos, videos and sound can be added." };
  }
  const confidence = isConfidence(input.confidence) ? input.confidence : "hunch";
  const row = { body, sources: text(input.sources, 5000) || null, confidence, updated_at: new Date().toISOString() };
  const supabase = await createClient();

  let id = input.id && UUID.test(input.id) ? input.id : null;
  if (id) {
    // The admin may fix anyone's exploration (it stays theirs, with a note); everyone else only their own.
    const { data: current } = await supabase.from("explorations").select("author_id").eq("id", id).maybeSingle();
    if (!current || (current.author_id !== member.id && member.role !== "admin")) return { error: "Could not save. Only the author can edit an answer." };
    const adminEdit = current.author_id !== member.id;
    const { data, error } = await supabase
      .from("explorations")
      .update(adminEdit ? { ...row, admin_edited_at: new Date().toISOString() } : row)
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error || !data) return { error: "Could not save. Please try again." };
  } else {
    const { data, error } = await supabase
      .from("explorations")
      .insert({ ...row, question_id: input.questionId, author_id: member.id })
      .select("id")
      .single();
    if (error || !data) {
      console.error("add exploration:", error?.message);
      return { error: "Could not save. Please try again." };
    }
    id = data.id as string;
  }
  await supabase.from("exploration_links").delete().eq("exploration_id", id);
  if (sightings.length) {
    const { error } = await supabase
      .from("exploration_links")
      .insert(sightings.map((s, i) => ({ exploration_id: id!, observation_id: s.id, caption: s.caption, position: s.at ?? i })));
    if (error) {
      console.error("answer sightings:", error.message);
      return { error: "Your words were saved, but the sightings could not be attached. Has database update 0028 been run in Supabase?" };
    }
  }

  // New uploads get a media row each; files already on the answer keep theirs. Then the list is written afresh,
  // in the order shown, with each file's caption.
  const fresh = files.filter((f) => !f.mediaId && f.key);
  const idByKey = new Map<string, string>();
  if (fresh.length) {
    const { data: rows, error } = await supabase
      .from("media")
      .insert(
        fresh.map((f) => ({
          owner_id: member.id,
          file_key: f.key!,
          media_type: f.kind,
          mime_type: text(f.mime, 100) || null,
          size_bytes: Number(f.size) || null,
          flagged_at: f.flagged === true ? new Date().toISOString() : null,
          thumb_key: f.thumbKey === `${f.key}.thumb.jpg` ? f.thumbKey : null,
        })),
      )
      .select("id, file_key");
    if (error || !rows) {
      console.error("answer media:", error?.message);
      return { error: "Your words were saved, but the files could not be attached. Edit the answer and add them again." };
    }
    for (const r of rows) idByKey.set(r.file_key, r.id);
  }
  const { error: clearError } = await supabase.from("exploration_media").delete().eq("exploration_id", id);
  if (clearError && files.length) {
    console.error("clear answer media:", clearError.message);
    return { error: "Your words were saved, but the files could not be attached. Has database update 0027 been run in Supabase?" };
  }
  const mediaRows = files.flatMap((f, i) => {
    const mediaId = f.mediaId ?? (f.key ? idByKey.get(f.key) : undefined);
    const position = Number.isInteger(f.at) ? Number(f.at) : i;
    return mediaId ? [{ exploration_id: id!, media_id: mediaId, position, caption: f.caption }] : [];
  });
  if (mediaRows.length) {
    const { error } = await supabase.from("exploration_media").insert(mediaRows);
    if (error) {
      console.error("attach answer media:", error.message);
      return { error: "Your words were saved, but the files could not be attached. Edit the answer and add them again." };
    }
  }
  revalidatePath(`/curiosity/${input.questionId}`);
  revalidatePath("/curiosity");
  return { done: true };
}

export async function deleteExploration(formData: FormData) {
  await getCurrentMember();
  const id = String(formData.get("id") ?? "");
  const questionId = String(formData.get("questionId") ?? "");
  if (!UUID.test(id) || !UUID.test(questionId)) return;
  const supabase = await createClient();
  const { error } = await supabase.from("explorations").delete().eq("id", id);
  if (error) console.error("delete exploration:", error.message);
  revalidatePath(`/curiosity/${questionId}`);
}

/** Researchers and the admin pin an exploration as "Best so far" (or unpin it). */
export async function pinExploration(formData: FormData) {
  await getCurrentMember();
  const questionId = String(formData.get("questionId") ?? "");
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(questionId) || (id && !UUID.test(id))) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("pin_exploration", { p_question: questionId, p_exploration: id || null });
  if (error) console.error("pin exploration:", error.message);
  revalidatePath(`/curiosity/${questionId}`);
  revalidatePath("/curiosity");
}
