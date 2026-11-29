import Link from "next/link";
import { SEASONS, nearbyMonths, type DayRange } from "@/lib/date-range";

/**
 * Search words plus a date range, with quick picks: this month, last month, a month, and Kanha's seasons.
 * A plain GET form, so results have a shareable address. `keep` carries other filters (e.g. a tab) along.
 */
export function SearchBar({
  action,
  q,
  range,
  today,
  keep = {},
  placeholder,
}: {
  action: string;
  q: string;
  range: DayRange | null;
  today: string;
  keep?: Record<string, string | undefined>;
  placeholder: string;
}) {
  const { thisMonth, lastMonth } = nearbyMonths(today);
  const link = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(keep)) if (v) p.set(k, v);
    if (q) p.set("q", q);
    for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `${action}?${s}` : action;
  };
  const pick = "rounded-full border border-line bg-paper px-3 py-1 text-sm text-muted hover:border-forest-600 hover:text-ink";

  return (
    <div className="mb-6 space-y-3">
      <form action={action} className="space-y-3">
        {Object.entries(keep).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
        <div className="flex max-w-2xl gap-2">
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder={placeholder}
            aria-label="Search"
            className="h-11 min-w-0 flex-1 rounded-full border border-line bg-paper px-5 outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-100"
          />
          <button type="submit" className="h-11 shrink-0 rounded-full bg-ink px-5 text-sm font-medium text-paper hover:bg-forest-800">
            Search
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-1.5 text-muted">
            From
            <input type="date" name="from" defaultValue={range?.from ?? ""} max={today} className="h-9 rounded-lg border border-line bg-paper px-2 text-ink" />
          </label>
          <label className="flex items-center gap-1.5 text-muted">
            to
            <input type="date" name="to" defaultValue={range?.to ?? ""} max={today} className="h-9 rounded-lg border border-line bg-paper px-2 text-ink" />
          </label>
          <span className="mx-1 hidden h-5 w-px bg-line sm:block" aria-hidden />
          <Link href={link({ month: thisMonth })} className={pick}>
            This month
          </Link>
          <Link href={link({ month: lastMonth })} className={pick}>
            Last month
          </Link>
          {SEASONS.map((s) => (
            <Link key={s.key} href={link({ season: s.key })} className={pick} title={s.months}>
              {s.label}
            </Link>
          ))}
        </div>
      </form>
      {range && (
        <p className="text-sm">
          <span className="rounded-full bg-forest-50 px-3 py-1 text-forest-800">Showing {range.label}</span>{" "}
          <Link href={link({})} className="ml-1 text-muted hover:text-ink hover:underline">
            Clear dates
          </Link>
        </p>
      )}
    </div>
  );
}
