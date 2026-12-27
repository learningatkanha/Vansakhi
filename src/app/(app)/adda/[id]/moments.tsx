"use client";

import Link from "next/link";
import { useState } from "react";

type Moment = { id: string; title: string; photo: string; caption: string };

/**
 * The sightings that inspired a story or poem, one photo at a time at the top of the page. With more than one, arrows
 * on either side (and the keyboard's arrow keys) step through them; each photo opens its sighting.
 */
export function Moments({ items }: { items: Moment[] }) {
  const [at, setAt] = useState(0);
  if (items.length === 0) return null;
  const m = items[at];
  const many = items.length > 1;
  const go = (step: number) => setAt((i) => (i + step + items.length) % items.length);
  const ARROW =
    "absolute top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-2xl text-white hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-white";
  return (
    <div
      className="relative mt-4"
      role={many ? "region" : undefined}
      aria-roledescription={many ? "carousel" : undefined}
      aria-label={many ? "Sightings that inspired it" : undefined}
      onKeyDown={(e) => {
        if (!many) return;
        if (e.key === "ArrowLeft") go(-1);
        if (e.key === "ArrowRight") go(1);
      }}
    >
      <Link href={`/observations/${m.id}`} className="group relative block overflow-hidden rounded-md">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={m.id} src={m.photo} alt={`The sighting: ${m.title}`} className="aspect-[16/9] w-full bg-wash object-cover" />
        <span className="absolute bottom-2 left-2 max-w-[calc(100%-5rem)] truncate rounded-md bg-black/60 px-2.5 py-1 text-xs text-white group-hover:bg-black/75">
          {m.caption}
        </span>
        {many && (
          <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-2 py-1 text-xs text-white" aria-live="polite">
            {at + 1} of {items.length}
          </span>
        )}
      </Link>
      {many && (
        <>
          <button type="button" onClick={() => go(-1)} aria-label="Previous sighting" className={`${ARROW} left-2`}>
            ‹
          </button>
          <button type="button" onClick={() => go(1)} aria-label="Next sighting" className={`${ARROW} right-2`}>
            ›
          </button>
        </>
      )}
    </div>
  );
}
