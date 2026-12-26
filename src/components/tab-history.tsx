"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type MouseEvent } from "react";

/*
 * Back on a main tab goes Home; Back on Home asks for one more Back before leaving Vansakhi.
 *
 * Switching tabs from the menu doesn't pile up steps: the history behind any tab is just Home. Inside a tab, Back
 * still goes through what you opened (an entry, a sighting, a question). Built on the browser's Navigation API
 * (Chrome, and so the Android app); where it's missing, Back simply works as the browser's own.
 */

type NavEntry = { key: string; url: string | null; index: number };
type Nav = {
  entries(): NavEntry[];
  currentEntry: NavEntry | null;
  traverseTo(key: string): { finished: Promise<unknown> };
  addEventListener(type: "currententrychange", fn: () => void): void;
  removeEventListener(type: "currententrychange", fn: () => void): void;
};
const nav = (): Nav | null => {
  const n = (globalThis as { navigation?: Nav }).navigation;
  return n && typeof n.entries === "function" && n.currentEntry ? n : null;
};
const pathOf = (e: NavEntry) => (e.url ? new URL(e.url).pathname : "");

/** The menu's onClick for a main tab (Home, Explore, Journal…): goes there with only Home behind it. */
export function useTabClick() {
  const router = useRouter();
  return (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    const n = nav();
    if (!n || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const entries = n.entries();
    const cur = n.currentEntry!.index;
    let home = -1;
    for (let i = cur; i >= 0; i--) {
      if (pathOf(entries[i]) === "/") {
        home = i;
        break;
      }
    }
    if (href === "/") {
      // Home: step back to it rather than adding another Home on top.
      if (home >= 0) {
        e.preventDefault();
        if (home < cur) n.traverseTo(entries[home].key);
      }
      return;
    }
    if (home < 0 || home === cur) return; // From Home (or with no Home behind): an ordinary step forward.
    e.preventDefault();
    const first = home + 1; // the step just after Home, which this tab takes over
    if (first === cur) router.replace(href);
    else {
      // Let the app finish showing that step before replacing it, or its own update would undo the replace.
      const then = () => setTimeout(() => router.replace(href), 60);
      n.traverseTo(entries[first].key).finished.then(then, then);
    }
  };
}

// The extra Home step that catches the first Back; remembered across a reload of the page.
const GUARD = "vansakhi-home-guard";
const readGuard = () => {
  try {
    return sessionStorage.getItem(GUARD);
  } catch {
    return null;
  }
};

/** On Home, the first Back shows "Go back again to leave Vansakhi"; a second Back within a few seconds leaves. */
export function HomeBackGuard() {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    const n = nav();
    if (!n) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let arming = false;
    const arm = () => {
      arming = true; // the push below announces itself; don't treat that as arriving on Home
      history.pushState(history.state, "", location.href);
      arming = false;
      try {
        sessionStorage.setItem(GUARD, n.currentEntry!.key);
      } catch {
        // Without storage the guard still works until the page is reloaded.
      }
    };
    const check = () => {
      if (arming) return;
      const here = n.currentEntry!;
      if (pathOf(here) !== "/") {
        setAsking(false);
        return;
      }
      const guard = readGuard();
      if (here.key === guard) return;
      const above = n.entries()[here.index + 1];
      if (above && above.key === guard) {
        // Came back from the guard: ask, and re-arm if they stay.
        setAsking(true);
        clearTimeout(timer);
        timer = setTimeout(() => {
          setAsking(false);
          if (n.currentEntry!.key === here.key) arm();
        }, 3000);
      } else arm();
    };
    check();
    n.addEventListener("currententrychange", check);
    return () => {
      clearTimeout(timer);
      n.removeEventListener("currententrychange", check);
    };
  }, []);
  if (!asking) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-6 z-50 mx-auto w-fit rounded-full bg-ink px-5 py-2.5 text-sm text-paper shadow-lg"
    >
      Go back again to leave Vansakhi
    </div>
  );
}
