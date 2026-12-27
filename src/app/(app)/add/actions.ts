"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { speciesFromJson, speciesRowId } from "@/lib/species-rows";
import type { SpeciesMatch } from "@/lib/gbif";
import type { Details } from "@/lib/detail-fields";
import { isKind, kindOfGroup } from "@/lib/categories";
import { isReviewerRole, statusAfterNaming, type IdStatus } from "@/lib/id-status";
import { sightingTitle } from "@/lib/observations";
import { signedViewUrl } from "@/lib/r2";

type MediaInput = {
  key: string;
  kind: "photo" | "video" | "audio"; // audio: a recording of a call or sound
  mime: string;
  size: number;
  takenAt?: string;
  lat?: number;
  lng?: number;
  mediaId?: string; // a photo already attached to the sighting being edited
  flagged?: boolean; // held by the on-device photo check
  thumbKey?: string; // small preview, stored next to the photo
  caption?: string; // what this photo or video shows
};

export type ObservationInput = {
  id?: string; // set when editing an existing sighting
  species: SpeciesMatch | null; // a species, or a genus, tribe, subfamily or family when that's as far as it goes
  speciesGuess: string; // the name as the person gave it (kept even when a species is attached)
  kind: string | null; // "What is it?"
  medicinal?: boolean; // a plant or tree with medicinal value
  sure: boolean; // "I'm sure" (Self-confirmed, or Verified for researchers) vs "Not sure" (Named)
  observedAt: string; // ISO
  place: { name: string; lat: number; lng: number } | null;
  count: number | null;
  details: Partial<Details>;
  media: MediaInput[]; // photos and videos first, then recordings of calls
  heardOnly?: boolean; // heard but not seen
};

export type SaveState = { error?: string };

const point = (lat: number, lng: number) => `SRID=4326;POINT(${lng} ${lat})`;
const okCoord = (lat?: number, lng?: number) =>
  typeof lat === "number" && typeof lng === "number" && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
const clip = (s: unknown, n = 2000) => String(s ?? "").trim().slice(0, n) || null;

/** A short list of picked or typed words (flowering, condition), tidied: at most 12, each up to 60 characters. */
function tags(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const words = v.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, 60)).filter(Boolean);
  return [...new Set(words)].slice(0, 12);
}

/** A positive number up to `max` (height in metres, girth in cm), or null. */
function measure(v: unknown, max: number): number | null {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) && n > 0 && n <= max ? Math.round(n * 10) / 10 : null;
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** The sighting's display name as it is in the database right now. */
async function titleNow(supabase: Supabase, observationId: string) {
  const { data } = await supabase
    .from("observations")
    .select("species_guess, species:species_id (common_name, scientific_name)")
    .eq("id", observationId)
    .maybeSingle();
  const row = data as unknown as { species_guess: string | null; species: { common_name: string | null; scientific_name: string } | null } | null;
  return row ? sightingTitle(row.species, row.species_guess) : null;
}

/**
 * After a sighting is renamed, your journal entries about it that still carry its old name as their
 * title (as filled in when you started writing) take the new name. Titles you changed are left alone.
 */
async function retitleEntries(supabase: Supabase, memberId: string, observationId: string, oldTitle: string | null, newTitle: string | null) {
  if (!oldTitle || !newTitle || oldTitle === newTitle) return;
  const { data: links } = await supabase.from("links").select("from_entry_id").eq("to_observation_id", observationId);
  const ids = (links ?? []).flatMap((l) => (l.from_entry_id ? [l.from_entry_id] : []));
  if (ids.length === 0) return;
  const { error } = await supabase.from("journal_entries").update({ title: newTitle }).in("id", ids).eq("owner_id", memberId).eq("title", oldTitle);
  if (error) console.error("retitle journal entries:", error.message);
  revalidatePath("/journal");
  for (const id of ids) revalidatePath(`/journal/${id}`);
}

export type NameState = { error?: string };

