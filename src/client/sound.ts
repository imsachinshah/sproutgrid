import { safeStorageGet, safeStorageSet } from './saved';

const KEY = 'pp:sound';

export function soundEnabled(): boolean { return safeStorageGet(KEY) === '1'; }
export function setSoundEnabled(on: boolean): void { safeStorageSet(KEY, on ? '1' : '0'); }

/** Tiny optional blip; silent unless the player has turned sound on. */
export function blip(kind: 'place' | 'bad' | 'submit'): void {
  if (!soundEnabled()) return;
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = kind === 'place' ? 520 : kind === 'submit' ? 660 : 220;
    gain.gain.value = 0.05;
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.12);
    osc.stop(ctx.currentTime + 0.13);
    osc.onended = () => { void ctx.close(); };
  } catch { /* audio not available */ }
}
