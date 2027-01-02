import Link from "next/link";
import { IntentLink } from "./intent-link";
import type { Observation } from "@/lib/observations";
import { STATUS_HINT, statusLabel, type IdStatus } from "@/lib/id-status";
import { kindInfo, type CreationKind } from "@/lib/creation-kinds";
import { formatWhen } from "@/lib/media";

export function StatusBadge({ status, rank }: { status: IdStatus; rank?: string | null }) {
  const look = {
    verified: "bg-forest-600 text-white",
    self_confirmed:
      "bg-forest-50 text-forest-800 ring-1 ring-inset ring-forest-100",
    suggested: "bg-paper text-ink ring-1 ring-inset ring-line",
    needs_id: "bg-meadow-50 text-meadow-800 ring-1 ring-inset ring-meadow-100",
  }[status];
  return (
    <span title={STATUS_HINT[status]} className={`specimen-tag ${look}`}>
      {statusLabel(status, rank)}
    </span>
  );
}

/** Photo-first sighting card: species in the book serif, scientific name in italic, then when, where and who. */
export function ObservationCard({
  obs,
  me,
  creations = [],
  questions = 0,
}: {
  obs: Observation;
  me: string;
  creations?: { id: string; title: string; kind: CreationKind; translation_title?: string | null }[];
  questions?: number;
}) {
  const inspiredLine =
    creations.length === 1
      ? `Inspired ${/^[aeiou]/i.test(kindInfo(creations[0].kind).short) ? "an" : "a"} ${kindInfo(creations[0].kind).short.toLowerCase()}: ${creations[0].title}`
      : `Inspired ${creations.length} creations`;
  // The first photo or video; recordings of calls show as a sound mark instead.
  const cover = obs.media.find((m) => m.media_type !== "audio");
  const hasCall = obs.media.some((m) => m.media_type === "audio");
  const scientific = obs.species?.common_name
    ? obs.species.scientific_name
    : null;
  const place = obs.place_name?.split(",")[0];
  return (
    <IntentLink
      href={`/observations/${obs.id}`}
      className="group flex flex-col overflow-hidden rounded-md border border-line bg-paper transition-colors hover:border-forest-600"
    >
      <div className="relative aspect-[4/5] bg-wash">
        {cover?.url && cover.media_type === "photo" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cover.thumb ?? cover.url}
            alt={obs.title}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        )}
        {cover?.url && cover.media_type === "video" && (
          <video
            src={`${cover.url}#t=0.5`}
            muted
            preload="metadata"
            className="h-full w-full object-cover"
          />
        )}
        {!cover && (hasCall || obs.heard_only) && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-forest-800">
            <span className="text-4xl" aria-hidden>
              🔊
            </span>
            <span className="text-sm">{obs.heard_only ? "Heard, not seen" : "A recording"}</span>
          </div>
        )}
        {!cover && !hasCall && !obs.heard_only && (
          <div className="flex h-full items-center justify-center text-sm text-muted">
            No photo
          </div>
        )}
        {cover && hasCall && (
          <span className="absolute bottom-2.5 left-2.5 rounded-full bg-paper/90 px-2 py-0.5 text-xs text-forest-800" title="Has a recording">
            🔊 <span className="sr-only">Has a recording</span>
          </span>
        )}
        <div className="absolute left-2.5 top-2.5">
          <StatusBadge status={obs.id_status} rank={obs.species?.rank} />
        </div>
        {/* In tab order: Adda, then Curiosity. */}
        {(creations.length > 0 || questions > 0) && (
          <div className="absolute right-2.5 top-2.5 flex flex-col items-end gap-1">
            {creations.length > 0 && (
              <span
                title={`Inspired ${creations.length} creation${creations.length > 1 ? "s" : ""} in the Creative Adda`}
                className="specimen-tag bg-paper text-forest-800 ring-1 ring-inset ring-forest-100"
              >
                ✎ {creations.length}
              </span>
            )}
            {questions > 0 && (
              <span
                title={`Raised ${questions} question${questions > 1 ? "s" : ""} in Curiosity`}
                className="specimen-tag bg-meadow-50 text-meadow-800 ring-1 ring-inset ring-meadow-100"
              >
                ? {questions}
              </span>
            )}
          </div>
        )}
        {cover?.media_type === "video" && (
          <span className="absolute bottom-2.5 right-2.5 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">
            ▶ Video
          </span>
        )}
      </div>
      <div className="flex-1 px-3 pb-3 pt-2.5">
        <p className="font-serif text-[1.15rem] font-semibold leading-snug group-hover:text-forest-700">
          {obs.title}
          {obs.medicinal && (
            <span className="ml-1.5 align-middle text-base" title="Has medicinal value" aria-label="Has medicinal value">
              🌿
            </span>
          )}
        </p>
        {scientific && (
          <p className="font-serif text-sm italic text-muted">{scientific}</p>
        )}
        <p className="mt-1.5 text-[13px] leading-snug text-muted">
          {formatWhen(obs.observed_at, false)}
          {place ? `, ${place}` : ""}
        </p>
        <p className="text-[13px] leading-snug text-muted">
          {obs.observer_id === me
            ? "You"
            : (obs.observer?.name ?? "A teammate")}
        </p>
        {creations.length > 0 && (
          <p
            className="mt-2 truncate border-t border-line pt-2 text-[13px] text-forest-800"
            title={creations.map((c) => c.title).join(", ")}
          >
            ✎ {inspiredLine}
            {creations.length === 1 && creations[0].translation_title && (
              <span className="block truncate pl-4 text-muted">{creations[0].translation_title}</span>
            )}
          </p>
        )}
      </div>
    </IntentLink>
  );
}
