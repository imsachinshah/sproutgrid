export type Plant = 'sprout' | 'fern' | 'bloom' | 'vine' | 'cactus' | 'lily';
export type Cell = readonly [row: number, col: number];

export interface PieceDef { id: string; plant: Plant; cells: Cell[] }
export interface Kit {
  id: string;
  name: string;
  sun: Cell[];
  water: Cell[];
  companions: [Plant, Plant];
  pieces: PieceDef[];
}
export interface Placement { pieceId: string; rotation: number; flip: boolean; row: number; col: number }

export interface ScoreBreakdown {
  placedPieces: number; coveredCells: number;
  base: number; sun: number; water: number; companion: number; fullKit: number; total: number;
}

// ---- API shapes shared by the real Devvit server and the local mock ----
export interface DayResponse {
  date: string; rulesVersion: number; seed: string; cutoffUtc: string;
  kit: Kit; playerBest: number | null; attemptsLeft: number;
  currentStreak: number; bestStreak: number;
  subscribed: boolean; subredditName?: string;
  yesterday?: YesterdayRecap;
}
export interface YesterdayRecap {
  date: string;
  topScore: number | null;
  topPlayer: string | null;
  parkTotal: number;
}
export interface SubmitRequest { date: string; placements: Placement[] }
export interface TopLayout { rank: number; player: string; score: number; placements: Placement[]; snoovatarUrl?: string }
export interface CommunityState {
  total: number; contributors: number;
  milestones: { at: number; decoration: string }[];
  unlocked: string[]; next: { at: number; decoration: string } | null;
}
export type SubmitResponse =
  | { ok: true; score: ScoreBreakdown; best: number; improved: boolean; community: CommunityState; attemptsLeft: number; currentStreak: number; bestStreak: number; flair?: string }
  | { ok: false; error: string; attemptsLeft?: number };
export interface BoardResponse { date: string; top: TopLayout[]; community: CommunityState; playerBest: number | null }
