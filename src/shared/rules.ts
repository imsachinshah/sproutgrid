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
export const PLANT_ORDER = ['sprout', 'fern', 'bloom', 'vine', 'cactus', 'lily'] as const;
export const PLANT_INFO = {
  sprout: { name: 'Sprout', color: '#c4dc3c', blurb: 'Two young leaves on a short stem' },
  fern: { name: 'Fern', color: '#1c7a62', blurb: 'A tall frond with pointed leaflets' },
  bloom: { name: 'Bloom', color: '#f07fa8', blurb: 'A five-petal pink flower' },
  vine: { name: 'Vine', color: '#9a6fd1', blurb: 'A winding tendril with berries' },
  cactus: { name: 'Cactus', color: '#d9a441', blurb: 'A gold cactus with two arms' },
  lily: { name: 'Lily', color: '#5fb7d9', blurb: 'A blue lily pad with a small flower' },
} as const;
