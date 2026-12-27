import Link from "next/link";
import type { Creation, InspiringSighting } from "@/lib/creations";
import { kindInfo } from "@/lib/creation-kinds";
import { formatWhen } from "@/lib/media";
import { guessLanguage, languageLabel } from "@/lib/languages";

/**
 * A creation in the Adda gallery. Paintings show the artwork, recordings a listening card, and written stories and
 * poems a book cover (stories green, poems gold) with a pill naming its language, or both when translated. Under it, the
 * sighting that inspired it, as its own link, so you can see the moment before reading.
 */
export function CreationCard({ c, me, inspiredBy = [] }: { c: Creation; me: string; inspiredBy?: InspiringSighting[] }) {
  const first = inspiredBy[0];
  const photo = c.media.find((m) => m.media_type === "photo" && m.url);
  const isAudio = c.kind === "audio_story" || c.kind === "audio_poem" || (!photo && c.media.some((m) => m.media_type === "audio"));
  const written = !photo && !isAudio && (c.kind === "story" || c.kind === "poem");
  const poem = c.kind === "poem";
  const author = c.author_id === me ? "You" : (c.author?.name ?? "A teammate");
  // The language it's written in, and the translation's when there is one: "हिंदी · English", or just "English".
  // A recording in a second language sets translation_lang (and its title) even without a translated text.
  const languages =
    c.translation || (c.translation_lang && c.translation_title)
      ? `${languageLabel(c.text_lang) ?? "Original"} · ${languageLabel(c.translation_lang) ?? "Translation"}`
      : c.text_body
        ? languageLabel(c.text_lang ?? guessLanguage(c.text_body))
        : c.text_lang && (c.kind === "audio_story" || c.kind === "audio_poem")
          ? languageLabel(c.text_lang)
          : null;
  const opening = (c.text_body ?? "").replace(/\s+/g, " ").slice(0, 220) + ((c.text_body?.length ?? 0) > 220 ? "…" : "");

  return (
    <div className="flex flex-col overflow-hidden rounded-md border border-line bg-paper transition-colors hover:border-forest-600">
      <Link href={`/adda/${c.id}`} className="group flex flex-1 flex-col">
        {written ? (
          <div
            className={`relative flex aspect-[4/5] flex-col items-center justify-center px-4 py-6 text-center ${
              poem ? "bg-meadow-50" : "bg-forest-50"
            }`}
          >
            {languages && (
              <span
                className={`absolute right-2 top-2 rounded-full border bg-paper px-2 py-0.5 text-[11px] ${
                  poem ? "border-meadow-100 text-meadow-800" : "border-forest-100 text-forest-800"
                }`}
              >
                {languages}
              </span>
            )}
            <span className={`text-xs ${poem ? "text-meadow-800" : "text-forest-700"}`}>{poem ? "a poem" : "a story"}</span>
            <span className="mt-3 line-clamp-4 font-serif text-[1.35rem] font-semibold leading-tight text-ink group-hover:text-forest-700">
              {c.title}
            </span>
            {c.translation_title && (
              <>
                <span className={`my-2.5 w-7 border-t ${poem ? "border-meadow-600/40" : "border-forest-600/40"}`} aria-hidden />
                <span className="line-clamp-2 font-serif text-[0.95rem] italic leading-snug text-ink/70">{c.translation_title}</span>
              </>
            )}
            <span className="mt-4 text-xs text-muted">
              by {author === "You" ? "you" : author}, {formatWhen(c.created_at, false)}
            </span>
          </div>
        ) : photo ? (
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
            <p className="font-serif text-[15px] leading-relaxed text-ink/85">{opening}</p>
          </div>
        )}

        {!written && (
          <div className="border-t border-line px-3 pb-2.5 pt-2.5">
            <p className="text-xs text-forest-700">
              {kindInfo(c.kind).short}
              {languages && <span className="ml-2 text-muted">{languages}</span>}
            </p>
            <p className="font-serif text-[1.15rem] font-semibold leading-snug group-hover:text-forest-700">{c.title}</p>
            {c.translation_title && <p className="font-serif text-[0.95rem] leading-snug text-ink/75">{c.translation_title}</p>}
            <p className="mt-1 text-[13px] text-muted">
              {author}, {formatWhen(c.created_at, false)}
            </p>
          </div>
        )}
        {c.moved.length > 0 && <p className="px-3 pb-2 text-[13px] text-muted">Moved {c.moved.length}</p>}
      </Link>

      {first && (
        <Link
          href={`/observations/${first.id}`}
          className="flex items-center gap-2.5 border-t border-line p-2 hover:bg-wash"
          aria-label={`Inspired by ${first.title}: open the sighting`}
        >
          {first.thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={first.thumb} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded object-cover" />
          ) : (
            <span className="h-12 w-12 shrink-0 rounded bg-wash" aria-hidden />
          )}
          <span className="min-w-0 leading-snug">
            <span className="block text-[11px] text-muted">Inspired by</span>
            <span className="block truncate text-sm font-medium text-ink">
              {first.title}
              {inspiredBy.length > 1 ? <span className="font-normal text-muted"> and {inspiredBy.length - 1} more</span> : null}
            </span>
            <span className="block truncate text-xs text-muted">
              {first.observer_id === me ? "Your sighting" : `${first.observer_name ?? "A teammate"}'s sighting`}
            </span>
          </span>
        </Link>
      )}
    </div>
  );
}
