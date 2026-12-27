"use client";

import { useActionState, useState } from "react";
import { AudioInput, type AudioValue } from "@/components/audio-input";
import { MediaUploader, type UploadItem } from "@/components/media-uploader";
import { useLeaveWarning } from "@/components/use-leave-warning";
import { Button, Input, Label } from "@/components/ui";
import { KINDS, isWritten, type CreationKind } from "@/lib/creation-kinds";
import { LANGUAGES, guessLanguage } from "@/lib/languages";
import type { DaySighting } from "@/lib/journal";
import { SightingChooser } from "@/components/sighting-chooser";
import { saveCreation, type CreationInput, type CreationSaveState } from "./actions";
import { linkHref, linksIn, pastedWithLinks } from "@/components/linked-text";

export type CreationInitial = {
  id?: string;
  kind: CreationKind | null;
  title: string;
  textBody: string;
  textLang: string | null;
  translation: string;
  translationLang: string | null;
  translationTitle: string;
  movedNote: string;
  readerNote: string;
  sources: string;
  linkUrl: string;
  photos: UploadItem[];
  audio: AudioValue | null;
  audio2?: AudioValue | null; // an audio story's recording in its second language
  sightings: DaySighting[];
};

const USUAL_NOTE =
  "This is a story. The behaviour in it comes from the research listed under Sources; the characters, names and some details are imagined.";

