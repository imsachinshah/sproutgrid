export const RULES_VERSION = 1;
export const BOARD_SIZE = 6;
export const POINTS = { cell: 10, sun: 3, water: 3, companion: 8, fullKit: 20 } as const;
export const MAX_ATTEMPTS_PER_DAY = 25;
export const CONTRIBUTION_CAP = 100; // max points one player adds to the park per day
export const MILESTONES = [
  { at: 150, decoration: 'Mossy Bench' },
  { at: 500, decoration: 'Pebble Path' },
  { at: 1200, decoration: 'Lantern Arch' },
  { at: 2500, decoration: 'Koi Fountain' },
  { at: 5000, decoration: 'Grand Greenhouse' },
];
export const PLANT_INFO = {
  sprout: { name: 'Sprout', color: '#7cc36b' },
  fern: { name: 'Fern', color: '#2f8f5b' },
  bloom: { name: 'Bloom', color: '#f07fa8' },
  vine: { name: 'Vine', color: '#9a6fd1' },
  cactus: { name: 'Cactus', color: '#d9a441' },
  lily: { name: 'Lily', color: '#5fb7d9' },
} as const;
