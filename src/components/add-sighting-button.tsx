"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * The top "+ Add sighting" button. It shows only where adding a sighting is the
 * natural next step (Home, Explore, a sighting's page). Journal, Adda and
 * Curiosity have their own add buttons, so it stays out of the way there.
 */
export function showAddSighting(pathname: string) {
  return pathname === "/" || pathname.startsWith("/explore") || pathname.startsWith("/observations");
}

export function AddSightingButton() {
  const pathname = usePathname();
  if (!showAddSighting(pathname)) return null;
  return (
    <Link
      href="/add"
      aria-label="+ Add sighting"
      className="inline-flex h-9 items-center whitespace-nowrap rounded-full bg-forest-600 px-4 text-sm font-semibold text-white hover:bg-forest-700"
    >
      + Add<span className="hidden sm:inline">&nbsp;sighting</span>
    </Link>
  );
}
