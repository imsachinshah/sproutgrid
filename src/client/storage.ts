/** localStorage helpers that never throw (Reddit webviews can block storage). Kept dependency-free for the splash bundle. */
export function safeStorageGet(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
export function safeStorageSet(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* storage full or blocked */ }
}

export const DATE_KEY = 'pp:selectedDate';
export const layoutKey = (date: string) => `pp:layout:${date}`;

/** The day a browsable (preview) build last showed, else today. */
export function initialDate(canBrowse: boolean, today: string): string {
  const saved = canBrowse ? safeStorageGet(DATE_KEY) : null;
  return saved && /^\d{4}-\d{2}-\d{2}$/.test(saved) ? saved : today;
}

/** Cheap "is a garden in progress?" check for the splash; the game validates the layout fully. */
export function hasSavedProgress(date: string): boolean {
  const raw = safeStorageGet(layoutKey(date));
  if (!raw) return false;
  try {
    const v = JSON.parse(raw) as { placements?: unknown } | null;
    return Array.isArray(v?.placements) && v.placements.length > 0;
  } catch { return false; }
}

const FIRST_PLACE_KEY = 'pp:hint:firstPlace';
export function shouldShowFirstTip(): boolean { return safeStorageGet(FIRST_PLACE_KEY) !== '1'; }
export function markFirstPlaceDone(): void { safeStorageSet(FIRST_PLACE_KEY, '1'); }
