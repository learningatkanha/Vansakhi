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

/** Choices, plain or in labelled groups ("Sky", "Rain"…). */
export type ChoiceGroups = readonly string[] | readonly { group: string; items: readonly string[] }[];
const groupsOf = (c: ChoiceGroups) =>
  (c.length && typeof c[0] === "string" ? [{ group: "", items: c as readonly string[] }] : (c as { group: string; items: readonly string[] }[]));

/**
 * Tick all that apply, in a drop-down: closed it reads like a select ("Sunny, Cold, Breezy"); open it's a short
 * checklist, in groups if given, with "Other…" to add your own words.
 */
export function MultiSelect({
  id,
  label,
  choices,
  value,
  onChange,
}: {
  id: string;
  label: string;
  choices: ChoiceGroups;
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const groups = groupsOf(choices);
  const known = groups.flatMap((g) => g.items);
  const extras = value.filter((v) => !known.includes(v));
  const toggle = (c: string) => onChange(value.includes(c) ? value.filter((v) => v !== c) : [...value, c]);
  const add = () => {
    const v = draft.trim();
    if (v && !value.includes(v)) onChange([...value, v]);
    setDraft("");
  };
  const tick = (c: string) => (
    <label key={c} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-wash">
      <input type="checkbox" checked={value.includes(c)} onChange={() => toggle(c)} className="h-4 w-4 accent-forest-600" />
      {c}
    </label>
  );
  return (
    <div
      className="relative"
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      onBlur={(e) => {
        // Close when focus leaves the whole drop-down.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <span id={`${id}-label`} className="mb-1.5 block text-sm font-medium">
        {label} <span className="font-normal text-muted">(tick all that apply)</span>
      </span>
      <button
        id={id}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-labelledby={`${id}-label`}
        onClick={() => setOpen((o) => !o)}
        className={`${BOX} flex items-center justify-between text-left`}
      >
        <span className={`truncate ${value.length ? "" : "text-muted"}`}>{value.length ? value.join(", ") : "Choose…"}</span>
        <span aria-hidden className="ml-2 text-muted">
          ▾
        </span>
      </button>
      {open && (
        <div role="group" aria-label={label} className="absolute z-20 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border border-line bg-paper p-2 text-sm shadow-lg">
          {groups.map((g) => (
            <div key={g.group || "all"} className="mb-1">
              {g.group && <p className="px-1.5 pt-1 text-xs text-muted">{g.group}</p>}
              <div className="grid grid-cols-2 gap-x-2">{g.items.map(tick)}</div>
            </div>
          ))}
          {extras.length > 0 && <div className="mb-1 grid grid-cols-2 gap-x-2 border-t border-line pt-1">{extras.map(tick)}</div>}
          <div className="mt-1 flex items-center gap-2 border-t border-line pt-2">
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
              placeholder="Other… type it"
              className="h-8 min-w-0 flex-1 rounded-md border border-line bg-paper px-2 text-sm outline-none focus:border-forest-600"
            />
            <button type="button" onClick={add} className="text-sm font-medium text-forest-700 hover:underline">
              Add
            </button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-md bg-forest-600 px-3 py-1 text-sm font-medium text-white">
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
