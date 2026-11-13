/** Devvit Journeys helpers. Dynamic import so the local preview still runs if the client bundle is absent. Never put PII in action details. */
type Telemetry = {
  appReady: () => Promise<unknown>;
  startJourney: () => Promise<unknown>;
  progress: (input: { progress: number; action?: string }) => Promise<unknown>;
  interaction: (input: { action: string; actionDetails?: string }) => Promise<unknown>;
  endJourney: (input?: { complete?: boolean; game?: { win?: boolean; score?: number } }) => Promise<unknown>;
};

let client: Telemetry | null | undefined;
async function load(): Promise<Telemetry | null> {
  if (client !== undefined) return client;
  // The local preview has no /api/telemetry routes; only the Reddit build sends Journeys events.
  if (import.meta.env?.MODE !== 'devvit') { client = null; return client; }
  try {
    const mod = await import('@devvit/analytics/client/reddit') as { telemetry?: Telemetry };
    client = mod.telemetry ?? null;
  } catch { client = null; }
  return client;
}

async function call(fn: (t: Telemetry) => Promise<unknown>): Promise<void> {
  try { const t = await load(); if (t) await fn(t); } catch { /* playtest or missing allowlist should never break play */ }
}

let ready = false;
let journeyStarted = false;

export async function appReady(): Promise<void> {
  if (ready) return;
  ready = true;
  await call((t) => t.appReady());
}

export async function startJourney(): Promise<void> {
  if (journeyStarted) return;
  journeyStarted = true;
  await call((t) => t.startJourney());
}

export async function progress(placed: number, total: number): Promise<void> {
  const p = total > 0 ? Math.max(0, Math.min(1, placed / total)) : 0;
  await call((t) => t.progress({ progress: p, action: 'place' }));
}

export async function interaction(action: 'rotate' | 'flip' | 'undo' | 'clear'): Promise<void> {
  await call((t) => t.interaction({ action }));
}

export async function endJourney(opts: { complete: boolean; score?: number; win?: boolean }): Promise<void> {
  await call((t) => t.endJourney({ complete: opts.complete, game: { win: opts.win ?? opts.complete, score: opts.score } }));
  journeyStarted = false;
}
