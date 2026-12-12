"use client";

import Link from "next/link";
import { useState } from "react";
import { confidenceLabel, type Confidence } from "@/lib/curiosity-topics";
import type { DaySighting } from "@/lib/journal";
import { deleteExploration, pinExploration } from "./actions";
import { ExplorationForm } from "./exploration-form";
import { ReportButton } from "@/components/report-button";
import { Gallery } from "@/app/(app)/observations/[id]/gallery";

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
  evidence: DaySighting[];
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
            sightings: e.evidence,
            files: e.files.map((f) => ({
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
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {e.pinned && <span className="specimen-tag bg-forest-700 text-white">★ Best so far</span>}
        <span className={`specimen-tag ${CONF_LOOK[e.confidence]}`}>{confidenceLabel(e.confidence)}</span>
        <span className="text-sm text-muted">{e.byLine}</span>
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
      {e.evidence.length > 0 && (
        <div className="mt-3">
          <p className="text-sm font-medium">Sightings as evidence</p>
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {e.evidence.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/observations/${s.id}`}
                  className="flex items-center gap-2 rounded-full border border-line py-1 pl-1 pr-3 text-sm hover:border-forest-600"
                >
                  {s.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.thumb} alt="" className="h-7 w-7 rounded-full object-cover" />
                  ) : (
                    <span className="h-7 w-7 rounded-full bg-wash" />
                  )}
                  {s.title}
                </Link>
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
      {(e.canEdit || e.canDelete || e.canPin) && (
        <div className="mt-4 flex flex-wrap gap-4 border-t border-line pt-3 text-sm">
          {e.canPin && (
            <form action={pinExploration}>
              <input type="hidden" name="questionId" value={questionId} />
              <input type="hidden" name="id" value={e.pinned ? "" : e.id} />
              <button type="submit" className="font-medium text-forest-700 hover:underline">
                {e.pinned ? "Unpin" : "★ Pin as best so far"}
              </button>
            </form>
          )}
          {e.canEdit && (
            <button type="button" onClick={() => setEditing(true)} className="font-medium text-forest-700 hover:underline">
              Edit
            </button>
          )}
          {e.canDelete && (
            <form
              action={deleteExploration}
              onSubmit={(ev) => {
                if (!confirm("Delete this exploration? This can't be undone.")) ev.preventDefault();
              }}
            >
              <input type="hidden" name="id" value={e.id} />
              <input type="hidden" name="questionId" value={questionId} />
              <button type="submit" className="text-red-700 hover:underline">
                Delete
              </button>
            </form>
          )}
        </div>
      )}
    </article>
  );
}
