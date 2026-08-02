const STORAGE_KEY = 'vocnix-listener-id';

let inMemoryFallback: string | null = null;

/**
 * Stable per-browser listener identity (spec.md FR-010): generated once and
 * persisted in localStorage, reused as the LiveKit participant identity on
 * every connect so a page refresh is recognized as the same participant
 * instead of inflating the listener count. Falls back to an in-memory id for
 * the current page load only if localStorage is unavailable (private
 * browsing) — the page still works, just without cross-refresh stability.
 */
export function getListenerId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_KEY);
    if (existing) return existing;

    const generated = crypto.randomUUID();
    localStorage.setItem(STORAGE_KEY, generated);
    return generated;
  } catch {
    if (!inMemoryFallback) inMemoryFallback = crypto.randomUUID();
    return inMemoryFallback;
  }
}
