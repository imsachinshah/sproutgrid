import { MILESTONES } from './rules';

export interface FlairState {
  plots: number;
  currentStreak: number;
  bestStreak: number;
  unlocked: string[];
}

export interface FlairAward {
  text: string;
  rank: number;
  backgroundColor: string;
  textColor: 'dark' | 'light';
}

const PARK_FLAIR: Record<string, { rank: number; backgroundColor: string; textColor: 'dark' | 'light' }> = {
  'Mossy Bench': { rank: 3, backgroundColor: '#6b8f4e', textColor: 'light' },
  'Pebble Path': { rank: 4, backgroundColor: '#8a7a5a', textColor: 'light' },
  'Lantern Arch': { rank: 6, backgroundColor: '#c9842a', textColor: 'dark' },
  'Koi Fountain': { rank: 7, backgroundColor: '#3d7ea6', textColor: 'light' },
  'Grand Greenhouse': { rank: 8, backgroundColor: '#2f6b3a', textColor: 'light' },
};

/** Highest-ranking garden flair the player currently qualifies for. Never includes a comma (Reddit flair rule). */
export function pickFlair(state: FlairState): FlairAward | null {
  const options: FlairAward[] = [];
  if (state.plots >= 1) options.push({ text: 'Seedling Planter', rank: 1, backgroundColor: '#7cc36b', textColor: 'dark' });
  if (state.bestStreak >= 3 || state.currentStreak >= 3) options.push({ text: '3-Day Sprout', rank: 2, backgroundColor: '#3f7d3a', textColor: 'light' });
  if (state.bestStreak >= 7 || state.currentStreak >= 7) options.push({ text: 'Sunlit Keeper', rank: 5, backgroundColor: '#e0a126', textColor: 'dark' });
  for (const m of MILESTONES) {
    if (state.unlocked.includes(m.decoration) && PARK_FLAIR[m.decoration]) {
      const meta = PARK_FLAIR[m.decoration]!;
      options.push({ text: `${m.decoration} Gardener`, ...meta });
    }
  }
  if (!options.length) return null;
  return options.reduce((best, f) => f.rank >= best.rank ? f : best);
}

export function shouldSkipModeratorFlair(isModerator: boolean): boolean {
  return isModerator;
}
