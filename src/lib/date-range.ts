/**
 * Date ranges for searching: from/to days, a month, or one of Kanha's seasons.
 * Days are India dates ("2026-10-31"); `instants` turns a range into exact times for the database.
 */
export type DayRange = { from: string; to: string; label: string; when?: When };

/** The quick choices in the "When" drop-down. "dates" means the person picks From and To. */
export const WHENS = ["last-7", "this-month", "last-month", "this-year", "winter", "summer", "monsoon", "dates"] as const;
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
            : when === "dates"
              ? null
              : seasonRange(when, today);
  return r ? { ...r, when } : null;
}

/** The address parts for a range: the quick choice if there is one, otherwise From and To. */
export function rangeParams(r: DayRange | null): Record<string, string> {
  if (!r) return {};
  return r.when && r.when !== "dates" ? { when: r.when } : { when: "dates", from: r.from, to: r.to };
}

function addDays(day: string, n: number) {
  return new Date(+new Date(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** Reads ?when=, or ?from=&to= (days), or the older ?month=YYYY-MM and ?season= from search params. */
export function readRange(p: Record<string, string | string[] | undefined>, today: string): DayRange | null {
  const one = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : "");
  const when = one("when");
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

/** Exact start (inclusive) and end (exclusive) times of a day range in India time. */
export function instants(r: DayRange): { from: string; to: string } {
  const from = new Date(`${r.from}T00:00:00+05:30`);
  const to = new Date(+new Date(`${r.to}T00:00:00+05:30`) + 86_400_000);
  return { from: from.toISOString(), to: to.toISOString() };
}

/** Today's date in India. */
export const todayIST = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** This month and last month, as "YYYY-MM". */
export function nearbyMonths(today: string) {
  const [y, m] = today.split("-").map(Number);
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
  return { thisMonth: `${y}-${pad(m)}`, lastMonth: prev };
}
