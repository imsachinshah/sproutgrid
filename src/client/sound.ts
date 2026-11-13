import { safeStorageGet, safeStorageSet } from './storage';

const KEY = 'pp:sound';

export function soundEnabled(): boolean { return safeStorageGet(KEY) === '1'; }
export function setSoundEnabled(on: boolean): void { safeStorageSet(KEY, on ? '1' : '0'); }

type Ctor = new () => AudioContext;
let ctx: AudioContext | null | undefined;

/** One shared AudioContext (browsers cap how many a page may open); null where Web Audio is missing or blocked. */
function audio(): AudioContext | null {
  if (ctx !== undefined) return ctx;
  try {
    const w = globalThis as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor };
    const C = w.AudioContext ?? w.webkitAudioContext;
    ctx = C ? new C() : null;
  } catch { ctx = null; }
  return ctx;
}

const TONES = { place: [520, 0.12], bad: [220, 0.14], submit: [660, 0.22] } as const;

/** Tiny optional blip; silent unless the player has turned sound on. Never throws. */
export function blip(kind: keyof typeof TONES): void {
  if (!soundEnabled()) return;
  try {
    const a = audio();
    if (!a) return;
    if (a.state === 'suspended') void a.resume().catch(() => {});
    const [freq, len] = TONES[kind];
    const t = a.currentTime;
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (kind === 'submit') osc.frequency.exponentialRampToValueAtTime(freq * 1.5, t + len);
    gain.gain.setValueAtTime(0.05, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
    osc.connect(gain); gain.connect(a.destination);
    osc.start(t);
    osc.stop(t + len + 0.01);
  } catch { /* audio not available */ }
}

/** Test hook: forget the cached context. */
export function resetAudioForTests(): void { ctx = undefined; }
