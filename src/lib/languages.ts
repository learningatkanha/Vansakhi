/** Languages a creation can be written or translated in, each shown in its own script. */
export const LANGUAGES = [
  { key: "hi", label: "हिंदी", name: "Hindi" },
  { key: "en", label: "English", name: "English" },
  { key: "mr", label: "मराठी", name: "Marathi" },
  { key: "gon", label: "Gondi", name: "Gondi" },
  { key: "bn", label: "বাংলা", name: "Bengali" },
  { key: "ur", label: "اردو", name: "Urdu" },
  { key: "other", label: "Other", name: "Other" },
] as const;

export type Language = (typeof LANGUAGES)[number]["key"];
export const isLanguage = (v: unknown): v is Language => LANGUAGES.some((l) => l.key === v);
export const languageLabel = (v: string | null | undefined) => LANGUAGES.find((l) => l.key === v)?.label ?? null;

/** A first guess at the language of a text from its script: Devanagari is Hindi, anything else English. */
export function guessLanguage(text: string): Language {
  return /[ऀ-ॿ]/.test(text) ? "hi" : "en";
}
