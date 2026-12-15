"use client";

import { useActionState, useState } from "react";
import { suggestTopics } from "@/lib/curiosity-topics";
import { SightingChooser } from "@/components/sighting-chooser";
import { useLeaveWarning } from "@/components/use-leave-warning";
import { Button, Label } from "@/components/ui";
import { TOPICS, type Topic } from "@/lib/curiosity-topics";
import type { DaySighting } from "@/lib/journal";
import { saveQuestion, type FormState } from "./actions";

export type QuestionInitial = {
  id?: string;
  question: string;
  details: string;
  topics: Topic[];
  noticedAt?: string; // ISO, when editing
  sightings: DaySighting[];
};

/** An ISO time as the value of a datetime-local box, in the device's own time (India for the team). */
function localValue(iso: string) {
  const d = new Date(iso);
  return new Date(+d - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function QuestionForm({ initial }: { initial: QuestionInitial }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveQuestion, {});
  const [unsaved, setUnsaved] = useState(false);
  useLeaveWarning(unsaved);
  const [question, setQuestion] = useState(initial.question);
  const [details, setDetails] = useState(initial.details);
  const [chosen, setChosen] = useState<Topic[]>(initial.topics);
  // Until someone taps a topic, the topics follow the question's words. Saved questions keep theirs.
  const [topicsTouched, setTopicsTouched] = useState(Boolean(initial.id) && initial.topics.length > 0);
  const [sightings, setSightings] = useState<DaySighting[]>(initial.sightings);
  const [noticed, setNoticed] = useState<string | null>(initial.noticedAt ? localValue(initial.noticedAt) : null);
  const [now] = useState(() => localValue(new Date().toISOString()));

  const typed = `${question} ${details}`.trim();
  const topics: Topic[] = topicsTouched ? chosen : typed.length >= 5 ? suggestTopics(typed) : [];
  // When it was noticed: what the person set; else the earliest linked sighting's time; else now.
  const earliest = sightings.map((s) => s.at).filter((t): t is string => Boolean(t)).sort()[0];
  const noticedValue = noticed ?? (earliest ? localValue(earliest) : now);

  const input = {
    id: initial.id,
    question,
    details,
    topics,
    noticedAt: noticed ? new Date(noticed).toISOString() : undefined,
    sightingIds: sightings.map((s) => s.id),
  };
  return (
    <form action={action} onChange={() => setUnsaved(true)} onSubmit={() => setUnsaved(false)} className="max-w-2xl space-y-7">
      <input type="hidden" name="input" value={JSON.stringify(input)} />
      {/* At the top too, where it's seen; the one at the end stays for after the sightings. */}
      <div className="flex justify-end">
        <Button type="submit" disabled={pending || question.trim().length < 5} className="h-9 px-4">
          {pending ? "Saving…" : initial.id ? "Save" : "Ask the team"}
        </Button>
      </div>
      <div className="-mt-4">
        <Label htmlFor="q">Your question</Label>
        <textarea
          id="q"
          value={question}
          maxLength={300}
          rows={2}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Why do stone-curlews hunt near car headlights?"
          className="w-full resize-none border-b-2 border-line bg-transparent pb-1 font-serif text-2xl font-semibold leading-snug outline-none placeholder:font-normal placeholder:text-muted/70 focus:border-forest-600"
        />
      </div>
      <div>
        <Label htmlFor="details">What made you wonder? (optional)</Label>
        <textarea
          id="details"
          value={details}
          maxLength={5000}
          rows={4}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="It kept walking along the road in the light, picking at the ground…"
          className="w-full rounded-lg border border-line bg-paper p-3 outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-100"
        />
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Topics</legend>
        <p className="mb-2 text-xs text-muted">
          {topicsTouched ? "Tap to add or remove a topic." : "Filled in from your question as you type. Tap to change them."}
        </p>
        <div className="flex flex-wrap gap-2">
          {TOPICS.map((t) => {
            const on = topics.includes(t.key);
            return (
              <button
                key={t.key}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setChosen(on ? topics.filter((y) => y !== t.key) : [...topics, t.key]);
                  setTopicsTouched(true);
                }}
                className={`rounded-full border px-3 py-1 text-sm ${on ? "border-forest-600 bg-forest-50 font-medium text-forest-800" : "border-line bg-paper hover:bg-wash"}`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div>
        <Label htmlFor="noticed">When did you notice it?</Label>
        <input
          id="noticed"
          type="datetime-local"
          value={noticedValue}
          max={now}
          onChange={(e) => setNoticed(e.target.value || null)}
          className="h-10 rounded-lg border border-line bg-paper px-3 text-sm outline-none focus:border-forest-600"
        />
        <p className="mt-1 text-xs text-muted">
          {noticed ? (initial.id ? "Change it if you noticed it another time." : "Set by you.") : earliest ? "Taken from the sighting. Change it if you noticed it another time." : "Now, unless you noticed it earlier."}
        </p>
      </div>
      <div>
        <p className="mb-1.5 text-sm font-medium">Sightings</p>
        <p className="mb-2 text-sm text-muted">
          {sightings.length === 0 ? "The sightings this is about. They show at the top. You can ask without one, too." : "They show at the top."}
        </p>
        <SightingChooser value={sightings} onChange={setSightings} />
      </div>
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      <Button type="submit" disabled={pending || question.trim().length < 5}>
        {pending ? "Saving…" : initial.id ? "Save changes" : "Ask the team"}
      </Button>
    </form>
  );
}
