import Link from "next/link";
import { CATEGORIES, isCategory, type Category } from "@/lib/categories";

export const SHOWS = [
  { key: "all", label: "Everyone" },
  { key: "mine", label: "Mine" },
  { key: "needs-id", label: "Needs ID" },
] as const;
export type Show = (typeof SHOWS)[number]["key"];

/** Reads ?type= and ?show= from a page's search params. */
export function readFilters(
  params: Record<string, string | string[] | undefined>,
): { type: Category | "all"; show: Show } {
  const type =
    typeof params.type === "string" && isCategory(params.type)
      ? params.type
      : "all";
  const show = SHOWS.find((s) => s.key === params.show)?.key ?? "all";
  return { type, show };
}

/** Sightings per batch on Home and Explore; "Show more sightings" adds the next batch. */
export const BATCH = 48;

/** Reads ?more= (how many batches are open; 1 when absent), capped so a stray link can't ask for thousands. */
export function readMore(params: Record<string, string | string[] | undefined>) {
  const n = typeof params.more === "string" ? Number.parseInt(params.more, 10) : 1;
  return Number.isFinite(n) ? Math.min(Math.max(n, 1), 50) : 1;
}

/** Below the cards: loads the next batch in place (same tab, same Everyone / Mine / Needs ID), keeping the scroll. */
export function ShowMore({
  basePath,
  type,
  show,
  more,
  shown,
  total,
}: {
  basePath: string;
  type: Category | "all";
  show: Show;
  more: number;
  shown: number;
  total: number;
}) {
  // A batch that came back short is the end, whatever the tab's count says.
  if (shown >= total || shown < BATCH * more) return null;
  const q = new URLSearchParams();
  if (type !== "all") q.set("type", type);
  if (show !== "all") q.set("show", show);
  q.set("more", String(more + 1));
  return (
    <div className="mt-6 flex flex-col items-center gap-1">
      <Link
        href={`${basePath}?${q}`}
        replace // switching filters inside a tab adds no Back steps
        scroll={false}
        className="inline-flex h-10 items-center rounded-full border border-forest-600 bg-paper px-5 text-sm font-medium text-forest-800 hover:bg-forest-50"
      >
        Show more sightings
      </Link>
      <p className="text-xs text-muted">
        Showing {shown} of {total}
      </p>
    </div>
  );
}

/**
 * Browser-style tabs for the type of living thing (Mammals, Birds, …, with counts). The selected tab joins the
 * panel below, which holds the Everyone / Mine / Needs ID row and the page's sightings (children).
 * Used on Home and Explore, so both look and behave the same.
 */
export function SightingFilters({
  basePath,
  type,
  show,
  counts,
  children,
}: {
  basePath: string;
  type: Category | "all";
  show: Show;
  counts: Record<Category | "all", number>;
  children: React.ReactNode;
}) {
  const href = (t: Category | "all", s: Show) => {
    const q = new URLSearchParams();
    if (t !== "all") q.set("type", t);
    if (s !== "all") q.set("show", s);
    const qs = q.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  const tabs = [{ key: "all" as const, label: "All" }, ...CATEGORIES];

  return (
    <div>
      <nav
        aria-label="Type of living thing"
        className="relative z-10 -mx-4 flex gap-1 overflow-x-auto px-4 pt-1 sm:mx-0 sm:px-2"
      >
        {tabs.map((t) => {
          const n = counts[t.key];
          // Every category always shows, so the team sees them all; empty ones are lighter until they fill in.
          const on = type === t.key;
          const empty = n === 0 && !on;
          return (
            <Link
              key={t.key}
              href={href(t.key, show)}
              replace // switching filters inside a tab adds no Back steps
              aria-current={on ? "page" : undefined}
              className={`-mb-px shrink-0 whitespace-nowrap rounded-t-xl border px-4 py-2 text-sm transition-colors ${
                on
                  ? "border-line border-b-paper bg-paper font-semibold text-ink"
                  : `border-transparent hover:bg-line hover:text-ink ${empty ? "bg-line/40 text-[#5c6558]" : "bg-line/70 text-[#4d5649]"}`
              }`}
            >
              {t.label}{" "}
              <span
                className={`text-xs ${on ? "text-forest-700" : "text-muted"}`}
              >
                {n}
              </span>
            </Link>
          );
        })}
      </nav>
      <div className="rounded-b-xl rounded-tr-xl border border-line bg-paper p-4 sm:p-5">
        <nav aria-label="Whose sightings" className="mb-5 flex gap-1 border-b border-line">
          {SHOWS.map((s) => {
            const on = show === s.key;
            return (
              <Link
                key={s.key}
                href={href(type, s.key)}
                replace // switching filters inside a tab adds no Back steps
                aria-current={on ? "page" : undefined}
                className={`-mb-px rounded-t-lg border px-3.5 py-1.5 text-sm transition-colors ${
                  on
                    ? "border-line border-b-paper bg-paper font-semibold text-ink"
                    : "border-transparent bg-line/50 text-[#4d5649] hover:bg-line hover:text-ink"
                }`}
              >
                {s.label}
              </Link>
            );
          })}
        </nav>
        {children}
      </div>
    </div>
  );
}
