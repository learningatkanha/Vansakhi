"use client";

import { useEffect, useRef, useState } from "react";
import { phoneSpeech } from "@/lib/native";

const LANGS = [
  { key: "hi-IN", label: "हिं" },
  { key: "en-IN", label: "EN" },
] as const;

/**
 * Speak instead of typing, in the Android app: the phone turns speech into text on the device itself (like
 * WhatsApp's transcripts) and the words go in where the cursor is. Hidden on the website.
 */
export function SpeakButton({ onText }: { onText: (text: string) => void }) {
  const [ready, setReady] = useState(false);
  const [lang, setLang] = useState<string>(() => {
    try {
      const saved = typeof localStorage !== "undefined" ? localStorage.getItem("vansakhi-speak-lang") : null;
      return saved && LANGS.some((l) => l.key === saved) ? saved : "hi-IN";
    } catch {
      return "hi-IN"; // storage unavailable
    }
  });
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const active = useRef(false);
  const latest = useRef("");
  const listeners = useRef<{ remove: () => Promise<void> }[]>([]);

  useEffect(() => {
    const speech = phoneSpeech();
    if (!speech) return;
    let cancelled = false;
    speech
      .available()
      .then((r) => !cancelled && setReady(r.available))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(
    () => () => {
      active.current = false;
      void phoneSpeech()?.stop().catch(() => {});
      listeners.current.forEach((l) => void l.remove());
    },
    [],
  );

  /** Puts what was heard so far into the entry. */
  function flush() {
    const text = latest.current.trim();
    if (text) onText(`${text} `);
    latest.current = "";
    setHeard("");
  }

  async function listen() {
    const speech = phoneSpeech();
    if (!speech) return;
    try {
      await speech.start({ language: lang, partialResults: true, popup: false, maxResults: 1 });
    } catch {
      active.current = false;
      setListening(false);
      setProblem(
        lang === "hi-IN"
          ? "Couldn't listen. The phone may need its offline Hindi speech pack: Settings → Google → Voice → Offline speech recognition."
          : "Couldn't listen. The phone may need its offline English speech pack: Settings → Google → Voice → Offline speech recognition.",
      );
    }
  }

  async function begin() {
    const speech = phoneSpeech();
    if (!speech) return;
    setProblem(null);
    const perm = await speech.requestPermissions().catch(() => ({ speechRecognition: "denied" }));
    if (perm.speechRecognition !== "granted") {
      setProblem("Vansakhi needs permission to use the microphone.");
      return;
    }
    listeners.current.forEach((l) => void l.remove());
    listeners.current = [
      await speech.addListener("partialResults", (d) => {
        latest.current = d.matches?.[0] ?? latest.current;
        setHeard(latest.current);
      }),
      // The phone stops after a pause: keep what was said, and carry on listening until the person taps Stop.
      await speech.addListener("listeningState", (d) => {
        if (d.status !== "stopped") return;
        flush();
        if (active.current) void listen();
      }),
    ];
    active.current = true;
    setListening(true);
    await listen();
  }

  async function end() {
    active.current = false;
    setListening(false);
    await phoneSpeech()
      ?.stop()
      .catch(() => {});
    flush();
  }

  if (!ready) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <button
        type="button"
        onClick={() => void (listening ? end() : begin())}
        aria-pressed={listening}
        className={`h-8 rounded-md px-2 text-sm font-medium ${listening ? "bg-red-50 text-red-800" : "text-forest-700 hover:bg-forest-50"}`}
        title="Speak, and the phone types it (stays on the phone)"
      >
        {listening ? "■ Stop" : "🎤 Speak"}
      </button>
      {!listening &&
        LANGS.map((l) => (
          <button
            key={l.key}
            type="button"
            aria-pressed={lang === l.key}
            onClick={() => {
              setLang(l.key);
              try {
                localStorage.setItem("vansakhi-speak-lang", l.key);
              } catch {
                // fine without remembering
              }
            }}
            className={`h-7 rounded px-1.5 text-xs ${lang === l.key ? "bg-forest-50 font-semibold text-forest-800" : "text-muted"}`}
          >
            {l.label}
          </button>
        ))}
      {listening && <span className="max-w-[16rem] truncate text-xs italic text-muted">{heard || "Listening…"}</span>}
      {problem && <span className="w-full text-xs text-red-700">{problem}</span>}
    </span>
  );
}
