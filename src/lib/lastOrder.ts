// Remembers the guest's most recent order per table (browser only), so the
// menu page can offer a "Track Order" shortcut after the guest navigates back.

const MAX_AGE_MS = 6 * 60 * 60 * 1000;

function key(slug: string, tableToken: string) {
  return `dineqr:lastOrder:${slug}:${tableToken}`;
}

export function saveLastOrder(slug: string, tableToken: string, orderId: string) {
  try {
    window.localStorage.setItem(
      key(slug, tableToken),
      JSON.stringify({ id: orderId, at: Date.now() })
    );
  } catch {
    // storage unavailable (private mode) — the shortcut is optional
  }
}

/** Raw stored string; a primitive so it is safe as a useSyncExternalStore snapshot. */
export function readLastOrderRaw(slug: string, tableToken: string): string | null {
  try {
    return window.localStorage.getItem(key(slug, tableToken));
  } catch {
    return null;
  }
}

export function parseLastOrder(raw: string | null, now: number): string | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { id?: string; at?: number };
    if (!parsed.id || !parsed.at || now - parsed.at > MAX_AGE_MS) return null;
    return parsed.id;
  } catch {
    return null;
  }
}

export function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}
