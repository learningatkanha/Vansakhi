"use client";

import { useState } from "react";

/** The "When" drop-down. A quick choice searches straight away; "Choose dates…" opens From and To; a season over several years asks how many. */
export function WhenSelect({
  options,
  when,
  from,
  to,
  years,
  today,
}: {
  options: { value: string; label: string }[];
  when: string;
  from: string;
  to: string;
  years: number;
  today: string;
}) {
  const [value, setValue] = useState(when);
  const dates = value === "dates";
  const severalYears = value.endsWith("-years");
  const box = "h-11 rounded-full border border-line bg-paper px-4 text-sm text-ink outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-100";

  return (
    <>
      <select
        name="when"
        aria-label="When"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          if (e.target.value !== "dates" && !e.target.value.endsWith("-years")) e.target.form?.requestSubmit();
        }}
        className={`${box} shrink-0 ${value ? "border-forest-600 bg-forest-50 text-forest-800" : ""}`}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {severalYears && (
        <div className="flex w-full flex-wrap items-center gap-2 text-sm text-muted">
          <label className="flex items-center gap-1.5">
            for the last
            <input
              type="number"
              name="years"
              defaultValue={years}
              min={1}
              max={20}
              inputMode="numeric"
              className="h-9 w-16 rounded-lg border border-line bg-paper px-2 text-center text-ink"
            />
            years
          </label>
          <span>then tap Search</span>
        </div>
      )}
      {dates && (
        <div className="flex w-full flex-wrap items-center gap-2 text-sm text-muted">
          <label className="flex items-center gap-1.5">
            From
            <input type="date" name="from" defaultValue={from} max={today} className="h-9 rounded-lg border border-line bg-paper px-2 text-ink" />
          </label>
          <label className="flex items-center gap-1.5">
            to
            <input type="date" name="to" defaultValue={to} max={today} className="h-9 rounded-lg border border-line bg-paper px-2 text-ink" />
          </label>
          <span>then tap Search</span>
        </div>
      )}
    </>
  );
}
