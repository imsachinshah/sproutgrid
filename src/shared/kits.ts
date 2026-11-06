import type { Kit } from './types';
// Hand-authored daily kits. tests/kits.test.ts proves each is solvable (all 6 pieces fit).
const P = (id: string, plant: Kit['pieces'][number]['plant'], cells: [number, number][]) => ({ id, plant, cells });
export const KITS: Kit[] = [
  { id: 'k1', name: 'Morning Dew', sun: [[0, 5], [3, 2]], water: [[5, 0], [2, 4]], companions: ['bloom', 'fern'],
    pieces: [P('a','sprout',[[0,0],[0,1]]), P('b','fern',[[0,0],[1,0],[1,1]]), P('c','bloom',[[0,0],[0,1],[1,0],[1,1]]),
      P('d','vine',[[0,0],[0,1],[0,2],[0,3]]), P('e','cactus',[[0,1],[1,0],[1,1],[1,2]]), P('f','lily',[[0,0],[1,0],[1,1],[2,1]])] },
  { id: 'k2', name: 'Sunny Patch', sun: [[1, 1], [4, 4], [0, 3]], water: [[3, 0]], companions: ['cactus', 'sprout'],
    pieces: [P('a','sprout',[[0,0],[1,0],[2,0]]), P('b','fern',[[0,0],[0,1],[1,1],[1,2]]), P('c','bloom',[[0,1],[1,0],[1,1],[1,2],[2,1]]),
      P('d','vine',[[0,0],[1,0],[2,0],[2,1]]), P('e','cactus',[[0,0],[0,1]]), P('f','lily',[[0,0],[0,1],[1,0]])] },
  { id: 'k3', name: 'Rain Garden', sun: [[5, 5]], water: [[2, 2], [2, 3], [0, 0]], companions: ['lily', 'vine'],
    pieces: [P('a','sprout',[[0,0],[0,1],[0,2]]), P('b','fern',[[0,0],[1,0],[1,1],[2,0]]), P('c','bloom',[[0,0],[0,1],[1,1]]),
      P('d','vine',[[0,0],[0,1],[0,2],[1,2]]), P('e','cactus',[[0,0],[1,0]]), P('f','lily',[[0,0],[0,1],[1,0],[1,1]])] },
  { id: 'k4', name: 'Hilltop', sun: [[0, 0], [0, 5], [5, 2]], water: [[3, 3]], companions: ['sprout', 'bloom'],
    pieces: [P('a','sprout',[[0,1],[1,0],[1,1],[1,2]]), P('b','fern',[[0,0],[0,1],[0,2]]), P('c','bloom',[[0,0],[1,0],[1,1]]),
      P('d','vine',[[0,0],[0,1],[1,1],[2,1]]), P('e','cactus',[[0,0],[1,0],[2,0],[3,0]]), P('f','lily',[[0,0],[0,1]])] },
  { id: 'k5', name: 'Brookside', sun: [[2, 0]], water: [[0, 3], [1, 3], [4, 5]], companions: ['fern', 'lily'],
    pieces: [P('a','sprout',[[0,0],[0,1],[1,0]]), P('b','fern',[[0,0],[1,0],[2,0],[1,1]]), P('c','bloom',[[0,0],[0,1]]),
      P('d','vine',[[0,0],[1,0],[1,1],[1,2]]), P('e','cactus',[[0,0],[0,1],[1,1],[1,2]]), P('f','lily',[[0,0],[0,1],[0,2]])] },
  { id: 'k6', name: 'Courtyard', sun: [[1, 4], [4, 1]], water: [[1, 1], [4, 4]], companions: ['vine', 'cactus'],
    pieces: [P('a','sprout',[[0,0],[0,1],[1,1],[2,1]]), P('b','fern',[[0,0],[0,1]]), P('c','bloom',[[0,1],[1,0],[1,1],[1,2]]),
      P('d','vine',[[0,0],[1,0],[2,0]]), P('e','cactus',[[0,0],[0,1],[1,0],[1,1]]), P('f','lily',[[0,0],[1,0],[1,1]])] },
  { id: 'k7', name: 'Twilight Beds', sun: [[3, 5]], water: [[0, 2], [5, 3]], companions: ['bloom', 'lily'],
    pieces: [P('a','sprout',[[0,0],[1,0]]), P('b','fern',[[0,1],[1,0],[1,1],[2,0]]), P('c','bloom',[[0,0],[0,1],[0,2],[1,0]]),
      P('d','vine',[[0,0],[0,1],[0,2],[0,3]]), P('e','cactus',[[0,0],[1,0],[1,1]]), P('f','lily',[[0,1],[1,0],[1,1],[1,2],[2,1]])] },
];
