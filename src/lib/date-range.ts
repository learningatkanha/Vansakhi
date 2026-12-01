/**
 * Date ranges for searching: from/to days, a month, or one of Kanha's seasons.
 * Days are India dates ("2026-10-31"); `instants` turns a range into exact times for the database.
 */
export type DayRange = { from: string; to: string; label: string; when?: When; years?: number; spans?: { from: string; to: string }[] };

/** The quick choices in the "When" drop-down. "dates" means the person picks From and To. */
export const WHENS = [
  "last-7",
  "this-month",
  "last-month",
  "this-year",
  "winter",
  "summer",
  "monsoon",
  "winter-years",
  "summer-years",
  "monsoon-years",
  "dates",
] as const;
export type When = (typeof WHENS)[number];
const isWhen = (v: string): v is When => (WHENS as readonly string[]).includes(v);

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m is 1-12
const monthName = (y: number, m: number) => new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

export const SEASONS = [
  { key: "winter", label: "Winter", months: "Nov–Feb" },
  { key: "summer", label: "Summer", months: "Mar–Jun" },
  { key: "monsoon", label: "Monsoon", months: "Jul–Oct" },
] as const;
export type Season = (typeof SEASONS)[number]["key"];

/** A whole month, "2026-10" -> 1 to 31 October 2026. */
export function monthRange(ym: string): DayRange | null {
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!m) return null;
  const y = +m[1];
  const mo = +m[2];
  if (mo < 1 || mo > 12) return null;
  return { from: `${y}-${pad(mo)}-01`, to: `${y}-${pad(mo)}-${pad(lastDay(y, mo))}`, label: monthName(y, mo) };
}

/** The current or most recent season (Kanha: winter Nov–Feb, summer Mar–Jun, monsoon Jul–Oct) as of `today`. */
export function seasonRange(season: Season, today: string): DayRange {
  const [y, mo] = today.split("-").map(Number);
  if (season === "winter") {
    // Winter runs Nov–Feb; in Mar–Oct, the most recent winter started the previous November.
    const start = mo >= 11 ? y : y - 1;
    return { from: `${start}-11-01`, to: `${start + 1}-02-${pad(lastDay(start + 1, 2))}`, label: `Winter ${start}–${String(start + 1).slice(2)}` };
  }
  const [a, b] = season === "summer" ? [3, 6] : [7, 10];
  const year = mo >= a ? y : y - 1;
  return { from: `${year}-${pad(a)}-01`, to: `${year}-${pad(b)}-${pad(lastDay(year, b))}`, label: `${season === "summer" ? "Summer" : "Monsoon"} ${year}` };
}

/** The range for a quick choice, as of `today`. ("dates" has no range of its own.) */
export function whenRange(when: When, today: string): DayRange | null {
  const [y] = today.split("-").map(Number);
  const { thisMonth, lastMonth } = nearbyMonths(today);
  const r =
    when === "last-7"
      ? { from: addDays(today, -6), to: today, label: "Last 7 days" }
      : when === "this-month"
        ? monthRange(thisMonth)
        : when === "last-month"
          ? monthRange(lastMonth)
          : when === "this-year"
            ? { from: `${y}-01-01`, to: `${y}-12-31`, label: String(y) }
              : when === "dates" || when.endsWith("-years")
              ? null
              : seasonRange(when as Season, today);
  return r ? { ...r, when } : null;
}

