"use client";

import { useEffect, useState } from "react";
import { Input } from "@/components/ui";
import type { DaySighting } from "@/lib/journal";
import { findSightings } from "@/app/(app)/journal/actions";

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** Choose sightings from any day, anyone's: chosen ones as chips, plus a search box with photos. */
export function SightingChooser({
  value,
  onChange,
  placeholder = "Find a sighting by name or place, anyone's",
}: {
  value: DaySighting[];
  onChange: (next: DaySighting[]) => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<DaySighting[] | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    let live = true;
    const t = setTimeout(() => {
      findSightings(query.trim(), today())
        .then((list) => live && setFound(list))
        .catch(() => live && setFound([]));
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [query, open]);

  const toggle = (s: DaySighting) => onChange(value.some((x) => x.id === s.id) ? value.filter((x) => x.id !== s.id) : [...value, s]);
  const thumb = (s: DaySighting, size: string) =>
    s.thumb ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={s.thumb} alt="" className={`${size} shrink-0 object-cover`} />
    ) : (
      <span className={`${size} shrink-0 bg-wash`} />
    );

  return (
    <div>
      {value.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {value.map((s) => (
            <li key={s.id} className="flex items-center gap-2 rounded-full border border-forest-600 bg-forest-50 py-1 pl-1 pr-3 text-sm">
              {thumb(s, "h-7 w-7 rounded-full")}
              <span className="max-w-48 truncate">{s.title}</span>
              <button type="button" aria-label={`Remove ${s.title}`} onClick={() => toggle(s)} className="text-muted hover:text-red-700">
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="relative">
        <Input
          type="search"
          value={query}
          autoComplete="off"
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        />
        {open && (
          <ul className="absolute inset-x-0 top-11 z-20 max-h-72 overflow-y-auto rounded-lg border border-line bg-paper p-1.5 shadow-lg">
            {found === null && <li className="p-1.5 text-sm text-muted">Looking…</li>}
            {found?.length === 0 && <li className="p-1.5 text-sm text-muted">No sightings match.</li>}
            {!!found?.length && !query.trim() && (
              <li className="px-1.5 pb-1 text-xs text-muted">All {found.length} sightings, closest dates first. Type a name or place to narrow it down.</li>
            )}
            {found?.map((s) => {
              const on = value.some((x) => x.id === s.id);
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    // Add only: removing is the Remove beside the chosen sighting above, where it's clear which one goes.
                    onClick={() => {
                      if (!on) toggle(s);
                    }}
                    aria-disabled={on}
                    className={`flex w-full items-center gap-2 rounded-md p-1.5 text-left text-sm ${on ? "cursor-default bg-forest-50" : "hover:bg-wash"}`}
                  >
                    {thumb(s, "h-9 w-9 rounded")}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{s.title}</span>
                      <span className="block truncate text-xs text-muted">
                        {s.when}
                        {s.place ? `, ${s.place}` : ""}
                        {s.by ? `, ${s.by}` : ""}
                      </span>
                    </span>
                    <span className={`text-xs ${on ? "font-medium text-forest-700" : "text-muted"}`}>{on ? "✓ Added" : "Add"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