/** From the Explore page: put the chosen species on one of your own sightings. */
export async function nameSighting(_prev: NameState, formData: FormData): Promise<NameState> {
  const member = await getCurrentMember();
  const observationId = String(formData.get("observationId") ?? "");
  let species: SpeciesMatch | null = null;
  try {
    species = speciesFromJson(JSON.parse(String(formData.get("species"))));
  } catch {}
  if (!species) return { error: "Please choose a species first." };
  if (!/^[0-9a-f-]{36}$/i.test(observationId)) return { error: "Please choose one of your sightings." };
  const sureValue = formData.get("sure");
  if (sureValue !== "1" && sureValue !== "0") return { error: "Please choose \"I'm sure\" or \"Not sure\"." };

  const supabase = await createClient();
  const { data: obs } = await supabase.from("observations").select("observer_id, species_id, id_status").eq("id", observationId).maybeSingle();
  if (!obs || obs.observer_id !== member.id) return { error: "You can only name your own sightings." };

  const speciesId = await speciesRowId(supabase, species);
  if (!speciesId) return { error: "Could not save the species. Please try again." };

  const speciesChanged = obs.species_id !== speciesId;
  const idStatus = statusAfterNaming({
    named: true,
    sure: sureValue === "1",
    reviewer: isReviewerRole(member.role),
    current: obs.id_status as IdStatus,
    speciesChanged,
  });
  if (speciesChanged || idStatus !== obs.id_status) {
    const oldTitle = await titleNow(supabase, observationId);
    const { error } = await supabase
      .from("observations")
      .update({ species_id: speciesId, species_guess: null, id_status: idStatus })
      .eq("id", observationId);
    if (error) {
      console.error("name sighting:", error.message);
      return { error: "Could not save the species. Please try again." };
    }
    if (speciesChanged)
      await supabase.from("identifications").insert({ observation_id: observationId, member_id: member.id, species_id: speciesId, source: "manual" });
    await retitleEntries(supabase, member.id, observationId, oldTitle, await titleNow(supabase, observationId));
  }

  revalidatePath("/");
  revalidatePath(`/observations/${observationId}`);
  redirect(`/observations/${observationId}`);
}

