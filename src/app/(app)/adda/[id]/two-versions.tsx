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
        <div className="mx-auto flex max-w-2xl flex-col items-center gap-2" role="group" aria-label="Language">
          <p className="text-sm text-muted">Read it in</p>
          <div className="inline-flex rounded-full border-2 border-forest-600 bg-paper p-1 text-base">
            {(["original", "translation"] as const).map((key) => {
              const on = showing === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setShowing(key)}
                  className={`min-w-28 rounded-full px-6 py-2 font-semibold ${on ? "bg-forest-700 text-white" : "text-forest-800 hover:bg-forest-50"}`}
                >
                  {(key === "original" ? original : translation).label}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className={text}>{v.body}</div>
    </div>
  );
}
