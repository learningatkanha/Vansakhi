"use client";

import { useEffect, useRef, useState } from "react";
import { preloadPhotoCheck } from "@/lib/photo-check";
import { uploadFile, videoWarning } from "@/lib/upload-client";
import { AudioInput } from "./audio-input";
import { SightingChooser } from "./sighting-chooser";
import type { DaySighting } from "@/lib/journal";

/** A photo, video or sound on a Curiosity answer, or a sighting attached as evidence, with what it shows. */
export type AnswerFileItem = {
  id: string;
  kind: "photo" | "video" | "audio" | "sighting";
  sighting?: DaySighting; // for kind "sighting"
  name: string;
  previewUrl: string; // a local preview while writing, or the saved file's link when editing
  status: "uploading" | "done" | "error";
  progress: number;
  caption: string;
  key?: string;
  mime: string;
  size: number;
  flagged?: boolean;
  thumbKey?: string;
  mediaId?: string; // already saved on the answer
  error?: string;
  warning?: string; // e.g. an HEVC video that won't play on computers
};

const kindOfFile = (f: File): AnswerFileItem["kind"] | null =>
  f.type.startsWith("image/") ? "photo" : f.type.startsWith("video/") ? "video" : f.type.startsWith("audio/") ? "audio" : null;

const KIND_WORD = { photo: "Photo", video: "Video", audio: "Sound", sighting: "Sighting" } as const;

/**
 * "Photos, videos and sound" on an answer: one button picks any of them, Record records sound there and then.
 * Each file gets a "What does it show?" line, which must be filled in (`showMissing` marks the empty ones).
 */