export function CreationForm({ initial }: { initial: CreationInitial }) {
  const [state, action, pending] = useActionState<CreationSaveState, FormData>(saveCreation, {});
  const [unsaved, setUnsaved] = useState(false);
  useLeaveWarning(unsaved);
  const [kind, setKind] = useState<CreationKind | null>(initial.kind);
  const [title, setTitle] = useState(initial.title);
  const [textBody, setTextBody] = useState(initial.textBody);
  const [textLang, setTextLang] = useState<string | null>(initial.textLang);
  const [showTranslation, setShowTranslation] = useState(Boolean(initial.translation));
  const [translation, setTranslation] = useState(initial.translation);
  const [translationLang, setTranslationLang] = useState<string | null>(initial.translationLang);
  const [translationTitle, setTranslationTitle] = useState(initial.translationTitle);
  const [linkUrl, setLinkUrl] = useState(initial.linkUrl);
  const [readerNote, setReaderNote] = useState(initial.readerNote);
  const [sources, setSources] = useState(initial.sources);
  const [photos, setPhotos] = useState<UploadItem[]>(initial.photos);
  const [audio, setAudio] = useState<AudioValue | null>(initial.audio);
  const [audioBusy, setAudioBusy] = useState(false);
  const [audio2, setAudio2] = useState<AudioValue | null>(initial.audio2 ?? null);
  const [audio2Busy, setAudio2Busy] = useState(false);
  const [showRec2, setShowRec2] = useState(Boolean(initial.audio2));
  const [showText2, setShowText2] = useState(Boolean(initial.translation));
  const [sightings, setSightings] = useState<DaySighting[]>(initial.sightings);
  const info = KINDS.find((k) => k.key === kind);
  const usesPhotos = kind === "painting" || kind === "other";
  const usesAudio = kind === "audio_story" || kind === "audio_poem" || kind === "other";
  const usesText = kind !== null && (isWritten(kind) || kind === "other");
  // Audio stories and poems: a recording in each of two languages, each with optional words to read along.
  const audioKind = kind === "audio_story" || kind === "audio_poem";
  // Until chosen, the language is guessed from the script (Devanagari is Hindi), and the translation's is the other one.
  const mainLang = textLang ?? guessLanguage(textBody || title);
  const otherLang = translationLang ?? (mainLang === "hi" ? "en" : "hi");
  const label = (key: string) => LANGUAGES.find((l) => l.key === key)?.label ?? key;
  const translating = translation.trim() !== "" && (audioKind ? showText2 : usesText && showTranslation);
  const secondRecording = audioKind && showRec2 && audio2 !== null;
  const twoLanguages = translating || secondRecording;
  const showTitle2 = audioKind && (showRec2 || showText2);
  const uploading = photos.some((p) => p.status === "uploading") || audioBusy || audio2Busy;

  const input: CreationInput | null = kind
    ? {
        id: initial.id,
        kind,
        title,
        textBody: usesText || audioKind ? textBody : "",
        textLang: (usesText && textBody.trim()) || audioKind ? mainLang : undefined,
        translation: translating ? translation : "",
        translationLang: twoLanguages ? otherLang : undefined,
        translationTitle: twoLanguages ? translationTitle : "",
        movedNote: initial.movedNote,
        readerNote,
        sources,
        linkUrl: kind === "other" ? linkUrl : "",
        media: [
          ...(usesPhotos
            ? photos
                .filter((p) => p.status === "done")
                .map((p) => ({ mediaId: p.mediaId, key: p.key, kind: p.kind, mime: p.mime, size: p.size, flagged: p.flagged, thumbKey: p.thumbKey }))
            : []),
          ...(usesAudio && audio ? [{ mediaId: audio.mediaId, key: audio.key, kind: "audio" as const, mime: audio.mime, size: audio.size, version: "original" as const }] : []),
          ...(secondRecording && audio2
            ? [{ mediaId: audio2.mediaId, key: audio2.key, kind: "audio" as const, mime: audio2.mime, size: audio2.size, version: "translation" as const }]
            : []),
        ],
        sightingIds: sightings.map((s) => s.id),
      }
    : null;

  return (
    <form action={action} onChange={() => setUnsaved(true)} onSubmit={() => setUnsaved(false)} className="max-w-2xl space-y-8">
      {input && <input type="hidden" name="input" value={JSON.stringify(input)} />}

      <fieldset>
        <legend className="mb-2 text-sm font-medium">What have you made?</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {KINDS.map((k) => {
            const on = kind === k.key;
            return (
              <button
                key={k.key}
                type="button"
                aria-pressed={on}
                onClick={() => setKind(k.key)}
                className={`rounded-lg border p-3 text-left text-sm ${on ? "border-forest-600 bg-forest-50" : "border-line bg-paper hover:bg-wash"}`}
              >
                <span className={`block font-serif text-base font-semibold ${on ? "text-forest-800" : ""}`}>{k.label}</span>
              </button>
            );
          })}
        </div>
        {info && <p className="mt-2 text-sm text-muted">{info.hint}</p>}
      </fieldset>

      {kind && (
        <>
          <div>
            <Label htmlFor="creation-title">Title</Label>
            {/* A title can run to two or three lines (a line break of your own is kept); the box grows to fit. */}
            <textarea
              id="creation-title"
              value={title}
              maxLength={200}
              rows={2}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={kind === "poem" || kind === "audio_poem" ? "Barasingha at dusk" : "The night the frogs sang"}
              className="field-sizing-content min-h-[5rem] w-full resize-none rounded-lg border border-line bg-paper px-3 py-2 font-serif text-2xl font-semibold leading-snug outline-none placeholder:font-normal placeholder:text-muted/70 focus:border-forest-600 focus:ring-2 focus:ring-forest-100"
            />
          </div>

          {showTitle2 && (
            <div>
              <Label htmlFor="creation-title-2">Title in {label(otherLang)}</Label>
              <textarea
                id="creation-title-2"
                value={translationTitle}
                maxLength={200}
                rows={2}
                onChange={(e) => setTranslationTitle(e.target.value)}
                placeholder={otherLang === "en" ? "That blue sunset" : ""}
                className="field-sizing-content min-h-[5rem] w-full resize-none rounded-lg border border-line bg-paper px-3 py-2 font-serif text-2xl font-semibold leading-snug outline-none placeholder:font-normal placeholder:text-muted/70 focus:border-forest-600 focus:ring-2 focus:ring-forest-100"
              />
            </div>
          )}

          {usesPhotos && (
            <div>
              <Label>{kind === "painting" ? "Photos of your artwork" : "Photos or videos (optional)"}</Label>
              <MediaUploader onChange={setPhotos} initial={initial.photos} />
            </div>
          )}

          {audioKind ? (
            <>
              {/* A recording in each language: the one it was made in, and optionally the same piece in another. */}
              <div>
                <Label>Recordings</Label>
                <div className="space-y-3">
                  <div className="rounded-xl border border-line bg-paper p-4">
                    <label className="mb-3 flex items-center gap-2 text-sm text-muted">
                      Recorded in
                      <select value={mainLang} onChange={(e) => setTextLang(e.target.value)} className="rounded-lg border border-line bg-paper px-2 py-1 text-ink">
                        {LANGUAGES.map((l) => (
                          <option key={l.key} value={l.key}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <AudioInput value={audio} onChange={setAudio} onBusy={setAudioBusy} />
                  </div>
                  {showRec2 ? (
                    <div className="rounded-xl border border-line bg-paper p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-sm text-muted">
                          Recorded in
                          <select value={otherLang} onChange={(e) => setTranslationLang(e.target.value)} className="rounded-lg border border-line bg-paper px-2 py-1 text-ink">
                            {LANGUAGES.filter((l) => l.key !== mainLang || l.key === "other").map((l) => (
                              <option key={l.key} value={l.key}>
                                {l.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            if (audio2 && !confirm("Remove this recording?")) return;
                            setAudio2(null);
                            setShowRec2(false);
                          }}
                          className="text-sm text-muted hover:text-red-700"
                        >
                          Remove
                        </button>
                      </div>
                      <AudioInput value={audio2} onChange={setAudio2} onBusy={setAudio2Busy} />
                    </div>
                  ) : (
                    <button type="button" onClick={() => setShowRec2(true)} className="inline-flex h-9 items-center rounded-full border border-forest-600 bg-paper px-4 text-sm font-medium text-forest-800 hover:bg-forest-50">
                      + Add the recording in {label(otherLang)}
                    </button>
                  )}
                </div>
              </div>

              {/* Words to read along with each recording; listeners open them under the player. */}
              <div>
                <Label htmlFor="creation-text">Text for reading along (optional)</Label>
                <div className="space-y-3">
                  <div className="rounded-xl border border-line bg-paper p-4">
                    <p className="mb-2 text-sm text-muted">{label(mainLang)}</p>
                    <textarea
                      id="creation-text"
                      value={textBody}
                      onChange={(e) => setTextBody(e.target.value)}
                      rows={6}
                      placeholder="What you say in the recording."
                      className="w-full rounded-lg border border-line bg-paper p-3 font-serif text-lg leading-relaxed outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-100"
                    />
                  </div>
                  {showText2 ? (
                    <div className="rounded-xl border border-line bg-paper p-4">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <p className="text-sm text-muted">{label(otherLang)}</p>
                        <button
                          type="button"
                          onClick={() => {
                            if (translation.trim() && !confirm("Remove this text?")) return;
                            setTranslation("");
                            setShowText2(false);
                          }}
                          className="text-sm text-muted hover:text-red-700"
                        >
                          Remove
                        </button>
                      </div>
                      <textarea
                        value={translation}
                        onChange={(e) => setTranslation(e.target.value)}
                        rows={6}
                        aria-label={`Text in ${label(otherLang)}`}
                        className="w-full rounded-lg border border-line bg-paper p-3 font-serif text-lg leading-relaxed outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-100"
                      />
                    </div>
                  ) : (
                    <button type="button" onClick={() => setShowText2(true)} className="inline-flex h-9 items-center rounded-full border border-forest-600 bg-paper px-4 text-sm font-medium text-forest-800 hover:bg-forest-50">
                      + Add the {label(otherLang)} text
                    </button>
                  )}
                </div>
                <p className="mt-2 text-xs text-muted">Listeners open it with Read along, in the language they&apos;re listening in.</p>
              </div>
            </>
          ) : (
            usesAudio && (
              <div>
                <Label>{kind === "other" ? "A recording (optional)" : "Your recording"}</Label>
                <AudioInput value={audio} onChange={setAudio} onBusy={setAudioBusy} />
              </div>
            )
          )}

          {usesText && !audioKind && (
            <div>
              <Label htmlFor="creation-text">{kind === "poem" ? "Your poem" : kind === "story" ? "Your story" : "Words (optional)"}</Label>
              <textarea
                id="creation-text"
                value={textBody}
                onChange={(e) => setTextBody(e.target.value)}
                rows={kind === "other" ? 4 : 14}
                className="w-full rounded-lg border border-line bg-paper p-4 font-serif text-lg leading-relaxed outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-100"
                placeholder={kind === "poem" ? "Write line by line. Your line breaks and spacing are kept." : ""}
              />
              <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                <label className="flex items-center gap-2 text-muted">
                  Written in
                  <select value={mainLang} onChange={(e) => setTextLang(e.target.value)} className="rounded-lg border border-line bg-paper px-2 py-1 text-ink">
                    {LANGUAGES.map((l) => (
                      <option key={l.key} value={l.key}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </label>
                {!showTranslation && (
                  <button
                    type="button"
                    onClick={() => setShowTranslation(true)}
                    className="inline-flex h-9 items-center rounded-full border border-forest-600 bg-paper px-4 font-medium text-forest-800 hover:bg-forest-50"
                  >
                    + Add a translation
                  </button>
                )}
              </div>

              {showTranslation && (
                <div className="mt-6 rounded-xl border border-line bg-wash/50 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-sm font-medium">
                      Translation in
                      <select
                        value={otherLang}
                        onChange={(e) => setTranslationLang(e.target.value)}
                        className="rounded-lg border border-line bg-paper px-2 py-1 font-normal"
                      >
                        {LANGUAGES.filter((l) => l.key !== mainLang || l.key === "other").map((l) => (
                          <option key={l.key} value={l.key}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        if (translation.trim() && !confirm("Remove the translation?")) return;
                        setTranslation("");
                        setTranslationTitle("");
                        setShowTranslation(false);
                      }}
                      className="text-sm text-muted hover:text-red-700"
                    >
                      Remove
                    </button>
                  </div>
                  <textarea
                    value={translationTitle}
                    maxLength={200}
                    rows={2}
                    onChange={(e) => setTranslationTitle(e.target.value)}
                    placeholder="Title in this language (optional)"
                    aria-label="Title in the translation's language"
                    className="field-sizing-content mb-3 min-h-[4.5rem] w-full resize-none rounded-lg border border-line bg-paper px-3 py-2 font-serif text-xl font-semibold leading-snug outline-none placeholder:font-normal placeholder:text-muted/70 focus:border-forest-600 focus:ring-2 focus:ring-forest-100"
                  />
                  <textarea
                    value={translation}
                    onChange={(e) => setTranslation(e.target.value)}
                    rows={kind === "other" ? 4 : 14}
                    aria-label="The translation"
                    className="w-full rounded-lg border border-line bg-paper p-4 font-serif text-lg leading-relaxed outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-100"
                  />
                </div>
              )}
            </div>
          )}

          {kind === "other" && (
            <div>
              <Label htmlFor="creation-link">Link (optional)</Label>
              <Input id="creation-link" type="url" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://youtu.be/…" />
              <p className="mt-1 text-xs text-muted">For a song, video or anything that lives elsewhere.</p>
            </div>
          )}

          {/* Optional: what is real and what is imagined, and what the author read. Shown at the end of the piece.
              A section of its own, set apart, so it isn't mistaken for part of the story or its translation. */}
          <section className="space-y-6 rounded-xl border border-line bg-wash/40 p-4 sm:p-5">
            <div>
              <h2 className="font-serif text-lg font-medium">For readers</h2>
              <p className="text-xs text-muted">Shown at the end of your piece. Both are optional.</p>
            </div>
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <Label htmlFor="creation-note">Note (optional)</Label>
              {!readerNote.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setReaderNote(USUAL_NOTE);
                    setUnsaved(true);
                  }}
                  className="text-sm font-medium text-forest-700 hover:underline"
                >
                  Use the usual wording
                </button>
              )}
            </div>
            <textarea
              id="creation-note"
              value={readerNote}
              onChange={(e) => setReaderNote(e.target.value)}
              rows={3}
              maxLength={3000}
              placeholder="A scientific disclaimer: what in this piece is real, and what is imagined."
              className="w-full rounded-lg border border-line bg-paper p-3 text-sm leading-relaxed outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-100"
            />
          </div>
          <div>
            <Label htmlFor="creation-sources">Sources (optional)</Label>
            <textarea
              id="creation-sources"
              value={sources}
              onChange={(e) => setSources(e.target.value)}
              onPaste={(e) => {
                // Links hidden behind titles (copied from a page, Word or a chat) come through with their addresses.
                const text = pastedWithLinks(e.clipboardData.getData("text/html"));
                if (text === null) return;
                e.preventDefault();
                const box = e.currentTarget;
                const next = box.value.slice(0, box.selectionStart) + text + box.value.slice(box.selectionEnd);
                setSources(next.slice(0, 20000));
                setUnsaved(true);
              }}
              rows={6}
              maxLength={20000}
              placeholder={"Research papers, books or articles you read: one per line. Paste links as they are.\nGerling, Velthuis & Hefetz (1989). Bionomics of the large carpenter bees. Annual Review of Entomology.\nhttps://…"}
              className="w-full rounded-lg border border-line bg-paper p-3 text-sm leading-relaxed outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-100"
            />
            {/* A typing box can't hold tappable links, so the ones in it are listed underneath, ready to open and check. */}
            {linksIn(sources).length > 0 ? (
              <div className="mt-2 rounded-lg border border-line bg-wash/60 p-3 text-sm">
                <p className="text-xs text-muted">Links in your sources (tap to open and check):</p>
                <ul className="mt-1 space-y-1">
                  {linksIn(sources).map((l, i) => (
                    <li key={i} className="break-all">
                      <a href={linkHref(l)} target="_blank" rel="noopener noreferrer" className="text-forest-700 underline">
                        {l}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="mt-1 text-xs text-muted">
                Links you paste are listed here to open, and can be tapped on the page. Copying from a page, Word or a chat
                brings each link&apos;s address along with its title.
              </p>
            )}
          </div>
          </section>

          <div>
            <p className="mb-1.5 text-sm font-medium">Inspired by</p>
            {sightings.length === 0 && (
              <p className="mb-2 text-sm text-muted">Add sightings below if a particular moment inspired it, or leave this empty.</p>
            )}
            <SightingChooser value={sightings} onChange={setSightings} />
          </div>

          {state.error && <p className="text-sm text-red-700">{state.error}</p>}
          <div className="flex items-center gap-4">
            <Button type="submit" disabled={pending || uploading || !title.trim()}>
              {pending ? "Posting…" : uploading ? "Waiting for uploads…" : initial.id ? "Save changes" : "Post to the Adda"}
            </Button>
            {!initial.id && <p className="text-xs text-muted">Everyone on the team will see it.</p>}
          </div>
        </>
      )}
    </form>
  );
}
