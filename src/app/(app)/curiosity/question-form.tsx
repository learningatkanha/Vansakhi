"use client";

import { useActionState, useState } from "react";
import { SightingChooser } from "@/components/sighting-chooser";
import { Button, Label } from "@/components/ui";
import { TOPICS, type Topic } from "@/lib/curiosity-topics";
import type { DaySighting } from "@/lib/journal";
import { saveQuestion, type FormState } from "./actions";

export type QuestionInitial = { id?: string; question: string; details: string; topics: Topic[]; sightings: DaySighting[] };

export function QuestionForm({ initial }: { initial: QuestionInitial }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveQuestion, {});
  const [question, setQuestion] = useState(initial.question);
  const [details, setDetails] = useState(initial.details);
  const [topics, setTopics] = useState<Topic[]>(initial.topics);
  const [sightings, setSightings] = useState<DaySighting[]>(initial.sightings);

  const input = { id: initial.id, question, details, topics, sightingIds: sightings.map((s) => s.id) };
  return (
    <form action={action} className="max-w-2xl space-y-7">
      <input type="hidden" name="input" value={JSON.stringify(input)} />
      <div>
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
        <legend className="mb-2 text-sm font-medium">Topics (choose any)</legend>
        <div className="flex flex-wrap gap-2">
          {TOPICS.map((t) => {
            const on = topics.includes(t.key);
            return (
              <button
                key={t.key}
                type="button"
                aria-pressed={on}
                onClick={() => setTopics((x) => (on ? x.filter((y) => y !== t.key) : [...x, t.key]))}
                className={`rounded-full border px-3 py-1 text-sm ${on ? "border-forest-600 bg-forest-50 font-medium text-forest-800" : "border-line bg-paper hover:bg-wash"}`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div>
        <p className="mb-1.5 text-sm font-medium">Sightings that raised it</p>
        {sightings.length === 0 && <p className="mb-2 text-sm text-muted">None yet. You can ask without one, too.</p>}
        <SightingChooser value={sightings} onChange={setSightings} />
      </div>
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      <Button type="submit" disabled={pending || question.trim().length < 5}>
        {pending ? "Saving…" : initial.id ? "Save changes" : "Ask the team"}
      </Button>
    </form>
  );
}
