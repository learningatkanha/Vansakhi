"use client";

import { useState } from "react";
import { AudioInput } from "./audio-input";

/** A recording of a call or sound on a sighting: already saved (mediaId) or just uploaded. */
export type CallItem = { mediaId?: string; key: string; mime: string; size: number; url: string };

/**
 * The "Calls and sounds" part of the sighting form: record a call there and then, or upload one (a voice memo,
 * a clip from a call app), listen back, and remove any you don't want. Several are allowed.
 */
export function CallsInput({
  calls,
  onChange,
  onBusy,
}: {
  calls: CallItem[];
  onChange: (calls: CallItem[]) => void;
  onBusy: (busy: boolean) => void;
}) {
  // A fresh recorder after each saved recording, so it's ready for the next.
  const [round, setRound] = useState(0);
  return (
    <div className="space-y-3">
      {calls.length > 0 && (
        <ul className="space-y-2">
          {calls.map((c, i) => (
            <li key={c.mediaId ?? c.key} className="flex items-center gap-2">
              <audio controls src={c.url} preload="none" className="h-10 min-w-0 flex-1" aria-label={`Recording ${i + 1}`} />
              <button
                type="button"
                onClick={() => onChange(calls.filter((x) => x !== c))}
                className="shrink-0 text-sm text-muted hover:text-red-700 hover:underline"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <AudioInput
        key={round}
        value={null}
        onBusy={onBusy}
        hint="Hold the phone towards the sound, and keep still. Several recordings are fine."
        onChange={(v) => {
          if (!v?.key) return;
          onChange([...calls, { key: v.key, mime: v.mime ?? "audio/webm", size: v.size ?? 0, url: v.url }]);
          setRound((r) => r + 1);
        }}
      />
    </div>
  );
}
