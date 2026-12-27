"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Item = {
  file_key: string;
  media_type: string;
  url: string | null;
  thumb?: string | null;
  caption?: string;
  date?: string; // when this one was taken ("14 Dec 2026 · 7:12 am")
  credit?: string; // whose photo this one is, when it differs from the gallery's (a teammate's sighting)
  link?: { href: string; label: string }; // e.g. "From the sighting: …", under the caption
};

/** `credit`: whose photo it is, shown as a small "© Vansakhi · name" mark on photos. */
export function Gallery({ items, title, credit }: { items: Item[]; title: string; credit?: string }) {
  const [index, setIndex] = useState(0);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const thumbs = useRef<(HTMLButtonElement | null)[]>([]);
  const moved = useRef(false);
  const count = items.length;
  const current = items[index];

  // Go round in a circle: after the last comes the first, before the first comes the last.
  function step(dir: 1 | -1) {
    moved.current = true;
    setIndex((i) => (i + dir + count) % count);
  }

  // ← and → keys on a computer (not while typing in a box).
  useEffect(() => {
    if (count < 2) return;
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "ArrowRight") step(1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  // Keep the highlighted thumbnail in view when the arrows move past the visible ones.
  useEffect(() => {
    if (!moved.current) return;
    thumbs.current[index]?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
  }, [index]);

  if (!current) {
    return <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-dashed border-line bg-paper text-sm text-muted">No photo</div>;
  }

  function onTouchStart(e: React.TouchEvent) {
    const t = e.touches[0];
    touchStart.current = { x: t.clientX, y: t.clientY };
  }

  function onTouchEnd(e: React.TouchEvent) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || count < 2) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    // A clear sideways swipe: swipe left = next, swipe right = previous.
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  }

  const arrow =
    "absolute top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-2xl leading-none text-white shadow transition hover:bg-black/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-white";

  return (
    <div>
      <div className="relative overflow-hidden rounded-xl bg-black" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {current.media_type === "video" ? (
          <video key={current.file_key} src={current.url ?? undefined} controls preload="metadata" className="aspect-[4/3] w-full object-contain" />
        ) : (
          // The small preview shows at once; the full photo draws over it as it arrives.
          <div key={current.file_key} className="relative aspect-[4/3] w-full">
            {current.thumb && current.thumb !== current.url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={current.thumb} alt="" aria-hidden className="absolute inset-0 h-full w-full object-contain" />
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={current.url ?? undefined} alt={title} decoding="async" className="absolute inset-0 h-full w-full object-contain" />
          </div>
        )}
        {/* Its date on the left (photos and videos), the credit on the right (photos). Over a video the strip sits at
            the top, clear of the player's controls. */}
        {(current.date || (current.media_type !== "video" && (current.credit ?? credit))) && (
          <div
            className={`pointer-events-none absolute inset-x-0 flex select-none items-end justify-between gap-3 px-3 text-xs text-white/90 [text-shadow:0_1px_2px_rgba(0,0,0,0.8)] ${
              current.media_type === "video" ? "top-2" : "bottom-2"
            }`}
          >
            <span>{current.date}</span>
            {current.media_type !== "video" && (current.credit ?? credit) && <span>© Vansakhi · {current.credit ?? credit}</span>}
          </div>
        )}
        {count > 1 && (
          <>
            <button type="button" onClick={() => step(-1)} aria-label="Previous photo" className={`${arrow} left-2`}>
              ‹
            </button>
            <button type="button" onClick={() => step(1)} aria-label="Next photo" className={`${arrow} right-2`}>
              ›
            </button>
            <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">
              {index + 1} of {count}
            </span>
          </>
        )}
      </div>
      {/* The caption under the photo, as long as it needs to be. */}
      {current.caption && (
        <p className="mt-3 whitespace-pre-line border-l-[3px] border-meadow-600 pl-3 font-serif text-[1.05rem] leading-relaxed text-ink">{current.caption}</p>
      )}
      {current.link && (
        <Link href={current.link.href} className="mt-0.5 inline-block text-xs text-forest-700 hover:underline">
          {current.link.label} ↗
        </Link>
      )}
      {count > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto">
          {items.map((m, i) => (
            <button
              key={m.file_key}
              ref={(el) => {
                thumbs.current[i] = el;
              }}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Show item ${i + 1}`}
              className="group w-24 shrink-0 text-left"
            >
              <span className={`relative block h-16 w-24 overflow-hidden rounded-lg border-2 ${i === index ? "border-forest-600" : "border-transparent"}`}>
              {m.media_type === "video" ? (
                // A plain tile: loading every video just to show a frame made the page slow.
                <span className="flex h-full w-full items-center justify-center bg-forest-800 text-lg text-white">▶</span>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.thumb ?? m.url ?? undefined} alt="" loading="lazy" className="h-full w-full object-cover" />
              )}
              </span>
              {/* Each one's date under it: a run of days on one branch shows at a glance. */}
              {m.date && <span className="mt-1 block truncate text-[11px] leading-tight text-muted">{m.date.replace(/ \d{4}/, "")}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
