"use server";

import { isLanguage } from "@/lib/languages";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isKind, isWritten, type CreationKind } from "@/lib/creation-kinds";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CreationMediaInput = {
  mediaId?: string; // already saved (when editing)
  key?: string; // new upload
  kind: "photo" | "video" | "audio";
  mime?: string;
  size?: number;
  flagged?: boolean; // held by the on-device photo check
  thumbKey?: string; // small preview, stored next to the photo
  version?: "original" | "translation"; // a recording in the piece's own language, or in its translation's
};

export type CreationInput = {
  id?: string;
  kind: CreationKind;
  title: string;
  textBody: string;
  textLang?: string; // the language it was written in
  translation?: string; // the same piece in a second language
  translationLang?: string;
  translationTitle?: string;
  movedNote: string;
  readerNote?: string; // a note for readers: the scientific disclaimer
  sources?: string; // what the author read, one per line
  linkUrl: string;
  media: CreationMediaInput[];
  sightingIds: string[];
};

export type CreationSaveState = { error?: string };

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");

export async function saveCreation(_prev: CreationSaveState, formData: FormData): Promise<CreationSaveState> {
  const member = await getCurrentMember();
  let input: CreationInput;
  try {
    input = JSON.parse(String(formData.get("input") ?? ""));
  } catch {
    return { error: "Something went wrong reading the form. Please try again." };
  }
  if (!isKind(input?.kind)) return { error: "Choose what kind of creation this is." };
  // A title may hold a line break of the author's own (kept), but no blank lines.
  const title = clip(typeof input.title === "string" ? input.title.replace(/\r\n/g, "\n").replace(/\n{2,}/g, "\n") : "", 200);
  if (!title) return { error: "Give your creation a title." };
  const textBody = typeof input.textBody === "string" ? input.textBody.replace(/\r\n/g, "\n").slice(0, 100000).trimEnd() : "";
  const textLang = isLanguage(input.textLang) ? input.textLang : null;
  const translation = typeof input.translation === "string" ? input.translation.replace(/\r\n/g, "\n").slice(0, 100000).trimEnd() : "";
  const audioKind = input.kind === "audio_story" || input.kind === "audio_poem";
  // A second language comes with a translated text, or (audio stories and poems) a recording in that language.
  const recordedTwice = audioKind && Array.isArray(input.media) && input.media.some((m) => m?.kind === "audio" && m.version === "translation");
  const twoLanguages = Boolean(translation.trim()) || recordedTwice;
  const translationLang = twoLanguages && isLanguage(input.translationLang) ? input.translationLang : null;
  const translationTitle = twoLanguages
    ? clip(typeof input.translationTitle === "string" ? input.translationTitle.replace(/\r\n/g, "\n").replace(/\n{2,}/g, "\n") : "", 200)
    : "";
  if (twoLanguages && !translationLang) return { error: "Choose the language of the translation." };
  if (twoLanguages && translationLang === textLang && textLang !== "other") return { error: "The translation should be in a different language." };
  if (recordedTwice && !translationTitle) return { error: "Give the title in the second language too, for those who listen in it." };
  const movedNote = clip(input.movedNote, 1000);
  const tidy = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, n) : "");
  const readerNote = tidy(input.readerNote, 3000);
  const sources = tidy(input.sources, 20000);
  const linkUrl = clip(input.linkUrl, 2000);
  if (linkUrl && !/^https?:\/\/\S+$/i.test(linkUrl)) return { error: "The link should start with https://" };
  const media = (Array.isArray(input.media) ? input.media : []).slice(0, 20);
  const sightingIds = [...new Set((Array.isArray(input.sightingIds) ? input.sightingIds : []).filter((s) => UUID.test(s)))].slice(0, 12);

  const photos = media.filter((m) => m.kind === "photo").length;
  if (isWritten(input.kind) && !textBody.trim()) return { error: "Write your piece in the box before posting." };
  if (input.kind === "painting" && photos === 0) return { error: "Add at least one photo of your artwork." };
  if (audioKind && media.filter((m) => m.kind === "audio" && m.version !== "translation").length === 0)
    return { error: "Record or upload your audio before posting." };
  if (input.kind === "other" && media.length === 0 && !linkUrl && !textBody.trim())
    return { error: "Add a photo, a recording, some text or a link." };
  for (const m of media) {
    if (m.mediaId ? !UUID.test(m.mediaId) : typeof m.key !== "string" || !m.key.startsWith(`${member.id}/`))
      return { error: "One of the files isn't yours. Please remove it and add it again." };
  }

  const supabase = await createClient();
  const row = {
    kind: input.kind,
    title,
    text_body: textBody || null,
    text_lang: textBody || audioKind ? textLang : null, // a recording's language counts too
    translation: translation.trim() ? translation : null,
    translation_lang: translationLang,
    translation_title: translationTitle || null,
    moved_note: movedNote || null,
    reader_note: readerNote || null,
    sources: sources || null,
    link_url: linkUrl || null,
    updated_at: new Date().toISOString(),
  };

  let id = input.id && UUID.test(input.id) ? input.id : null;
  if (id) {
    // The admin may fix anyone's creation (it stays the author's, with a note); everyone else only their own.
    const { data: current } = await supabase.from("creations").select("author_id").eq("id", id).maybeSingle();
    if (!current || (current.author_id !== member.id && member.role !== "admin")) return { error: "Could not save. Only the author can edit a creation." };
    const adminEdit = current.author_id !== member.id;
    const { data, error } = await supabase
      .from("creations")
      .update(adminEdit ? { ...row, admin_edited_at: new Date().toISOString() } : row)
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error || !data) {
      console.error("update creation:", error?.message ?? "not saved");
      return { error: "Could not save. Please try again." };
    }
  } else {
    const { data, error } = await supabase.from("creations").insert({ ...row, author_id: member.id }).select("id").single();
    if (error || !data) {
      console.error("add creation:", error?.message);
      return { error: "Could not post your creation. Has database update 0012 been run in Supabase?" };
    }
    id = data.id as string;
  }

  // New uploads get a media row each; files already on the creation keep theirs.
  const fresh = media.filter((m) => !m.mediaId && m.key);
  const idByKey = new Map<string, string>();
  if (fresh.length) {
    const { data: rows, error } = await supabase
      .from("media")
      .insert(fresh.map((m) => ({ owner_id: member.id, file_key: m.key!, media_type: m.kind, mime_type: clip(m.mime, 100) || null, size_bytes: Number(m.size) || null, flagged_at: m.flagged === true ? new Date().toISOString() : null, thumb_key: m.thumbKey === `${m.key}.thumb.jpg` ? m.thumbKey : null })))
      .select("id, file_key");
    if (error || !rows) {
      console.error("creation media:", error?.message);
      return { error: "Your creation was saved, but its files could not be attached. Please edit it and add them again." };
    }
    for (const r of rows) idByKey.set(r.file_key, r.id);
  }
  await supabase.from("creation_media").delete().eq("creation_id", id);
  const mediaRows = media.flatMap((m, i) => {
    const mediaId = m.mediaId ?? (m.key ? idByKey.get(m.key) : undefined);
    const version = audioKind && m.kind === "audio" && m.version === "translation" ? "translation" : "original";
    return mediaId ? [{ creation_id: id!, media_id: mediaId, position: i, version }] : [];
  });
  if (mediaRows.length) {
    let { error } = await supabase.from("creation_media").insert(mediaRows);
    // Before database update 0032 there's nowhere to say which recording is which: attach them all the same.
    if (error?.code === "42703") ({ error } = await supabase.from("creation_media").insert(mediaRows.map(({ version: _v, ...r }) => (void _v, r))));
    if (error) console.error("attach creation media:", error.message);
  }

  await supabase.from("creation_links").delete().eq("creation_id", id);
  if (sightingIds.length) {
    const { error } = await supabase.from("creation_links").insert(sightingIds.map((s) => ({ creation_id: id!, observation_id: s })));
    if (error) console.error("link creation:", error.message);
  }

  revalidatePath("/adda");
  for (const s of sightingIds) revalidatePath(`/observations/${s}`);
  redirect(`/adda/${id}`);
}

/** The author deletes their creation, or the admin deletes anyone's. Its files stay in the media library. */
export async function deleteCreation(formData: FormData) {
  await getCurrentMember();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  const { error } = await supabase.from("creations").delete().eq("id", id);
  if (error) console.error("delete creation:", error.message);
  revalidatePath("/adda");
  redirect("/adda");
}

/** "This moved me": tap to add, tap again to take it back. */
export async function toggleMoved(formData: FormData) {
  const member = await getCurrentMember();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  const { data: mine } = await supabase
    .from("creation_reactions")
    .select("creation_id")
    .eq("creation_id", id)
    .eq("member_id", member.id)
    .maybeSingle();
  const { error } = mine
    ? await supabase.from("creation_reactions").delete().eq("creation_id", id).eq("member_id", member.id)
    : await supabase.from("creation_reactions").insert({ creation_id: id, member_id: member.id });
  if (error) console.error("this moved me:", error.message);
  revalidatePath(`/adda/${id}`);
  revalidatePath("/adda");
}