/** The same season across several years (this year's or the latest first), as separate stretches of days. */
export const MAX_YEARS = 20;
export function seasonYears(season: Season, years: number, today: string): DayRange {
  const n = Math.min(MAX_YEARS, Math.max(1, Math.round(years) || 3));
  const latest = seasonRange(season, today);
  const back = (day: string, k: number) => `${+day.slice(0, 4) - k}${day.slice(4)}`;
  const spans = Array.from({ length: n }, (_, k) => {
    const from = back(latest.from, k);
    const toYear = +latest.to.slice(0, 4) - k;
    const toMonth = +latest.to.slice(5, 7);
    return { from, to: `${toYear}-${pad(toMonth)}-${pad(lastDay(toYear, toMonth))}` }; // Feb ends on the 28th or 29th
  });
  const first = +spans[n - 1].from.slice(0, 4);
  const last = +latest.from.slice(0, 4);
  const plural = { winter: "Winters", summer: "Summers", monsoon: "Monsoons" }[season];
  const years_ = season === "winter" ? `${first}–${String(first + 1).slice(2)} to ${last}–${String(last + 1).slice(2)}` : `${first}–${last}`;
  return {
    from: spans[n - 1].from,
    to: latest.to,
    label: n === 1 ? latest.label : `${plural} ${years_} (${n} years)`,
    when: `${season}-years`,
    years: n,
    spans,
  };
}

/** The address parts for a range: the quick choice if there is one, otherwise From and To. */
export function rangeParams(r: DayRange | null): Record<string, string> {
  if (!r) return {};
  if (r.when?.endsWith("-years")) return { when: r.when, years: String(r.years ?? 3) };
  return r.when && r.when !== "dates" ? { when: r.when } : { when: "dates", from: r.from, to: r.to };
}

function addDays(day: string, n: number) {
  return new Date(+new Date(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** Reads ?when=, or ?from=&to= (days), or the older ?month=YYYY-MM and ?season= from search params. */
export function readRange(p: Record<string, string | string[] | undefined>, today: string): DayRange | null {
  const one = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : "");
  const when = one("when");
  if (isWhen(when) && when.endsWith("-years")) return seasonYears(when.replace("-years", "") as Season, Number(one("years")) || 3, today);
  if (isWhen(when) && when !== "dates") return whenRange(when, today);
  const season = SEASONS.find((s) => s.key === one("season"));
  if (season) return { ...seasonRange(season.key, today), when: season.key };
  if (one("month")) return monthRange(one("month"));
  let from = DAY.test(one("from")) ? one("from") : "";
  let to = DAY.test(one("to")) ? one("to") : "";
  if (!from && !to) return null;
  if (from && to && from > to) [from, to] = [to, from];
  from ||= "2000-01-01";
  to ||= today;
  return { from, to, label: `${prettyDay(from)} to ${prettyDay(to)}`, when: "dates" };
}

export function prettyDay(d: string) {
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** Exact times for searching: start (inclusive) and end (exclusive), plus each stretch for seasons over several years. */
export type Between = { from: string; to: string; spans?: { from: string; to: string }[] };

function dayInstants(from: string, to: string) {
  const a = new Date(`${from}T00:00:00+05:30`);
  const b = new Date(+new Date(`${to}T00:00:00+05:30`) + 86_400_000);
  return { from: a.toISOString(), to: b.toISOString() };
}

/** Exact start (inclusive) and end (exclusive) times of a day range in India time. */
export function instants(r: DayRange): Between {
  const all = dayInstants(r.from, r.to);
  return r.spans && r.spans.length > 1 ? { ...all, spans: r.spans.map((s) => dayInstants(s.from, s.to)) } : all;
}

type Filterable<Q> = { gte(column: string, value: string): Q; lt(column: string, value: string): Q; or(filters: string): Q };

/** Adds a time filter to a database query: one stretch, or any of several (a season over several years). */
export function whereBetween<Q extends Filterable<Q>>(query: Q, column: string, b: Between | undefined): Q {
  if (!b) return query;
  const q = query.gte(column, b.from).lt(column, b.to);
  return b.spans ? q.or(b.spans.map((s) => `and(${column}.gte.${s.from},${column}.lt.${s.to})`).join(",")) : q;
}

/** Today's date in India. */
export const todayIST = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** This month and last month, as "YYYY-MM". */
export function nearbyMonths(today: string) {
  const [y, m] = today.split("-").map(Number);
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
  return { thisMonth: `${y}-${pad(m)}`, lastMonth: prev };
}
