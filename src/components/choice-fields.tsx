"use client";

import { useState } from "react";
import { OTHER } from "@/lib/detail-fields";

const BOX =
  "h-10 w-full rounded-lg border border-line bg-paper px-3 text-sm outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-100";

/** Pick one from a short list, or "Other…" to type your own. */
export function ChoiceSelect({
  id,
  label,
  choices,
  value,
  onChange,
}: {
  id: string;
  label: string;
  choices: readonly string[];
  value: string;
  onChange: (v: string) => void;
}) {
  // A saved value that isn't in the list (typed earlier) opens with the "Other" box showing it.
  const [other, setOther] = useState(Boolean(value) && !choices.includes(value));
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        value={other ? OTHER : value}
        onChange={(e) => {
          const v = e.target.value;
          setOther(v === OTHER);
          onChange(v === OTHER ? "" : v);
        }}
        className={BOX}
      >
        <option value="">Choose…</option>
        {choices.map((c) => (
          <option key={c}>{c}</option>
        ))}
        <option>{OTHER}</option>
      </select>
      {other && (
        <input
          aria-label={`${label}, in your words`}
          value={value}
          maxLength={100}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type it"
          className={`${BOX} mt-2`}
          autoFocus
        />
      )}
    </div>
  );
}

/** Tick all that apply, plus "Other…" to add your own words. */
export function ChoiceChips({
  label,
  choices,
  value,
  onChange,
}: {
  label: string;
  choices: readonly string[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const extras = value.filter((v) => !choices.includes(v));
  const toggle = (c: string) => onChange(value.includes(c) ? value.filter((v) => v !== c) : [...value, c]);
  const add = () => {
    const v = draft.trim();
    if (v && !value.includes(v)) onChange([...value, v]);
    setDraft("");
    setTyping(false);
  };
  const chip = (on: boolean) =>
    `rounded-full border px-3 py-1 text-sm ${on ? "border-forest-600 bg-forest-600 text-white" : "border-line bg-paper text-ink hover:bg-wash"}`;
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">
        {label} <span className="font-normal text-muted">(tick all that apply)</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {[...choices, ...extras].map((c) => (
          <button key={c} type="button" aria-pressed={value.includes(c)} onClick={() => toggle(c)} className={chip(value.includes(c))}>
            {c}
          </button>
        ))}
        {typing ? (
          <span className="flex items-center gap-1">
            <input
              aria-label={`${label}, in your words`}
              value={draft}
              maxLength={60}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
              placeholder="Type it"
              className="h-8 w-36 rounded-full border border-line bg-paper px-3 text-sm outline-none focus:border-forest-600"
              autoFocus
            />
            <button type="button" onClick={add} className="text-sm font-medium text-forest-700 hover:underline">
              Add
            </button>
          </span>
        ) : (
          <button type="button" onClick={() => setTyping(true)} className={chip(false)}>
            {OTHER}
          </button>
        )}
      </div>
    </fieldset>
  );
}
