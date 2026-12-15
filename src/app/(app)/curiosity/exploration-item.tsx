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
import type { AnswerFileItem } from "@/components/answer-files-input";

export type ShownItem = {
  file_key: string;
  media_type: "photo" | "video" | "audio" | "none";
  url: string | null;
  thumb: string | null;
  caption: string;
  credit?: string;
  link?: { href: string; label: string };
};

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
  evidence: (DaySighting & { caption: string | null; position: number })[]; // sightings attached, each with what it shows
  /** Photos, videos and sound, each with what it shows. */
  files: { id: string; file_key: string; media_type: "photo" | "video" | "audio"; url: string | null; thumb: string | null; caption: string; position: number }[];
  /** Everything to show, in the order it was arranged: uploaded files, and each attached sighting's own photos,
   * videos and sound (with "From the sighting: …"). Sightings with nothing to show come as a line with the link. */
  shown: ShownItem[];
  author: string; // for the "© Vansakhi · name" mark
};

const CONF_LOOK: Record<Confidence, string> = {
  established: "bg-forest-600 text-white",
  likely: "bg-forest-50 text-forest-800 ring-1 ring-inset ring-forest-100",
  hunch: "bg-meadow-50 text-meadow-800 ring-1 ring-inset ring-meadow-100",
};

/** The answer's files and sightings as the edit form lists them, in the order they were arranged. */
function editList(e: ExplorationView): AnswerFileItem[] {
  const files = e.files.map((f) => ({
    order: f.position,
    item: {
      id: f.id,
      mediaId: f.id,
      kind: f.media_type,
      name: f.file_key.split("/").pop() ?? "file",
      previewUrl: (f.media_type === "photo" ? f.thumb : null) ?? f.url ?? "",
      status: "done",
      progress: 100,
      caption: f.caption,
      mime: "",
      size: 0,
    } satisfies AnswerFileItem,
  }));
  const sightings = e.evidence.map((s) => ({
    order: s.position,
    item: {
      id: `sighting-${s.id}`,
      kind: "sighting",
      sighting: s,
      name: s.title,
      previewUrl: s.thumb ?? "",
      status: "done",
      progress: 100,
      caption: s.caption ?? "",
      mime: "",
      size: 0,
    } satisfies AnswerFileItem,
  }));
  return [...files, ...sightings].sort((a, b) => a.order - b.order).map((x) => x.item);
}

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
            files: editList(e),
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
    <article id={`answer-${e.id}`} className={`scroll-mt-24 rounded-xl border bg-paper p-4 sm:p-5 ${e.pinned ? "border-forest-600 ring-1 ring-forest-600" : "border-line"}`}>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          {e.pinned && <span className="specimen-tag bg-forest-700 text-white">★ Best so far</span>}
          {e.body.trim() ? (
            <span className={`specimen-tag ${CONF_LOOK[e.confidence]}`}>{confidenceLabel(e.confidence)}</span>
          ) : (
            // Only evidence so far: the captions under each photo, video or sighting carry the words.
            <span className="specimen-tag border border-line bg-paper text-muted">No answer yet</span>
          )}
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
      {e.body.trim() && <div className="mt-3 whitespace-pre-line font-serif text-[17px] leading-relaxed">{e.body}</div>}
      {e.shown.some((f) => f.media_type === "photo" || f.media_type === "video") && (
        <div className="mt-4">
          <Gallery items={e.shown.filter((f) => f.media_type === "photo" || f.media_type === "video")} title={e.body.slice(0, 80)} credit={e.author} />
        </div>
      )}
      {e.shown.some((f) => f.media_type === "audio" || f.media_type === "none") && (
        <ul className="mt-3 space-y-2">
          {e.shown
            .filter((f) => f.media_type === "audio" || f.media_type === "none")
            .map((f) => (
              <li key={f.file_key} className="rounded-lg border border-line p-2">
                {f.media_type === "audio" && <audio controls preload="none" src={f.url ?? undefined} className="h-10 w-full" aria-label={f.caption} />}
                <p className="mt-1 px-1 text-sm">{f.caption}</p>
                {f.link && (
                  <Link href={f.link.href} className="px-1 text-xs text-forest-700 hover:underline">
                    {f.link.label} ↗
                  </Link>
                )}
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
