import type { LevelDef, MoveChar } from '@blockgame/core';

export type MechanicName = 'fragile' | 'soft-switch' | 'heavy-switch' | 'bridge' | 'splitter';

export interface LevelMetrics {
  readonly states: number;
  readonly optimalSolutions: number;
  readonly deadStateRatio: number;
  readonly difficulty: number;
}

export interface LevelData extends LevelDef {
  readonly id: number;
  readonly chapter: number;
  readonly chapterName: string;
  readonly name: string;
  readonly par: number;
  readonly stars: readonly [number, number, number];
  readonly solution: string;
  readonly mechanics: readonly MechanicName[];
  readonly metrics: LevelMetrics;
  readonly hash: string;
}

export interface LevelPackData {
  readonly schema: 1;
  readonly generator: number;
  readonly seed: number;
  readonly count: number;
  readonly levels: readonly LevelData[];
  readonly packHash: string;
}

export type HintTier = 'next_move' | 'next_3_moves' | 'full_solution';

export interface HintPathStep {
  readonly stepIndex: number;
  readonly move: MoveChar;
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
}
