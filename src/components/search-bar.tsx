import { SEASONS, seasonRange, type DayRange } from "@/lib/date-range";
import { WhenSelect } from "./when-select";
import { AutoSelect } from "./auto-select";

/**
 * Search words plus one "When" drop-down (last 7 days, this month, the seasons, a season over several years, or chosen dates).
 * A plain GET form, so results have a shareable address. `keep` carries other filters (e.g. a tab) along.
 */
export function SearchBar({
  action,
  q,
  range,
  today,
  keep = {},
  placeholder,
  choice,
}: {
  action: string;
  q: string;
  range: DayRange | null;
  today: string;
  keep?: Record<string, string | undefined>;
  placeholder: string;
  /** An extra drop-down in the same row (e.g. Topic), searching as soon as it changes. */
  choice?: { name: string; label: string; value: string; options: { value: string; label: string }[] };
}) {
  const options = [
    { value: "", label: "Any time" },
    { value: "last-7", label: "Last 7 days" },
    { value: "this-month", label: "This month" },
    { value: "last-month", label: "Last month" },
    { value: "this-year", label: "This year" },
    ...SEASONS.map((s) => ({ value: s.key, label: `${seasonRange(s.key, today).label} (${s.months})` })),
    ...SEASONS.map((s) => ({ value: `${s.key}-years`, label: `${{ winter: "Winters", summer: "Summers", monsoon: "Monsoons" }[s.key]} over several years…` })),
    { value: "dates", label: "Choose dates…" },
  ];

  return (
    <form action={action} className="mb-6 max-w-2xl space-y-3">
      {Object.entries(keep).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder={placeholder}
          aria-label="Search"
          className="h-11 min-w-0 flex-1 basis-60 rounded-full border border-line bg-paper px-5 outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-100"
        />
        {choice && <AutoSelect {...choice} />}
        <WhenSelect options={options} when={range?.when ?? ""} from={range?.from ?? ""} to={range?.to ?? ""} years={range?.years ?? 3} today={today} />
        <button type="submit" className="h-11 shrink-0 rounded-full bg-ink px-5 text-sm font-medium text-paper hover:bg-forest-800">
          Search
        </button>
      </div>
    </form>
  );
}
