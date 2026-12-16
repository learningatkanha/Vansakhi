"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { preloadPhotoCheck } from "@/lib/photo-check";
import { kindOf, readPhotoData, uploadFile, videoWarning } from "@/lib/upload-client";

export type UploadItem = {
  id: string;
  name: string;
  kind: "photo" | "video";
  previewUrl: string;
  status: "uploading" | "done" | "error";
  progress: number;
  key?: string;
  mime: string;
  size: number;
  takenAt?: string; // ISO
  lat?: number;
  lng?: number;
  error?: string;
  warning?: string; // e.g. an HEVC video that won't play on computers
  flagged?: boolean; // held for the admin by the on-device photo check
  thumbKey?: string; // the small preview for cards
  mediaId?: string; // set for photos already saved with the sighting (when editing)
};

export function MediaUploader({
  onChange,
  initial = [],
  extraButton,
}: {
  onChange: (items: UploadItem[]) => void;
  initial?: UploadItem[];
  /** One more button for the same row, such as recording a sound on a sighting. */
  extraButton?: ReactNode;
}) {
  const [items, setItems] = useState<UploadItem[]>(initial);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const latest = useRef<UploadItem[]>(initial);

  // Get the on-device photo check ready while the person fills in the form.
  useEffect(() => {
    void preloadPhotoCheck();
  }, []);

  function update(id: string, patch: Partial<UploadItem>) {
    latest.current = latest.current.map((it) => (it.id === id ? { ...it, ...patch } : it));
    setItems(latest.current);
    onChange(latest.current);
  }

  function remove(id: string) {
    latest.current = latest.current.filter((it) => it.id !== id);
    setItems(latest.current);
    onChange(latest.current);
  }

  async function addFiles(files: FileList | File[]) {
    for (const file of Array.from(files)) {
      const kind = kindOf(file);
      if (!kind) continue;
      const id = crypto.randomUUID();
      const item: UploadItem = {
        id, name: file.name, kind, previewUrl: URL.createObjectURL(file),
        status: "uploading", progress: 0, mime: file.type, size: file.size,
      };
      latest.current = [...latest.current, item];
      setItems(latest.current);
      onChange(latest.current);
      void upload(id, file, kind);
      if (kind === "video") void videoWarning(file).then((warning) => warning && update(id, { warning }));
    }
  }

  async function upload(id: string, file: File, kind: "photo" | "video") {
    try {
      // Read the photo's date and GPS first, so the form can fill them in while the upload runs.
      if (kind === "photo") update(id, await readPhotoData(file));
      const done = await uploadFile(file, (progress) => update(id, { progress }));
      update(id, { status: "done", progress: 100, key: done.key, mime: done.mime, size: done.size, flagged: done.flagged, thumbKey: done.thumbKey });
    } catch (e) {
      update(id, { status: "error", error: e instanceof Error ? e.message : "Upload failed." });
    }
  }

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); void addFiles(e.dataTransfer.files); }}
        onClick={() => inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-8 text-center text-sm transition-colors ${
          dragging ? "border-forest-600 bg-forest-50" : "border-line hover:border-forest-600"
        }`}
      >
        <p className="font-medium">Drop photos or videos here, or click to choose</p>
        <p className="mt-1 text-xs text-muted">Photos are kept sharp (up to 12 megapixels) · videos up to 100 MB</p>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,video/mp4,video/quicktime,video/webm"
          multiple
          hidden
          onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ""; }}
        />
      </div>

      {/* Straight to the phone's own camera app, with its full quality (on a computer these just pick a file). */}
      <div className="mt-2 flex flex-wrap gap-2">
        {(
          [
            ["📷 Take a photo", "image/*"],
            ["🎥 Record a video", "video/*"],
          ] as const
        ).map(([label, accept]) => (
          <label
            key={accept}
            className="inline-flex h-9 cursor-pointer items-center rounded-full border border-line bg-paper px-4 text-sm font-medium hover:bg-wash"
          >
            {label}
            <input
              type="file"
              accept={accept}
              capture="environment"
              className="sr-only"
              onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ""; }}
            />
          </label>
        ))}
        {extraButton}
      </div>

      {items.length > 0 && (
        <ul className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4">
          {items.map((it) => (
            <li key={it.id} className="relative overflow-hidden rounded-lg border border-line bg-wash">
              {!it.previewUrl ? (
                <div className="aspect-square w-full" />
              ) : it.kind === "photo" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={it.previewUrl} alt={it.name} className="aspect-square w-full object-cover" />
              ) : (
                <video src={it.previewUrl} muted className="aspect-square w-full object-cover" />
              )}
              <button
                type="button"
                onClick={() => remove(it.id)}
                aria-label={`Remove ${it.name}`}
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-xs text-white"
              >
                ✕
              </button>
              <div className="absolute inset-x-0 bottom-0 bg-black/55 px-2 py-1 text-[11px] text-white">
                {it.status === "uploading" && `Uploading ${it.progress}%`}
                {it.status === "done" && (it.flagged ? "Held for review" : it.warning ? "⚠ May not play" : it.kind === "video" ? "▶ Video ready" : "Ready")}
                {it.status === "error" && <span className="text-red-200">{it.error}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}

      {items.some((it) => it.flagged) && (
        <p className="mt-3 rounded-lg bg-meadow-50 px-3 py-2 text-sm text-meadow-800">
          A photo was held for review by the automatic check. Only you and the admin can see it until the admin looks at it.
        </p>
      )}

      {items.some((it) => it.warning) && (
        <ul className="mt-3 space-y-2">
          {items
            .filter((it) => it.warning)
            .map((it) => (
              <li key={it.id} className="rounded-lg border border-amber-500 bg-amber-50 p-2.5 text-sm text-amber-900">
                <span className="font-medium">⚠ {it.name}:</span> {it.warning}{" "}
                <button type="button" onClick={() => remove(it.id)} className="font-medium underline">
                  Remove it
                </button>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
