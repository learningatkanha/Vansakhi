"use client";

import { useEffect } from "react";

/**
 * Light protection for the team's photos, videos and recordings: no "Save image" on right-click or long-press, no
 * dragging photos out, and no download button on video and audio players. It stops casual copying only; a
 * determined person can still take a screenshot. (Links to the files also expire after an hour.)
 */
export function MediaGuard() {
  useEffect(() => {
    const isMedia = (t: EventTarget | null) => t instanceof Element && Boolean(t.closest("img, video, audio, picture"));
    const block = (e: Event) => {
      if (isMedia(e.target)) e.preventDefault();
    };
    const lock = (m: HTMLMediaElement) => {
      m.setAttribute("controlsList", "nodownload noremoteplayback");
      if (m instanceof HTMLVideoElement) m.disablePictureInPicture = true;
    };
    const lockPlayers = (root: ParentNode) => root.querySelectorAll<HTMLMediaElement>("video, audio").forEach(lock);
    document.addEventListener("contextmenu", block);
    document.addEventListener("dragstart", block);
    lockPlayers(document);
    // Players added later (a gallery opening, a journal entry loading) get the same treatment.
    // Only the newly added pieces are looked at, never the whole page, so moving between tabs stays quick.
    const watch = new MutationObserver((changes) => {
      for (const c of changes)
        c.addedNodes.forEach((n) => {
          if (n instanceof HTMLMediaElement) lock(n);
          else if (n instanceof Element && n.firstElementChild) lockPlayers(n);
        });
    });
    watch.observe(document.body, { childList: true, subtree: true });
    return () => {
      document.removeEventListener("contextmenu", block);
      document.removeEventListener("dragstart", block);
      watch.disconnect();
    };
  }, []);
  return null;
}
