"use client";

import { useState } from "react";

type Version = { label: string; title: string | null; body: string };

/** A story or poem in two languages, with buttons to switch between them. Opens in the language it was written in. */
export function TwoVersions({ original, translation, poem }: { original: Version; translation: Version | null; poem: boolean }) {
  const [showing, setShowing] = useState<"original" | "translation">("original");
  const v = showing === "translation" && translation ? translation : original;
  const text = `mx-auto mt-6 max-w-2xl font-serif text-ink ${poem ? "whitespace-pre-wrap text-xl leading-[1.9]" : "whitespace-pre-line text-lg leading-[1.85]"}`;

  return (
    <div className="mt-8">
      {translation && (
        <div className="mx-auto flex max-w-2xl justify-center" role="group" aria-label="Language">
          <div className="inline-flex rounded-full border border-line bg-paper p-1 text-sm">
            {(["original", "translation"] as const).map((key) => {
              const on = showing === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setShowing(key)}
                  className={`rounded-full px-4 py-1.5 font-medium ${on ? "bg-forest-700 text-white" : "text-muted hover:text-ink"}`}
                >
                  {(key === "original" ? original : translation).label}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {showing === "translation" && v.title && <h2 className="mx-auto mt-6 max-w-2xl text-center font-serif text-2xl font-semibold">{v.title}</h2>}
      <div className={text}>{v.body}</div>
    </div>
  );
}
