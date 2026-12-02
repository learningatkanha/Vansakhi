"use client";

import { useActionState, useState } from "react";
import { AudioInput, type AudioValue } from "@/components/audio-input";
import { MediaUploader, type UploadItem } from "@/components/media-uploader";
import { Button, Input, Label } from "@/components/ui";
import { KINDS, isWritten, type CreationKind } from "@/lib/creation-kinds";
import type { DaySighting } from "@/lib/journal";
import { SightingChooser } from "@/components/sighting-chooser";
import { saveCreation, type CreationInput, type CreationSaveState } from "./actions";

export type CreationInitial = {
  id?: string;
  kind: CreationKind | null;
  title: string;
  textBody: string;
  movedNote: string;
  linkUrl: string;
  photos: UploadItem[];
  audio: AudioValue | null;
  sightings: DaySighting[];
};

export function CreationForm({ initial }: { initial: CreationInitial }) {
  const [state, action, pending] = useActionState<CreationSaveState, FormData>(saveCreation, {});
  const [kind, setKind] = useState<CreationKind | null>(initial.kind);
  const [title, setTitle] = useState(initial.title);
  const [textBody, setTextBody] = useState(initial.textBody);
  const [linkUrl, setLinkUrl] = useState(initial.linkUrl);
  const [photos, setPhotos] = useState<UploadItem[]>(initial.photos);
  const [audio, setAudio] = useState<AudioValue | null>(initial.audio);
  const [audioBusy, setAudioBusy] = useState(false);
  const [sightings, setSightings] = useState<DaySighting[]>(initial.sightings);
  const info = KINDS.find((k) => k.key === kind);
  const usesPhotos = kind === "painting" || kind === "other";
  const usesAudio = kind === "audio_story" || kind === "audio_poem" || kind === "other";
  const usesText = kind !== null && (isWritten(kind) || kind === "other");
  const uploading = photos.some((p) => p.status === "uploading") || audioBusy;

  const input: CreationInput | null = kind
    ? {
        id: initial.id,
        kind,
        title,
        textBody: usesText ? textBody : "",
        movedNote: initial.movedNote,
        linkUrl: kind === "other" ? linkUrl : "",
        media: [
          ...(usesPhotos
            ? photos
                .filter((p) => p.status === "done")
                .map((p) => ({ mediaId: p.mediaId, key: p.key, kind: p.kind, mime: p.mime, size: p.size, flagged: p.flagged }))
            : []),
          ...(usesAudio && audio ? [{ mediaId: audio.mediaId, key: audio.key, kind: "audio" as const, mime: audio.mime, size: audio.size }] : []),
        ],
        sightingIds: sightings.map((s) => s.id),
      }
    : null;

  return (
    <form action={action} className="max-w-2xl space-y-8">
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
            <input
              id="creation-title"
              value={title}
              maxLength={200}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={kind === "poem" || kind === "audio_poem" ? "Barasingha at dusk" : "The night the frogs sang"}
              className="w-full border-b-2 border-line bg-transparent pb-1 font-serif text-2xl font-semibold outline-none placeholder:font-normal placeholder:text-muted/70 focus:border-forest-600"
            />
          </div>

          {usesPhotos && (
            <div>
              <Label>{kind === "painting" ? "Photos of your artwork" : "Photos or videos (optional)"}</Label>
              <MediaUploader onChange={setPhotos} initial={initial.photos} />
            </div>
          )}

          {usesAudio && (
            <div>
              <Label>{kind === "other" ? "A recording (optional)" : "Your recording"}</Label>
              <AudioInput value={audio} onChange={setAudio} onBusy={setAudioBusy} />
            </div>
          )}

          {usesText && (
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
            </div>
          )}

          {kind === "other" && (
            <div>
              <Label htmlFor="creation-link">Link (optional)</Label>
              <Input id="creation-link" type="url" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://youtu.be/…" />
              <p className="mt-1 text-xs text-muted">For a song, video or anything that lives elsewhere.</p>
            </div>
          )}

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
