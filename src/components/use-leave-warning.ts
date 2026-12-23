"use client";

import { useEffect } from "react";

export const LEAVE_MESSAGE = "Leave without saving? Your work here isn't saved yet.";
const MESSAGE = LEAVE_MESSAGE;

// How many forms on screen have unsaved work, for the Back button (which goes back without a link to click).
let unsavedForms = 0;
export const hasUnsavedWork = () => unsavedForms > 0;

/**
 * While `unsaved` is true, ask before the person leaves the page: tapping another tab or link inside Vansakhi
 * ("Leave without saving?" with Stay/Leave), and closing or reloading the page (the browser's own question).
 */
export function useLeaveWarning(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return;
    unsavedForms += 1;
    const beforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    // Runs before the app's own link handling (capture phase), so "Stay" stops the move completely.
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      const to = new URL(link.href, location.href);
      if (to.origin === location.origin && to.pathname === location.pathname && to.search === location.search) return;
      if (!window.confirm(MESSAGE)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", click, true);
    return () => {
      unsavedForms -= 1;
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", click, true);
    };
  }, [unsaved]);
}
