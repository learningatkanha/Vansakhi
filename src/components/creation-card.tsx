import Link from "next/link";
import type { Creation, InspiringSighting } from "@/lib/creations";
import { kindInfo } from "@/lib/creation-kinds";
import { formatWhen } from "@/lib/media";
import { languageLabel } from "@/lib/languages";

/** A creation in the Adda gallery: the artwork itself, the opening lines, or a listening card. */
export function CreationCard({ c, me, inspiredBy = [] }: { c: Creation; me: string; inspiredBy?: InspiringSighting[] }) {
  const first = inspiredBy[0];
  const photo = c.media.find((m) => m.media_type === "photo" && m.url);
  const isAudio = c.kind === "audio_story" || c.kind === "audio_poem" || (!photo && c.media.some((m) => m.media_type === "audio"));
  const opening =
    c.kind === "poem"
      ? (c.text_body ?? "").split("\n").slice(0, 6).join("\n")
      : (c.text_body ?? "").replace(/\s+/g, " ").slice(0, 220) + ((c.text_body?.length ?? 0) > 220 ? "…" : "");

  return (
    <Link href={`/adda/${c.id}`} className="group flex flex-col overflow-hidden rounded-md border border-line bg-paper transition-colors hover:border-forest-600">
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo.thumb ?? photo.url!} alt={c.title} loading="lazy" className="aspect-[4/5] w-full object-cover" />
      ) : isAudio ? (
        <div className="flex aspect-[4/5] flex-col items-center justify-center gap-3 bg-forest-50 px-4 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-forest-600 text-xl text-white" aria-hidden>
            ▶
          </span>
          <span className="text-sm text-forest-800">Listen</span>
        </div>
      ) : (
        <div className="aspect-[4/5] overflow-hidden bg-paper px-5 py-6">
          <p className={`font-serif text-[15px] leading-relaxed text-ink/85 ${c.kind === "poem" ? "whitespace-pre-line" : ""}`}>{opening}</p>
        </div>
      )}
      <div className="flex-1 border-t border-line px-3 pb-3 pt-2.5">
        <p className="text-xs text-forest-700">
          {kindInfo(c.kind).short}
          {c.translation && (
            <span className="ml-2 text-muted">
              {languageLabel(c.text_lang) ?? "Original"} · {languageLabel(c.translation_lang) ?? "Translation"}
            </span>
          )}
        </p>
        <p className="font-serif text-[1.15rem] font-semibold leading-snug group-hover:text-forest-700">{c.title}</p>
        {c.translation_title && <p className="font-serif text-[0.95rem] leading-snug text-ink/75">{c.translation_title}</p>}
        <p className="mt-1 text-[13px] text-muted">
          {c.author_id === me ? "You" : (c.author?.name ?? "A teammate")}, {formatWhen(c.created_at, false)}
        </p>
        <div className="mt-2 flex items-center gap-2 border-t border-line pt-2 text-[13px] text-muted">
          {first ? (
            <>
              {first.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={first.photo} alt="" className="h-7 w-7 shrink-0 rounded-full object-cover" />
              ) : (
                <span className="h-7 w-7 shrink-0 rounded-full bg-wash" />
              )}
              <span className="min-w-0 leading-snug">
                <span className="block truncate">
                  Inspired by <span className="text-ink">{first.title}</span>
                  {inspiredBy.length > 1 ? ` and ${inspiredBy.length - 1} more` : ""}
                </span>
                <span className="block truncate text-xs">
                  {first.observer_id === me ? "Your sighting" : `${first.observer_name ?? "A teammate"}'s sighting`}
                </span>
              </span>
            </>
          ) : null}
        </div>
        {c.moved.length > 0 && <p className="mt-1 text-[13px] text-muted">Moved {c.moved.length}</p>}
      </div>
    </Link>
  );
}
