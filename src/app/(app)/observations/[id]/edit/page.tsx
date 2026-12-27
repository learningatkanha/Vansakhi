import { weatherList } from "@/lib/detail-fields";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { AdminEditingHint } from "@/components/admin-editing-hint";
import { getCurrentMember } from "@/lib/auth";
import { getObservation, photoNotes } from "@/lib/observations";
import { AddForm } from "../../../add/add-form";
import { isReviewerRole } from "@/lib/id-status";
import { isKind } from "@/lib/categories";
import { BackButton } from "@/components/back-button";

export default async function EditObservationPage({ params }: PageProps<"/observations/[id]/edit">) {
  const { id } = await params;
  const [member, obs, notes] = await Promise.all([getCurrentMember(), getObservation(id), photoNotes(id)]);
  if (!obs) notFound();
  // Only the person who recorded a sighting, or the admin, can change it (the database enforces this too).
  if (obs.observer_id !== member.id && member.role !== "admin") redirect(`/observations/${id}`);

  const s = obs.species;
  const species =
    s && (s.gbif_key !== null || s.inat_id !== null)
      ? {
          gbifKey: s.gbif_key,
          inatId: s.inat_id,
          rank: s.rank,
          scientificName: s.scientific_name,
          commonName: s.common_name,
          hindiName: s.hindi_name,
          group: s.group_name,
        }
      : null;

  return (
    <>
      <BackButton fallback={`/observations/${obs.id}`} className="mb-4" />
      <PageHeader title="Edit observation" />
      {obs.observer_id !== member.id && <AdminEditingHint author={obs.observer?.name} />}
      <AddForm
        reviewer={isReviewerRole(member.role)}
        initial={{
          id: obs.id,
          species,
          speciesGuess: "",
          ownName: obs.species_guess?.replace(/\?+$/, "") ?? "",
          kind: isKind(obs.kind) ? obs.kind : null,
          medicinal: obs.medicinal,
          sure: obs.id_status === "needs_id" ? null : obs.id_status === "self_confirmed" || obs.id_status === "verified",
          observedAt: obs.observed_at,
          place: obs.place_name && obs.lat !== null && obs.lng !== null ? { name: obs.place_name, lat: obs.lat, lng: obs.lng } : null,
          count: obs.count,
          details: {
            life_stage: obs.life_stage ?? "",
            sex: obs.sex ?? "",
            behaviour: obs.behaviour ?? "",
            habitat: obs.habitat ?? "",
            weather: weatherList(obs.weather),
            phenology: obs.phenology ?? [],
            condition: obs.condition ?? [],
            height_m: obs.height_m ? String(obs.height_m) : "",
            girth_cm: obs.girth_cm ? String(obs.girth_cm) : "",
            visitors: obs.visitors ?? "",
            substrate: obs.substrate ?? [],
            growth_form: obs.growth_form ?? "",
            cap_cm: obs.cap_cm ? String(obs.cap_cm) : "",
            height_cm: obs.height_cm ? String(obs.height_cm) : "",
            host: obs.host ?? "",
            texture: obs.texture ?? "",
            season: obs.season ?? "",
          },
          heardOnly: obs.heard_only,
          calls: obs.media
            .filter((m) => m.media_type === "audio")
            .map((m) => ({ mediaId: m.id, key: m.file_key, mime: "", size: 0, url: m.url ?? "" })),
          media: obs.media.filter((m) => m.media_type !== "audio").map((m) => ({
            id: m.id,
            mediaId: m.id,
            name: m.file_key.split("/").pop() ?? "photo",
            kind: m.media_type === "video" ? ("video" as const) : ("photo" as const),
            previewUrl: m.url ?? "",
            status: "done" as const,
            progress: 100,
            key: m.file_key,
            mime: "",
            size: 0,
            caption: notes.get(m.id)?.caption ?? "",
            takenAt: notes.get(m.id)?.takenAt ?? undefined,
          })),
        }}
      />
    </>
  );
}
