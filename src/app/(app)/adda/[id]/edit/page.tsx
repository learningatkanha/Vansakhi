import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { getCurrentMember } from "@/lib/auth";
import { getCreation, recordingVersions } from "@/lib/creations";
import { toDaySighting } from "@/lib/journal";
import { listObservations } from "@/lib/observations";
import { CreationForm } from "../../creation-form";
import { AdminEditingHint } from "@/components/admin-editing-hint";
import { BackButton } from "@/components/back-button";

export default async function EditCreationPage({ params }: PageProps<"/adda/[id]/edit">) {
  const member = await getCurrentMember();
  const { id } = await params;
  const creation = await getCreation(id);
  if (!creation) notFound();
  if (creation.author_id !== member.id && member.role !== "admin") redirect(`/adda/${id}`);
  const sightings = await listObservations({ ids: creation.sightingIds }, 20);
  // An audio story may have a recording in each of two languages.
  const versionOf = await recordingVersions(creation.id);
  const audios = creation.media.filter((m) => m.media_type === "audio");
  const audio = audios.find((m) => versionOf.get(m.id) !== "translation");
  const audio2 = audios.find((m) => versionOf.get(m.id) === "translation");
  return (
    <>
      <BackButton fallback={`/adda/${creation.id}`} className="mb-4" />
      <PageHeader title="Edit creation" />
      {creation.author_id !== member.id && <AdminEditingHint author={creation.author?.name} />}
      <CreationForm
        initial={{
          id: creation.id,
          kind: creation.kind,
          title: creation.title,
          textBody: creation.text_body ?? "",
          textLang: creation.text_lang,
          translation: creation.translation ?? "",
          translationLang: creation.translation_lang,
          translationTitle: creation.translation_title ?? "",
          movedNote: creation.moved_note ?? "",
          readerNote: creation.reader_note ?? "",
          sources: creation.sources ?? "",
          linkUrl: creation.link_url ?? "",
          photos: creation.media
            .filter((m) => m.media_type !== "audio")
            .map((m) => ({
              id: m.id,
              name: "",
              kind: m.media_type === "video" ? ("video" as const) : ("photo" as const),
              previewUrl: m.url ?? "",
              status: "done" as const,
              progress: 100,
              mime: "",
              size: 0,
              mediaId: m.id,
            })),
          audio: audio?.url ? { mediaId: audio.id, url: audio.url } : null,
          audio2: audio2?.url ? { mediaId: audio2.id, url: audio2.url } : null,
          sightings: sightings.map((s) => toDaySighting(s, member.id)),
        }}
      />
    </>
  );
}