export async function saveObservation(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const member = await getCurrentMember();
  let input: ObservationInput;
  try {
    input = JSON.parse(String(formData.get("payload")));
  } catch {
    return { error: "Something went wrong reading the form. Please try again." };
  }

  const observedAt = new Date(input.observedAt);
  if (isNaN(+observedAt)) return { error: "Please enter the date and time of the sighting." };
  if (+observedAt > Date.now() + 5 * 60_000) return { error: "The sighting date can't be in the future." };
  if (!input.species && !input.speciesGuess.trim() && input.media.length === 0)
    return { error: "Add a photo, video or recording, or name the species." };
  if (input.media.some((m) => !["photo", "video", "audio"].includes(m.kind))) return { error: "One of the files isn't a photo, video or recording." };
  const newMedia = input.media.filter((m) => !m.mediaId);
  // Uploads are stored under the uploader's id; refuse keys that belong to anyone else.
  if (newMedia.some((m) => !m.key.startsWith(`${member.id}/`))) return { error: "One of the uploads is not yours." };

  const supabase = await createClient();

  // When editing: load the sighting as it is now. Row-level security only lets you change your own.
  let existing: { species_id: number | null; id_status: IdStatus; mediaIds: string[]; observerId: string } | null = null;
  if (input.id) {
    const { data } = await supabase
      .from("observations")
      .select("species_id, id_status, observer_id, observation_media (media_id)")
      .eq("id", input.id)
      .maybeSingle();
    // The admin may fix anyone's sighting; everyone else only their own.
    if (!data || (data.observer_id !== member.id && member.role !== "admin")) return { error: "You can only edit your own sightings." };
    existing = {
      species_id: data.species_id,
      id_status: data.id_status as IdStatus,
      mediaIds: (data.observation_media ?? []).map((om) => om.media_id),
      observerId: data.observer_id,
    };
    if (input.media.some((m) => m.mediaId && !existing!.mediaIds.includes(m.mediaId)))
      return { error: "One of the photos doesn't belong to this sighting." };
  }
  const oldTitle = input.id ? await titleNow(supabase, input.id) : null;

  const picked = input.species ? speciesFromJson(input.species) : null;
  if (input.species && !picked) return { error: "That name couldn't be read. Please choose it again." };
  const speciesId = picked ? await speciesRowId(supabase, picked) : null;
  if (picked && !speciesId) return { error: "Could not save the name. Please try again." };
  const speciesChanged = !existing || existing.species_id !== speciesId;

  const count = input.count && input.count > 0 ? Math.min(Math.round(input.count), 100000) : null;
  const row = {
    species_id: speciesId,
    species_guess: clip(input.speciesGuess, 200) || null,
    // "What is it?": as chosen, else from the species, else left empty.
    kind: isKind(input.kind) ? input.kind : input.species ? kindOfGroup(input.species.group) : null,
    medicinal: input.medicinal === true && (input.kind === "plants" || input.kind === "trees"),
    observed_at: observedAt.toISOString(),
    place_name: input.place ? clip(input.place.name, 300) : null,
    location: input.place && okCoord(input.place.lat, input.place.lng) ? point(input.place.lat, input.place.lng) : null,
    count,
    life_stage: clip(input.details.life_stage, 100),
    sex: clip(input.details.sex, 50),
    behaviour: clip(input.details.behaviour, 500),
    habitat: clip(input.details.habitat, 500),
    weather: Array.isArray(input.details.weather) ? tags(input.details.weather).join(", ") || null : clip(input.details.weather, 200),
    phenology: tags(input.details.phenology),
    condition: tags(input.details.condition),
    height_m: measure(input.details.height_m, 150),
    girth_cm: measure(input.details.girth_cm, 3000),
    visitors: clip(input.details.visitors, 500),
    substrate: tags(input.details.substrate),
    growth_form: clip(input.details.growth_form, 100),
    cap_cm: measure(input.details.cap_cm, 300),
    height_cm: measure(input.details.height_cm, 300),
    host: clip(input.details.host, 200),
    texture: clip(input.details.texture, 300),
    // Only kept when someone changed it; otherwise it follows the date.
    season: clip(input.details.season, 50),
    heard_only: input.heardOnly === true,
    id_status: statusAfterNaming({
      named: speciesId !== null || Boolean(clip(input.speciesGuess, 200)),
      sure: input.sure === true,
      reviewer: isReviewerRole(member.role),
      current: existing?.id_status ?? null,
      speciesChanged,
    }),
  };

  const adminEdit = existing !== null && existing.observerId !== member.id;
  const { data: obs, error } = input.id
    ? await supabase
        .from("observations")
        .update(adminEdit ? { ...row, admin_edited_at: new Date().toISOString() } : row)
        .eq("id", input.id)
        .select("id")
        .maybeSingle()
    : await supabase.from("observations").insert({ ...row, observer_id: member.id }).select("id").single();
  if (error || !obs) {
    console.error("save observation:", error?.message);
    return { error: "Could not save the observation. Please try again." };
  }

  if (speciesId && speciesChanged) {
    await supabase.from("identifications").insert({ observation_id: obs.id, member_id: member.id, species_id: speciesId, source: "manual" });
  }
  if (existing) await retitleEntries(supabase, existing.observerId, obs.id, oldTitle, await titleNow(supabase, obs.id));

  // New uploads get a media row each; photos already on the sighting keep theirs.
  const mediaIdByKey = new Map(input.media.filter((m) => m.mediaId).map((m) => [m.key, m.mediaId!]));
  if (newMedia.length > 0) {
    const { data: rows, error: mediaError } = await supabase
      .from("media")
      .insert(
        newMedia.map((m) => ({
          owner_id: member.id,
          file_key: m.key,
          media_type: m.kind,
          mime_type: m.mime,
          size_bytes: m.size,
          taken_at: m.takenAt ?? null,
          location: okCoord(m.lat, m.lng) ? point(m.lat!, m.lng!) : null,
          flagged_at: m.flagged === true ? new Date().toISOString() : null,
          thumb_key: m.thumbKey === `${m.key}.thumb.jpg` ? m.thumbKey : null,
        })),
      )
      .select("id, file_key");
    if (mediaError || !rows) {
      console.error("save media:", mediaError?.message);
      return { error: "The observation was saved, but its photos could not be attached." };
    }
    for (const r of rows) mediaIdByKey.set(r.file_key, r.id);
  }

  // Attach photos in the order shown. Removed photos are only detached; they stay in your media library.
  if (existing) await supabase.from("observation_media").delete().eq("observation_id", obs.id);
  // Each photo's own caption and date (the camera's, or as corrected) go with it on this sighting.
  const links = input.media.flatMap((m, i) => {
    const mediaId = mediaIdByKey.get(m.key);
    const caption = m.kind !== "audio" && typeof m.caption === "string" ? m.caption.replace(/\r\n/g, "\n").trim().slice(0, 1000) : "";
    const takenAt = m.kind !== "audio" && m.takenAt && !isNaN(+new Date(m.takenAt)) ? new Date(m.takenAt).toISOString() : null;
    return mediaId ? [{ observation_id: obs.id, media_id: mediaId, position: i, caption: caption || null, taken_at: takenAt }] : [];
  });
  if (links.length > 0) {
    let { error: linkError } = await supabase.from("observation_media").insert(links);
    // Before database update 0033 there's nowhere for captions and dates: attach the photos without them.
    if (linkError?.code === "42703")
      ({ error: linkError } = await supabase.from("observation_media").insert(links.map(({ observation_id, media_id, position }) => ({ observation_id, media_id, position }))));
    if (linkError) {
      console.error("attach media:", linkError.message);
      return { error: "The observation was saved, but its photos could not be attached." };
    }
  }

  revalidatePath("/");
  revalidatePath(`/observations/${obs.id}`);
  // A new sighting lands on its page with a prompt to write about it in the journal.
  redirect(input.id ? `/observations/${obs.id}` : `/observations/${obs.id}?saved=1`);
}

/**
 * View links for files a person uploaded for a sighting they haven't saved yet (a draft on their device), so the
 * draft can show them again. Only their own uploads.
 */
export async function draftPreviews(keys: string[]): Promise<Record<string, string>> {
  const member = await getCurrentMember();
  const mine = (Array.isArray(keys) ? keys : [])
    .filter((k): k is string => typeof k === "string" && k.startsWith(`${member.id}/`) && !/[^\w/.-]/.test(k))
    .slice(0, 60);
  const out: Record<string, string> = {};
  await Promise.all(
    mine.map(async (k) => {
      try {
        out[k] = await signedViewUrl(k);
      } catch {
        // A file that can't be found just shows without a preview.
      }
    }),
  );
  return out;
}
