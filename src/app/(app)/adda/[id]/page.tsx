import Link from "next/link";
import { EDIT_BUTTON, NEW_BUTTON } from "@/lib/action-styles";
import { languageLabel } from "@/lib/languages";
import { ReadAlong, VersionAudio, VersionSwitch, VersionText, VersionTitle, Versions } from "./versions";
import { AdminEditedNote } from "@/components/admin-edited-note";
import { notFound } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { kindInfo } from "@/lib/creation-kinds";
import { getCreation, inspiringSightings, recordingVersions } from "@/lib/creations";
import { formatWhen } from "@/lib/media";
import { deleteCreation, toggleMoved } from "../actions";
import { DeleteCreationButton } from "./delete-button";
import { ReportButton } from "@/components/report-button";
import { BackButton } from "@/components/back-button";
import { Linked } from "@/components/linked-text";

/** One creation, shown with care: a painting beside the moment that inspired it, a poem set like a book page, audio over the sighting. */
export default async function CreationPage({ params }: PageProps<"/adda/[id]">) {
  const member = await getCurrentMember();
  const { id } = await params;
  const c = await getCreation(id);
  if (!c) notFound();
  const [sightings, versionOf] = await Promise.all([inspiringSightings(c.sightingIds), recordingVersions(c.id)]);
  const mine = c.author_id === member.id;
  const admin = member.role === "admin";
  const photos = c.media.filter((m) => m.media_type === "photo" && m.url);
  const videos = c.media.filter((m) => m.media_type === "video" && m.url);
  const audios = c.media.filter((m) => m.media_type === "audio" && m.url);
  const audio = audios.find((m) => versionOf.get(m.id) !== "translation") ?? null; // in the piece's own language
  const audioTranslated = audios.find((m) => versionOf.get(m.id) === "translation") ?? null;
  const audioKind = c.kind === "audio_story" || c.kind === "audio_poem";
  // Two languages: a translation (text or, for audio, a recording) in a language of its own.
  const second = c.translation_lang && (c.translation || audioTranslated) ? { key: c.translation_lang, label: languageLabel(c.translation_lang) ?? "Translation" } : null;
  const moment = sightings.find((s) => s.photo);
  const movedByMe = c.moved.some((m) => m.member_id === member.id);
  const author = mine ? "you" : (c.author?.name ?? "a teammate");
  const written = (c.kind === "story" || c.kind === "poem") && photos.length === 0;
  const poem = c.kind === "poem";
  const kindName = kindInfo(c.kind).short.toLowerCase(); // "story", "painting"…
  const others = sightings.filter((s) => s.id !== moment?.id);
  const whose = (s: { observer_id: string; observer_name: string | null }, capital = false) =>
    s.observer_id === member.id ? `${capital ? "Your" : "your"} sighting` : `${s.observer_name ?? (capital ? "A teammate" : "a teammate")}'s sighting`;

  return (
    <article className={`mx-auto ${written ? "max-w-2xl" : "max-w-4xl"}`}>
      <Versions original={{ key: c.text_lang, label: languageLabel(c.text_lang) ?? "Original" }} translation={second}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackButton fallback="/adda" />
        <Link href="/adda/new" className={NEW_BUTTON}>
          + Add a creation
        </Link>
      </div>
      {written ? (
        // Stories and poems: the sighting's photo opens the page (it inspired the story), then a title page, all on
        // the same column as the text.
        <>
          {moment && (
            <Link href={`/observations/${moment.id}`} className="group relative mt-4 block overflow-hidden rounded-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={moment.photo!} alt={`The sighting: ${moment.title}`} className="aspect-[16/9] w-full object-cover" />
              <span className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] truncate rounded-md bg-black/60 px-2.5 py-1 text-xs text-white group-hover:bg-black/75">
                Inspired by {moment.title}, {whose(moment)}
              </span>
            </Link>
          )}
          {others.length > 0 && (
            <p className="mt-4 text-center text-sm text-muted">
              {moment ? "Also inspired by " : "Inspired by "}
              {others.map((s, i) => (
                <span key={s.id}>
                  {i > 0 && ", "}
                  <Link href={`/observations/${s.id}`} className="text-forest-700 hover:underline">
                    {s.title}
                  </Link>
                </span>
              ))}
            </p>
          )}
          <header className="mt-8 text-center">
            <p className={`text-xs ${poem ? "text-meadow-800" : "text-forest-700"}`}>{poem ? "a poem" : "a story"}</p>
            {/* The title in the language chosen with the switch; the other language's under it. */}
            <VersionTitle
              original={c.title}
              translation={second ? c.translation_title : null}
              bigClassName="mt-1 whitespace-pre-line font-serif text-[1.5rem] font-medium leading-snug sm:text-[1.75rem]"
              ruleClassName={`mx-auto my-2 block w-10 border-t ${poem ? "border-meadow-600/40" : "border-forest-600/40"}`}
              smallClassName="whitespace-pre-line font-serif text-base italic leading-snug text-ink/75 sm:text-lg"
            />
            <p className="mt-3 text-sm text-muted">
              by {author}, {formatWhen(c.created_at, false)}
              {(c.reader_note || c.sources) && (
              <a href="#note-and-sources" className="ml-2 text-forest-700 hover:underline">
                {c.sources ? "Note and sources ↓" : "Note ↓"}
              </a>
            )}
            </p>
          </header>
        </>
      ) : (
        <header className="mt-4">
          <p className="text-sm text-forest-700">{kindInfo(c.kind).label}</p>
          <VersionTitle
            original={c.title}
            translation={second ? c.translation_title : null}
            bigClassName="mt-1 whitespace-pre-line font-serif text-[2.5rem] font-semibold leading-tight"
            smallClassName="whitespace-pre-line font-serif text-2xl leading-snug text-ink/75"
          />
          <p className="mt-1 text-muted">
            By {author}, {formatWhen(c.created_at, false)}
            {(c.reader_note || c.sources) && (
            <a href="#note-and-sources" className="ml-2 text-forest-700 hover:underline">
              {c.sources ? "Note and sources ↓" : "Note ↓"}
            </a>
          )}
          </p>
        </header>
      )}
      <div className={written ? "text-center" : ""}>
        <AdminEditedNote at={c.admin_edited_at} />
        {(mine || admin) && (
          <div className={`mt-2 flex flex-wrap items-center gap-2 text-sm ${written ? "justify-center" : ""}`}>
            <Link href={`/adda/${c.id}/edit`} className={EDIT_BUTTON}>
              <span aria-hidden className="mr-1">✎</span>Edit {kindName}
            </Link>
            <DeleteCreationButton id={c.id} action={deleteCreation} owner={mine ? null : (c.author?.name ?? "a teammate")} label={kindName} />
          </div>
        )}
        {!mine && (
          <div className="mt-1">
            <ReportButton targetType="creation" targetId={c.id} />
          </div>
        )}
      </div>

      {/* Inspired by: first, so the sighting comes before the work it inspired. (Stories and poems show it above.) */}
      {!written && sightings.length > 0 && (
        <section className="mt-6">
          <h2 className="font-serif text-xl font-medium">Inspired by</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {sightings.map((s) => (
              <li key={s.id}>
                <Link href={`/observations/${s.id}`} className="flex items-center gap-3 rounded-md border border-line bg-paper p-2 hover:border-forest-600">
                  {s.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.thumb} alt="" className="h-14 w-14 rounded object-cover" />
                  ) : (
                    <span className="h-14 w-14 rounded bg-wash" />
                  )}
                  <span className="min-w-0">
                    <span className="block truncate font-serif font-semibold">{s.title}</span>
                    <span className="block text-sm text-muted">
                      {whose(s, true)}, {formatWhen(s.observed_at, false)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* The work */}
      <div className={written ? "mt-2" : "mt-8"}>
        {photos.length > 0 && moment && (
          <div className="grid gap-4 sm:grid-cols-2">
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={moment.photo!} alt={`The sighting: ${moment.title}`} className="aspect-[4/5] w-full rounded-md object-cover" />
              <figcaption className="mt-2 text-sm text-muted">The moment: {moment.title}</figcaption>
            </figure>
            <figure>
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photos[0].url!} alt={c.title} className="aspect-[4/5] w-full rounded-md bg-wash object-contain" />
                <span className="pointer-events-none absolute bottom-2 right-3 select-none text-xs text-white/85 [text-shadow:0_1px_2px_rgba(0,0,0,0.8)]">
                  © Vansakhi · {c.author?.name ?? "the team"}
                </span>
              </div>
              <figcaption className="mt-2 text-sm text-muted">The creation</figcaption>
            </figure>
          </div>
        )}
        {photos.length > 0 && !moment && (
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photos[0].url!} alt={c.title} className="max-h-[80vh] w-full rounded-md bg-wash object-contain" />
            <span className="pointer-events-none absolute bottom-2 right-3 select-none text-xs text-white/85 [text-shadow:0_1px_2px_rgba(0,0,0,0.8)]">
              © Vansakhi · {c.author?.name ?? "the team"}
            </span>
          </div>
        )}
        {photos.length > 1 && (
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
            {photos.slice(1).map((p) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={p.id} src={p.url!} alt="" className="w-full rounded-md bg-wash object-contain" />
            ))}
          </div>
        )}
        {videos.map((v) => (
          <video key={v.id} src={v.url!} controls className="mt-4 w-full rounded-md bg-black" />
        ))}

        {audio && (
          <div className="mt-4 overflow-hidden rounded-xl border border-line bg-paper">
            {moment && photos.length === 0 && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={moment.photo!} alt={`The sighting: ${moment.title}`} className="max-h-[60vh] w-full object-cover" />
            )}
            <div className="p-4">
              {/* An audio story in two languages: the switch picks the recording (and the title and text with it). */}
              {audioKind && second && (
                <div className="mb-4">
                  <VersionSwitch prompt="Listen in" />
                </div>
              )}
              <VersionAudio original={audio.url} translation={audioTranslated?.url ?? null} />
              {audioKind && <ReadAlong original={c.text_body} translation={c.translation} poem={c.kind === "audio_poem"} />}
            </div>
          </div>
        )}

        {/* A written piece in the language chosen. (A recording's words are under its player, as Read along.) */}
        {c.text_body && !audioKind && (
          <div className="mt-8">
            <VersionSwitch prompt="Read it in" />
            <VersionText original={c.text_body} translation={c.translation} poem={c.kind === "poem"} />
          </div>
        )}

        {c.link_url && (
          <p className="mt-6">
            <a href={c.link_url} target="_blank" rel="noopener noreferrer" className="font-medium text-forest-700 hover:underline">
              Open the link ↗
            </a>
          </p>
        )}

        {/* The author's note for readers (the scientific disclaimer) and what they read; links can be tapped. */}
        {(c.reader_note || c.sources) && (
          <section id="note-and-sources" className="mx-auto mt-10 max-w-2xl scroll-mt-20 border-t border-line pt-6 text-left text-sm">
            {c.reader_note && (
              <>
                <h2 className="font-medium">Note</h2>
                <p className="mt-1 whitespace-pre-line italic leading-relaxed text-ink/80">{c.reader_note}</p>
              </>
            )}
            {c.sources && (
              <>
                <h2 className={`font-medium ${c.reader_note ? "mt-5" : ""}`}>Sources</h2>
                <ul className="mt-1 space-y-1.5 leading-relaxed text-ink/80">
                  {c.sources
                    .split("\n")
                    .map((line) => line.trim())
                    .filter(Boolean)
                    .map((line, i) => (
                      <li key={i} className="break-words">
                        <Linked text={line} />
                      </li>
                    ))}
                </ul>
              </>
            )}
          </section>
        )}
      </div>

      {/* This moved me */}
      <div className="mt-10 flex flex-wrap items-center gap-4 border-t border-line pt-6">
        <form action={toggleMoved}>
          <input type="hidden" name="id" value={c.id} />
          <button
            type="submit"
            aria-pressed={movedByMe}
            className={`inline-flex h-10 items-center rounded-full px-5 text-sm font-medium ${
              movedByMe ? "bg-forest-600 text-white hover:bg-forest-700" : "border border-forest-600 text-forest-800 hover:bg-forest-50"
            }`}
          >
            {movedByMe ? "✓ This moved me" : "This moved me"}
          </button>
        </form>
        {c.moved.length > 0 && (
          <p className="text-sm text-muted">
            Moved: {c.moved.map((m) => (m.member_id === member.id ? "you" : (m.name ?? "a teammate"))).join(", ")}
          </p>
        )}
      </div>

      </Versions>
    </article>
  );
}
