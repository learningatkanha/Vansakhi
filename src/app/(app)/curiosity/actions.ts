"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isConfidence, isTopic } from "@/lib/curiosity-topics";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, n) : "");
const ids = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).filter((s): s is string => typeof s === "string" && UUID.test(s)))].slice(0, 12);

export type FormState = { error?: string; done?: boolean };

/** Ask a question (or edit your own): the question, more detail, topics, and the sightings that raised it. */
export async function saveQuestion(_prev: FormState, formData: FormData): Promise<FormState> {
  const member = await getCurrentMember();
  let input: { id?: string; question?: string; details?: string; topics?: string[]; sightingIds?: string[] };
  try {
    input = JSON.parse(String(formData.get("input") ?? ""));
  } catch {
    return { error: "Something went wrong reading the form. Please try again." };
  }
  const question = text(input.question, 300);
  if (question.length < 5) return { error: "Write your question in a few words." };
  const row = {
    question,
    details: text(input.details, 5000) || null,
    topics: (Array.isArray(input.topics) ? input.topics : []).filter(isTopic),
    updated_at: new Date().toISOString(),
  };
  const sightingIds = ids(input.sightingIds);
  const supabase = await createClient();

  let id = input.id && UUID.test(input.id) ? input.id : null;
  if (id) {
    const { data, error } = await supabase.from("questions").update(row).eq("id", id).eq("asker_id", member.id).select("id").maybeSingle();
    if (error || !data) {
      console.error("edit question:", error?.message ?? "not yours");
      return { error: "Could not save. Only the person who asked can edit the question." };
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
  let input: { id?: string; questionId?: string; body?: string; sources?: string; confidence?: string; sightingIds?: string[] };
  try {
    input = JSON.parse(String(formData.get("input") ?? ""));
  } catch {
    return { error: "Something went wrong reading the form. Please try again." };
  }
  if (!input.questionId || !UUID.test(input.questionId)) return { error: "Missing question." };
  const body = text(input.body, 20000);
  if (!body) return { error: "Write what you found or think." };
  const confidence = isConfidence(input.confidence) ? input.confidence : "hunch";
  const row = { body, sources: text(input.sources, 5000) || null, confidence, updated_at: new Date().toISOString() };
  const supabase = await createClient();

  let id = input.id && UUID.test(input.id) ? input.id : null;
  if (id) {
    const { data, error } = await supabase.from("explorations").update(row).eq("id", id).eq("author_id", member.id).select("id").maybeSingle();
    if (error || !data) return { error: "Could not save. Only the author can edit an exploration." };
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
  const sightingIds = ids(input.sightingIds);
  await supabase.from("exploration_links").delete().eq("exploration_id", id);
  if (sightingIds.length) await supabase.from("exploration_links").insert(sightingIds.map((s) => ({ exploration_id: id!, observation_id: s })));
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

/** Anyone with answers writes or improves the answer summary. Every version is kept. */
export async function saveSummary(_prev: FormState, formData: FormData): Promise<FormState> {
  await getCurrentMember();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { error: "Missing question." };
  const summary = text(formData.get("summary"), 20000);
  const supabase = await createClient();
  const { data: ok, error } = await supabase.rpc("save_question_summary", { p_id: id, p_summary: summary });
  if (error || !ok) {
    console.error("save summary:", error?.message ?? "not allowed");
    return { error: "Could not save the answer. Please try again." };
  }
  revalidatePath(`/curiosity/${id}`);
  revalidatePath("/curiosity");
  return { done: true };
}

/** Researchers and admins mark the answer checked, or take it back. */
export async function setChecked(formData: FormData) {
  await getCurrentMember();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("check_question_answer", { p_id: id, p_checked: formData.get("checked") === "1" });
  if (error) console.error("check answer:", error.message);
  revalidatePath(`/curiosity/${id}`);
}
