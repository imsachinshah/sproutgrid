export const GAME_ENTRY = 'game';
export const EXPANDED_TITLE = 'Pocket Plot';

export interface PlayDeps {
  /** True inside a Reddit webview (the `devvit` global is present). */
  inDevvit?: boolean;
  expand?: (event: MouseEvent, entry: string, options?: { title?: string }) => void;
  navigate?: (url: string) => void;
}

function hasDevvitGlobal(): boolean {
  return typeof (globalThis as { devvit?: unknown }).devvit !== 'undefined';
}

/**
 * Open today's garden in expanded mode on Reddit.
 * In the local Vite preview (no Devvit global), navigate to the game page instead.
 *
 * `requestExpandedMode` in `@devvit/web` 0.15.2 is:
 *   requestExpandedMode(event: MouseEvent, entry: string, options?: { title?: string }): void
 * The first argument must be the trusted click event.
 */
export async function playTodaysGarden(event: MouseEvent, deps: PlayDeps = {}): Promise<void> {
  void import('./journeys').then((m) => m.startJourney()).catch(() => {});
  const inDevvit = deps.inDevvit ?? hasDevvitGlobal();
  if (inDevvit) {
    const expand = deps.expand ?? (await loadExpandedMode());
    if (expand) { expand(event, GAME_ENTRY, { title: EXPANDED_TITLE }); return; }
  }
  const navigate = deps.navigate ?? ((url: string) => { window.location.assign(url); });
  navigate('./index.html');
}

async function loadExpandedMode(): Promise<PlayDeps['expand'] | undefined> {
  try {
    const mod = await import('@devvit/web/client') as { requestExpandedMode?: PlayDeps['expand'] };
    return typeof mod.requestExpandedMode === 'function' ? mod.requestExpandedMode : undefined;
  } catch { return undefined; }
}