export function AnswerFilesInput({
  initial = [],
  onChange,
  showMissing,
  onBusy,
}: {
  initial?: AnswerFileItem[];
  onChange: (items: AnswerFileItem[]) => void;
  showMissing: boolean;
  onBusy?: (busy: boolean) => void; // a recording is uploading
}) {
  const [items, setItems] = useState<AnswerFileItem[]>(initial);
  const latest = useRef<AnswerFileItem[]>(initial);
  const pick = useRef<HTMLInputElement>(null);
  const [recording, setRecording] = useState(false);
  const [round, setRound] = useState(0);
  const [recBusy, setRecBusy] = useState(false);
  const [choosing, setChoosing] = useState(false);

  useEffect(() => {
    void preloadPhotoCheck();
  }, []);

  function set(next: AnswerFileItem[]) {
    latest.current = next;
    setItems(next);
    onChange(next);
  }
  const update = (id: string, patch: Partial<AnswerFileItem>) => set(latest.current.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  function addFiles(files: FileList) {
    for (const file of Array.from(files)) {
      const kind = kindOfFile(file);
      if (!kind) continue;
      const id = crypto.randomUUID();
      set([...latest.current, { id, kind, name: file.name, previewUrl: URL.createObjectURL(file), status: "uploading", progress: 0, caption: "", mime: file.type, size: file.size }]);
      void (async () => {
        try {
          const done = await uploadFile(file, (progress) => update(id, { progress }), { allowAudio: true });
          update(id, { status: "done", progress: 100, key: done.key, mime: done.mime, size: done.size, flagged: done.flagged, thumbKey: done.thumbKey });
        } catch (e) {
          update(id, { status: "error", error: e instanceof Error ? e.message : "The upload failed." });
        }
      })();
      if (kind === "video") void videoWarning(file).then((warning) => warning && update(id, { warning }));
    }
  }

  return (
    <div>
      <p className="mb-1.5 text-sm font-medium">
        Photos, videos, sound and sightings <span className="font-normal text-muted">(optional)</span>
      </p>
      {items.length > 0 && (
        <ul className="mb-3 space-y-2">
          {items.map((it, i) => {
            const missing = showMissing && !it.caption.trim();
            return (
              <li key={it.id} className="flex gap-3 rounded-lg border border-line bg-paper p-2">
                <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-md bg-forest-800 text-white">
                  {it.kind === "photo" || (it.kind === "sighting" && it.previewUrl) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={it.previewUrl} alt="" className="h-full w-full object-cover" />
                  ) : it.kind === "sighting" ? (
                    <span className="flex h-full w-full items-center justify-center text-xl" aria-hidden>
                      🔗
                    </span>
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-xl" aria-hidden>
                      {it.kind === "video" ? "▶" : "🔊"}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs text-muted">
                    {it.kind === "sighting" && it.sighting
                      ? `Sighting · ${it.sighting.title} · ${it.sighting.when}`
                      : `${KIND_WORD[it.kind]} ${i + 1}`}
                    {it.status === "uploading" && ` · Uploading ${it.progress}%`}
                    {it.status === "done" && it.flagged && " · Held for review"}
                  </p>
                  {it.status === "uploading" && (
                    <div className="mt-1 h-1 rounded bg-line">
                      <div className="h-1 rounded bg-forest-600" style={{ width: `${it.progress}%` }} />
                    </div>
                  )}
                  {it.status === "error" && <p className="text-sm text-red-700">{it.error}</p>}
                  {it.warning && <p className="text-xs text-amber-800">⚠ {it.warning}</p>}
                  <input
                    aria-label={`What does ${KIND_WORD[it.kind].toLowerCase()} ${i + 1} show?`}
                    aria-invalid={missing || undefined}
                    value={it.caption}
                    maxLength={300}
                    onChange={(e) => update(it.id, { caption: e.target.value })}
                    placeholder="What does it show?"
                    className={`mt-1 h-9 w-full rounded-md border bg-paper px-2 text-sm outline-none focus:border-forest-600 ${missing ? "border-red-600" : "border-line"}`}
                  />
                  {missing && <p className="mt-0.5 text-xs text-red-700">Say what this shows</p>}
                  {it.kind === "audio" && <audio controls preload="none" src={it.previewUrl} className="mt-1 h-9 w-full" aria-label={`Sound ${i + 1}`} />}
                </div>
                <button
                  type="button"
                  onClick={() => set(latest.current.filter((x) => x.id !== it.id))}
                  aria-label={`Remove ${KIND_WORD[it.kind].toLowerCase()} ${i + 1}`}
                  className="h-7 w-7 shrink-0 rounded-full text-muted hover:bg-wash hover:text-red-700"
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => pick.current?.click()}
          className="inline-flex h-9 items-center rounded-full border border-line bg-paper px-4 text-sm font-medium hover:bg-wash"
        >
          🎞 Add photo, video or sound
        </button>
        <button
          type="button"
          onClick={() => setChoosing((c) => !c)}
          aria-expanded={choosing}
          className="inline-flex h-9 items-center rounded-full border border-line bg-paper px-4 text-sm font-medium hover:bg-wash"
        >
          🔗 Attach a sighting
        </button>
        <button
          type="button"
          onClick={() => setRecording((r) => !r)}
          aria-expanded={recording}
          disabled={recBusy}
          className="inline-flex h-9 items-center rounded-full border border-line bg-paper px-4 text-sm font-medium hover:bg-wash"
        >
          🎙 Record
        </button>
        <input
          ref={pick}
          type="file"
          multiple
          hidden
          accept="image/jpeg,image/png,image/webp,image/heic,video/mp4,video/quicktime,video/webm,audio/*"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      {choosing && (
        <div className="mt-3">
          <SightingChooser
            value={[]}
            placeholder="Find the sighting: a name or a place"
            onChange={(picked) => {
              const s = picked[picked.length - 1];
              if (!s) return;
              if (!latest.current.some((x) => x.kind === "sighting" && x.sighting?.id === s.id)) {
                set([
                  ...latest.current,
                  { id: crypto.randomUUID(), kind: "sighting", sighting: s, name: s.title, previewUrl: s.thumb ?? "", status: "done", progress: 100, caption: "", mime: "", size: 0 },
                ]);
              }
              setChoosing(false);
            }}
          />
        </div>
      )}
      {recording && (
        <div className="mt-3">
          <AudioInput
            key={round}
            value={null}
            onBusy={(b) => {
              setRecBusy(b);
              onBusy?.(b);
            }}
            hint="Hold the phone towards the sound, and keep still."
            onChange={(v) => {
              if (!v?.key) return;
              set([
                ...latest.current,
                { id: crypto.randomUUID(), kind: "audio", name: "recording", previewUrl: v.url, status: "done", progress: 100, caption: "", key: v.key, mime: v.mime ?? "audio/webm", size: v.size ?? 0 },
              ]);
              setRound((r) => r + 1);
              setRecording(false);
            }}
          />
        </div>
      )}
      <p className="mt-2 text-xs text-muted">Already a sighting? Attach it instead of uploading again.</p>
    </div>
  );
}

/** Uploads or a recording still going. */
export const filesBusy = (items: AnswerFileItem[]) => items.some((it) => it.status === "uploading");
