"use client";

import { useActionState, useState } from "react";
import { AnswerFilesInput, filesBusy, type AnswerFileItem } from "@/components/answer-files-input";
import { useLeaveWarning } from "@/components/use-leave-warning";
import { Button, Label } from "@/components/ui";
import { CONFIDENCE, type Confidence } from "@/lib/curiosity-topics";
import { saveExploration, type FormState } from "./actions";

export type ExplorationInitial = {
  id?: string;
  body: string;
  sources: string;
  confidence: Confidence;
  files: AnswerFileItem[];
};

const EMPTY: ExplorationInitial = { body: "", sources: "", confidence: "hunch", files: [] };

/** Add what you found (or edit your own exploration). */
export function ExplorationForm({
  questionId,
  initial = EMPTY,
  onDone,
}: {
  questionId: string;
  initial?: ExplorationInitial;
  onDone?: () => void;
}) {
  const [body, setBody] = useState(initial.body);
  const [sources, setSources] = useState(initial.sources);
  const [confidence, setConfidence] = useState<Confidence>(initial.confidence);
  const [files, setFiles] = useState<AnswerFileItem[]>(initial.files);
  const [showMissing, setShowMissing] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  useLeaveWarning(unsaved);
  const [recBusy, setRecBusy] = useState(false);
  const [filesRound, setFilesRound] = useState(0); // a fresh file list after posting a new answer
  const uploading = filesBusy(files) || recBusy;
  const missingCaption = files.some((f) => !f.caption.trim());
  // Something to post: words, or at least one photo, video, sound or sighting (no need to type filler).
  const nothing = !body.trim() && files.length === 0;
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, fd) => {
    const result = await saveExploration(prev, fd);
    if (result.done) {
      setUnsaved(false);
      if (!initial.id) {
        setBody("");
        setSources("");
        setConfidence("hunch");
        setFiles([]);
        setShowMissing(false);
        setFilesRound((r) => r + 1);
      }
      onDone?.();
    }
    return result;
  }, {});

  const input = {
    id: initial.id,
    questionId,
    body,
    sources,
    confidence,
    // `at`: where each sits in the list, so the posted answer shows them in the same order.
    sightings: files.flatMap((f, at) => (f.kind === "sighting" && f.sighting ? [{ id: f.sighting.id, caption: f.caption, at }] : [])),
    files: files.flatMap((f, at) =>
      f.status === "done" && f.kind !== "sighting"
        ? [{ mediaId: f.mediaId, key: f.key, kind: f.kind, mime: f.mime, size: f.size, flagged: f.flagged, thumbKey: f.thumbKey, caption: f.caption, at }]
        : [],
    ),
  };
  return (
    <form
      action={action}
      onSubmit={(e) => {
        // Every file must say what it shows: stop here and mark the empty ones.
        if (missingCaption) {
          e.preventDefault();
          setShowMissing(true);
        }
      }}
      onChange={() => setUnsaved(true)}
      className="space-y-5"
    >
      {initial.id && (
        // Save at the top too, so a long answer doesn't need scrolling to the end.
        <div className="flex justify-end gap-3">
          {onDone && (
            <button type="button" onClick={onDone} className="text-sm text-muted hover:underline">
              Cancel
            </button>
          )}
          <Button type="submit" disabled={pending || uploading || nothing} className="h-9 px-4">
            {pending ? "Saving…" : "Save"}
          </Button>
        </div>
      )}
      <input type="hidden" name="input" value={JSON.stringify(input)} />
      <div>
        <Label htmlFor={`body-${initial.id ?? "new"}`}>What did you find, or what do you think?</Label>
        <textarea
          id={`body-${initial.id ?? "new"}`}
          value={body}
          rows={6}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Car lights draw moths and beetles to the road at night, and stone-curlews feed on them…"
          className="w-full rounded-lg border border-line bg-paper p-3 font-serif text-[17px] leading-relaxed outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-100"
        />
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">How solid is it?</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {CONFIDENCE.map((c) => {
            const on = confidence === c.key;
            return (
              <button
                key={c.key}
                type="button"
                aria-pressed={on}
                onClick={() => setConfidence(c.key)}
                className={`rounded-lg border p-2.5 text-left text-sm ${on ? "border-forest-600 bg-forest-50" : "border-line bg-paper hover:bg-wash"}`}
              >
                <span className={`block font-medium ${on ? "text-forest-800" : ""}`}>{c.label}</span>
                <span className="block text-xs text-muted">{c.hint}</span>
              </button>
            );
          })}
        </div>
      </fieldset>
      <AnswerFilesInput
        key={filesRound}
        initial={initial.files}
        onChange={(f) => {
          setFiles(f);
          if (f.length !== files.length) setUnsaved(true);
        }}
        showMissing={showMissing}
        onBusy={setRecBusy}
      />
      <div>
        <Label htmlFor={`sources-${initial.id ?? "new"}`}>Sources (optional)</Label>
        <textarea
          id={`sources-${initial.id ?? "new"}`}
          value={sources}
          rows={2}
          onChange={(e) => setSources(e.target.value)}
          placeholder="One per line: a link, a book or paper, or 'Field knowledge from Ramesh, guide for 20 years'"
          className="w-full rounded-lg border border-line bg-paper p-3 text-sm outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-100"
        />
      </div>
      {showMissing && missingCaption && <p className="text-sm text-red-700">Say what each photo, video, sound or sighting shows.</p>}
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending || uploading || nothing}>
          {pending ? "Saving…" : uploading ? "Waiting for uploads…" : initial.id ? "Save changes" : "Add your answer"}
        </Button>
        {initial.id && onDone && (
          <button type="button" onClick={onDone} className="text-sm text-muted hover:underline">
            Cancel
          </button>
        )}
        {nothing && !pending && <span className="text-sm text-muted">Write an answer, or add a photo, video, sound or sighting.</span>}
      </div>
    </form>
  );
}
