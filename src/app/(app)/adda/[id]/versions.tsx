"use client";

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";

/*
 * A creation in two languages. One switch on the page changes everything that comes in both: the big title (the
 * other language's title small underneath), the recording, and the text (or the read-along text of a recording).
 * It opens in the language the piece was made in, or in the one this reader chose last time.
 */

type Which = "original" | "translation";
type Lang = { key: string | null; label: string };
type Ctx = { which: Which; set: (w: Which) => void; original: Lang; translation: Lang | null };

const VersionCtx = createContext<Ctx | null>(null);
const KEY = "vansakhi-adda-language";
const noSubscribe = () => () => {};
const readLast = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // no storage (private browsing): open in the original
  }
};

export function Versions({ original, translation, children }: { original: Lang; translation: Lang | null; children: ReactNode }) {
  // The reader's last choice (read after the page loads; the server shows the original), until they choose here.
  const last = useSyncExternalStore(noSubscribe, readLast, () => null);
  const [chosen, setChosen] = useState<Which | null>(null);
  const which: Which = chosen ?? (translation && last && last === translation.key && last !== original.key ? "translation" : "original");
  const set = (w: Which) => {
    setChosen(w);
    try {
      const key = (w === "translation" ? translation?.key : original.key) ?? "";
      if (key) localStorage.setItem(KEY, key);
    } catch {
      // Remembering is only a convenience.
    }
  };
  return <VersionCtx.Provider value={{ which: translation ? which : "original", set, original, translation }}>{children}</VersionCtx.Provider>;
}

function useVersion() {
  const c = useContext(VersionCtx);
  if (!c) throw new Error("Versions missing");
  return c;
}

/** The title in the language chosen, big; the other language's title small under it (when there is one). */
export function VersionTitle({
  original,
  translation,
  bigClassName,
  smallClassName,
  ruleClassName,
}: {
  original: string;
  translation: string | null;
  bigClassName: string;
  smallClassName: string;
  ruleClassName?: string; // a short line between the two titles
}) {
  const { which } = useVersion();
  const shown = which === "translation" && translation ? translation : original;
  const other = shown === original ? translation : original;
  return (
    <>
      <h1 className={bigClassName}>{shown}</h1>
      {other && (
        <>
          {ruleClassName && <span className={ruleClassName} aria-hidden />}
          <p className={smallClassName}>{other}</p>
        </>
      )}
    </>
  );
}

/** "हिंदी | English": shown only when the piece comes in two languages. */
export function VersionSwitch({ prompt }: { prompt: string }) {
  const { which, set, original, translation } = useVersion();
  if (!translation) return null;
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-2" role="group" aria-label="Language">
      <p className="text-sm text-muted">{prompt}</p>
      <div className="inline-flex rounded-full border-2 border-forest-600 bg-paper p-1 text-base">
        {(["original", "translation"] as const).map((key) => {
          const on = which === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={on}
              onClick={() => set(key)}
              className={`min-w-28 rounded-full px-6 py-2 font-semibold ${on ? "bg-forest-700 text-white" : "text-forest-800 hover:bg-forest-50"}`}
            >
              {(key === "original" ? original : translation).label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const textClass = (poem: boolean) =>
  `mx-auto max-w-2xl font-serif text-ink ${poem ? "whitespace-pre-wrap text-xl leading-[1.9]" : "whitespace-pre-line text-lg leading-[1.85]"}`;

/** A written piece's text, in the language chosen. */
export function VersionText({ original, translation, poem }: { original: string; translation: string | null; poem: boolean }) {
  const { which } = useVersion();
  return <div className={`mt-6 ${textClass(poem)}`}>{which === "translation" && translation ? translation : original}</div>;
}

/** The recording in the language chosen; when that language has none, the one there is, with a word saying so. */
export function VersionAudio({ original, translation }: { original: string | null; translation: string | null }) {
  const { which, original: o, translation: t } = useVersion();
  const wanted = which === "translation" ? translation : original;
  const src = wanted ?? original ?? translation;
  if (!src) return null;
  const lang = which === "translation" ? t?.label : o.label;
  return (
    <>
      {/* key: a new player for the other language, so it starts from the beginning. */}
      <audio key={src} controls preload="metadata" src={src} className="w-full" />
      {!wanted && lang && <p className="mt-2 text-center text-sm text-muted">Not recorded in {lang} yet.</p>}
    </>
  );
}

/** "Read along": the recording's words in the language chosen, folded until asked for. */
export function ReadAlong({ original, translation, poem }: { original: string | null; translation: string | null; poem: boolean }) {
  const { which, original: o, translation: t } = useVersion();
  const [open, setOpen] = useState(false);
  if (!original && !translation) return null;
  const text = which === "translation" ? translation : original;
  const lang = which === "translation" ? t?.label : o.label;
  return (
    <div className="mt-6 text-center">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-10 items-center rounded-full border border-forest-600 bg-paper px-5 text-sm font-medium text-forest-800 hover:bg-forest-50"
      >
        {open ? "Hide the text" : "Read along"}
      </button>
      {open &&
        (text ? (
          <div className={`mt-6 text-left ${textClass(poem)}`}>{text}</div>
        ) : (
          <p className="mt-4 text-sm text-muted">Text not written in {lang ?? "this language"} yet.</p>
        ))}
    </div>
  );
}
