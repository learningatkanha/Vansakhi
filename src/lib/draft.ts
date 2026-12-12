// Unsaved work kept on this device only (the browser's own storage), so a tap on another tab, a closed browser
// or a flat battery doesn't lose it. Nothing here is sent anywhere. Every call is safe if storage is unavailable.

const PREFIX = "vansakhi:draft:";

export function loadDraft<T>(key: string): (T & { savedAt: string }) | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T & { savedAt: string }) : null;
  } catch {
    return null;
  }
}

export function saveDraft<T extends object>(key: string, value: T) {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify({ ...value, savedAt: new Date().toISOString() }));
  } catch {
    // Storage full or switched off: the leave warning still protects the work.
  }
}

export function clearDraft(key: string) {
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {
    // Nothing to do.
  }
}

/** "4:30 pm" today, otherwise "11 Dec, 4:30 pm". */
export function draftTime(iso: string) {
  const d = new Date(iso);
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${time}`;
}
