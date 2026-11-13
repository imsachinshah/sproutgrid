import { describe, expect, it } from 'vitest';
import { EXPANDED_TITLE, GAME_ENTRY, playTodaysGarden } from '../src/client/play';
import { markFirstPlaceDone, shouldShowFirstTip } from '../src/client/saved';

describe('playTodaysGarden', () => {
  it('requests expanded mode for the game entry on Reddit', async () => {
    const calls: unknown[] = [];
    const event = { type: 'click' } as MouseEvent;
    await playTodaysGarden(event, {
      inDevvit: true,
      expand: (e, entry, opts) => { calls.push([e, entry, opts]); },
      navigate: (url) => { calls.push(['nav', url]); },
    });
    expect(calls).toEqual([[event, GAME_ENTRY, { title: EXPANDED_TITLE }]]);
  });
  it('falls back to the local game page outside Devvit', async () => {
    const calls: string[] = [];
    await playTodaysGarden({ type: 'click' } as MouseEvent, {
      inDevvit: false,
      expand: () => { calls.push('expand'); },
      navigate: (url) => { calls.push(url); },
    });
    expect(calls).toEqual(['./index.html']);
  });
});

describe('first-play tip', () => {
  it('hides after the first placement and stays hidden', () => {
    const mem: Record<string, string> = {};
    const stub = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; }, clear: () => { for (const k of Object.keys(mem)) delete mem[k]; }, key: () => null, length: 0 };
    const previous = (globalThis as { localStorage?: Storage }).localStorage;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: stub });
    try {
      expect(shouldShowFirstTip()).toBe(true);
      markFirstPlaceDone();
      expect(shouldShowFirstTip()).toBe(false);
      expect(shouldShowFirstTip()).toBe(false);
    } finally {
      if (previous) Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: previous });
    }
  });
});
