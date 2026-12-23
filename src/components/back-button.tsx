"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { LEAVE_MESSAGE, hasUnsavedWork } from "./use-leave-warning";

const KEY = "vansakhi-pages";
const FORM = /^\/(add|.+\/(new|edit))$/;

function readPages(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}

/**
 * Remembers the pages visited in Vansakhi during this visit, so "Back" knows whether there is a Vansakhi page to go
 * back to. Going back removes the page left; anything else adds the new one. Placed once, in the app's layout.
 */
export function PageTrail() {
  const path = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => {
    const here = search ? `${path}?${search}` : path;
    const pages = readPages();
    if (pages.at(-1) === here) return;
    if (pages.at(-2) === here) pages.pop();
    else pages.push(here);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(pages.slice(-50)));
    } catch {
      // Private browsing or full storage: Back then always uses its fallback, which is still a sensible page.
    }
  }, [path, search]);
  return null;
}

/**
 * The big way back, at the top of screens that aren't a main tab: to the page you came from in Vansakhi, or, when
 * there isn't one (a link opened from WhatsApp, say), to `fallback`. Asks first if a form here isn't saved.
 */
export function BackButton({ fallback, className = "" }: { fallback: string; className?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        if (hasUnsavedWork() && !window.confirm(LEAVE_MESSAGE)) return;
        // Skip forms already left behind: after saving a sighting, Back goes to where you were before the form,
        // not to an empty form again.
        const before = readPages().slice(0, -1);
        const to = before.findLastIndex((p) => !FORM.test(p.split("?")[0]));
        if (to === before.length - 1 && to >= 0) router.back();
        else router.push(to >= 0 ? before[to] : fallback);
      }}
      className={`inline-flex h-10 items-center rounded-full border-2 border-forest-600 bg-paper px-5 text-sm font-semibold text-forest-800 hover:bg-forest-50 ${className}`}
    >
      ← Back
    </button>
  );
}
