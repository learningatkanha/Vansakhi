"use client";

import Link from "next/link";
import { useState } from "react";
import { confidenceLabel, type Confidence } from "@/lib/curiosity-topics";
import type { DaySighting } from "@/lib/journal";
import { deleteExploration, pinExploration } from "./actions";
import { ExplorationForm } from "./exploration-form";
import { ReportButton } from "@/components/report-button";
import { Gallery } from "@/app/(app)/observations/[id]/gallery";
import { DELETE_BUTTON, EDIT_BUTTON } from "@/lib/action-styles";

export type ExplorationView = {
  id: string;
  body: string;
  sources: string | null;
  confidence: Confidence;
  byLine: string; // "Ramesh, 20 Nov 2026"
  mine: boolean;
  canEdit: boolean; // the author, or the admin
  adminEdited: string | null; // "1 Dec 2026" when the admin changed it
  canDelete: boolean;
  pinned: boolean; // "Best so far"
  canPin: boolean; // researchers and the admin
  evidence: (DaySighting & { caption: string | null })[]; // sightings attached, each with what it shows
  /** Photos, videos and sound, each with what it shows. */
  files: { id: string; file_key: string; media_type: "photo" | "video" | "audio"; url: string | null; thumb: string | null; caption: string }[];
  author: string; // for the "© Vansakhi · name" mark
};

const CONF_LOOK: Record<Confidence, string> = {
  established: "bg-forest-600 text-white",
  likely: "bg-forest-50 text-forest-800 ring-1 ring-inset ring-forest-100",
  hunch: "bg-meadow-50 text-meadow-800 ring-1 ring-inset ring-meadow-100",
};

/** One exploration: what someone found, how solid it is, sources and evidence; editable by its author. */
export function ExplorationItem({ questionId, e }: { questionId: string; e: ExplorationView }) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <div className="rounded-xl border border-forest-600 bg-paper p-4">
        <ExplorationForm
          questionId={questionId}
          initial={{
            id: e.id,
            body: e.body,
            sources: e.sources ?? "",
            confidence: e.confidence,
            files: [
              ...e.files.map((f) => ({
              id: f.id,
              mediaId: f.id,
              kind: f.media_type,
              name: f.file_key.split("/").pop() ?? "file",
              previewUrl: (f.media_type === "photo" ? f.thumb : null) ?? f.url ?? "",
              status: "done" as const,
              progress: 100,
              caption: f.caption,
              mime: "",
              size: 0,
            })),
              ...e.evidence.map((s) => ({
                id: `sighting-${s.id}`,
                kind: "sighting" as const,
                sighting: s,
                name: s.title,
                previewUrl: s.thumb ?? "",
                status: "done" as const,
                progress: 100,
                caption: s.caption ?? "",
                mime: "",
                size: 0,
              })),
            ],
          }}
          onDone={() => setEditing(false)}
        />
      </div>
    );
  }
  const sources = (e.sources ?? "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  return (
    <article className={`rounded-xl border bg-paper p-4 sm:p-5 ${e.pinned ? "border-forest-600 ring-1 ring-forest-600" : "border-line"}`}>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          {e.pinned && <span className="specimen-tag bg-forest-700 text-white">★ Best so far</span>}
          <span className={`specimen-tag ${CONF_LOOK[e.confidence]}`}>{confidenceLabel(e.confidence)}</span>
          <span className="text-sm text-muted">{e.byLine}</span>
        </div>
        {(e.canEdit || e.canDelete) && (
          <div className="flex shrink-0 items-center gap-2">
            {e.canEdit && (
              <button type="button" onClick={() => setEditing(true)} className={EDIT_BUTTON}>
                <span aria-hidden className="mr-1">✎</span>Edit answer
              </button>
            )}
            {e.canDelete && (
              <form
                action={deleteExploration}
                onSubmit={(ev) => {
                  if (!confirm("Delete this answer? This can't be undone.")) ev.preventDefault();
                }}
              >
                <input type="hidden" name="id" value={e.id} />
                <input type="hidden" name="questionId" value={questionId} />
                <button type="submit" className={DELETE_BUTTON}>
                  Delete answer
                </button>
              </form>
            )}
          </div>
        )}
      </div>
      {e.adminEdited && <p className="mt-1 text-xs text-muted">Edited by the admin, {e.adminEdited}</p>}
      <div className="mt-3 whitespace-pre-line font-serif text-[17px] leading-relaxed">{e.body}</div>
      {e.files.some((f) => f.media_type !== "audio") && (
        <div className="mt-4">
          <Gallery items={e.files.filter((f) => f.media_type !== "audio")} title={e.body.slice(0, 80)} credit={e.author} />
        </div>
      )}
      {e.files.some((f) => f.media_type === "audio") && (
        <ul className="mt-3 space-y-2">
          {e.files
            .filter((f) => f.media_type === "audio")
            .map((f) => (
              <li key={f.id} className="rounded-lg border border-line p-2">
                <audio controls preload="none" src={f.url ?? undefined} className="h-10 w-full" aria-label={f.caption} />
                <p className="mt-1 px-1 text-sm">{f.caption}</p>
              </li>
            ))}
        </ul>
      )}
      {e.evidence.length > 0 && (
        <div className="mt-4">
          <p className="text-sm font-medium">Sightings that show this</p>
          <ul className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {e.evidence.map((s) => (
              <li key={s.id}>
                <Link href={`/observations/${s.id}`} className="block overflow-hidden rounded-md border border-line bg-paper hover:border-forest-600">
                  {s.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.thumb} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
                  ) : (
                    <div className="aspect-[4/3] bg-wash" />
                  )}
                  <span className="block px-2 py-1.5">
                    <span className="block truncate font-serif text-sm font-semibold">{s.title}</span>
                    <span className="block truncate text-xs text-muted">
                      {s.by ? `${s.by}'s sighting` : "Your sighting"} · {s.when}
                    </span>
                  </span>
                  {s.caption && <span className="block border-t border-line px-2 py-1.5 text-sm leading-snug">{s.caption}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {sources.length > 0 && (
        <div className="mt-3 text-sm">
          <p className="font-medium">Sources</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted">
            {sources.map((s, i) => (
              <li key={i} className="break-words">
                {/^https?:\/\/\S+$/.test(s) ? (
                  <a href={s} target="_blank" rel="noopener noreferrer" className="text-forest-700 hover:underline">
                    {s}
                  </a>
                ) : (
                  s
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!e.mine && (
        <div className="mt-3">
          <ReportButton targetType="exploration" targetId={e.id} />
        </div>
      )}
      {e.canPin && (
        <div className="mt-4 border-t border-line pt-3 text-sm">
          <form action={pinExploration}>
            <input type="hidden" name="questionId" value={questionId} />
            <input type="hidden" name="id" value={e.pinned ? "" : e.id} />
            <button type="submit" className="font-medium text-forest-700 hover:underline">
              {e.pinned ? "Unpin" : "★ Pin as best so far"}
            </button>
          </form>
        </div>
      )}
    </article>
  );
}
