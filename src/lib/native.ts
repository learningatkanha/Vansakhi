/**
 * Bridges to the Android app (Capacitor). On the website these all report "not available", so features that need
 * the app simply don't show. Nothing here is bundled from Capacitor: the app injects window.Capacitor itself.
 */

type Listener = { remove: () => Promise<void> };
type SpeechPlugin = {
  available: () => Promise<{ available: boolean }>;
  requestPermissions: () => Promise<{ speechRecognition: string }>;
  start: (o: { language: string; partialResults: boolean; popup: boolean; maxResults?: number }) => Promise<unknown>;
  stop: () => Promise<void>;
  addListener: (event: "partialResults" | "listeningState", cb: (data: { matches?: string[]; status?: string }) => void) => Promise<Listener>;
};
type CapacitorGlobal = { isNativePlatform?: () => boolean; Plugins?: { SpeechRecognition?: SpeechPlugin } };

function cap(): CapacitorGlobal | null {
  if (typeof window === "undefined") return null;
  return ((window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor ?? null) as CapacitorGlobal | null;
}

/** True inside the Vansakhi Android app. */
export function inApp(): boolean {
  return Boolean(cap()?.isNativePlatform?.());
}

/** The phone's own speech recognition (offline only, so nothing leaves the phone), or null on the website. */
export function phoneSpeech(): SpeechPlugin | null {
  return inApp() ? (cap()?.Plugins?.SpeechRecognition ?? null) : null;
}
