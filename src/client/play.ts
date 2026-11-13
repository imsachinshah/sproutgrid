export const GAME_ENTRY = 'game';
export const EXPANDED_TITLE = 'SproutGrid';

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
    // Use the preloaded module synchronously when it is ready, so the trusted click is still "fresh".
    const expand = deps.expand ?? expandFn ?? (await loadExpandedMode());
    if (expand) { expand(event, GAME_ENTRY, { title: EXPANDED_TITLE }); return; }
  }
  const navigate = deps.navigate ?? ((url: string) => { window.location.assign(url); });
  navigate('./index.html');
}

let expandFn: PlayDeps['expand'] | undefined;
let expandLoad: Promise<PlayDeps['expand'] | undefined> | undefined;

function loadExpandedMode(): Promise<PlayDeps['expand'] | undefined> {
  expandLoad ??= import('@devvit/web/client')
    .then((mod) => {
      const fn = (mod as { requestExpandedMode?: PlayDeps['expand'] }).requestExpandedMode;
      expandFn = typeof fn === 'function' ? fn : undefined;
      return expandFn;
    })
    .catch((e: unknown) => { console.warn('SproutGrid: expanded mode unavailable', e); expandLoad = undefined; return undefined; });
  return expandLoad;
}

/** Start fetching the expanded-mode module in the background (Reddit only). */
export function preloadExpandedMode(): void {
  if (hasDevvitGlobal()) void loadExpandedMode();
}
