import fs from 'node:fs';
import { z } from 'zod';
import { compile, replay, type LevelDef } from '@blockgame/core';
import { parseStrictJson } from '../_shared/validation.js';
import type { CallerContext, InMemorySupabaseDb } from '../_shared/rlsSimulator.js';

interface ShippedLevel extends LevelDef {
  readonly id: number;
  readonly par: number;
  readonly stars: readonly [number, number, number];
}

interface ShippedPack {
  readonly levels: readonly ShippedLevel[];
}

const shippedPack = JSON.parse(
  fs.readFileSync(new URL('../../../../data/levels.json', import.meta.url), 'utf8'),
) as ShippedPack;

const LEVEL_BY_ID = new Map<number, ShippedLevel>(shippedPack.levels.map((lv) => [lv.id, lv]));

export const SubmitScoreSchema = z
  .object({
    levelId: z.number().int().min(1).max(100),
    movesString: z.string().min(1).max(500).regex(/^[LRUDS]+$/, 'Moves must contain only L, R, U, D, S'),
    claimedMoves: z.number().int().positive().optional(),
  })
  .strict();

export interface LeaderboardSummary {
  readonly levelId: number;
  readonly moves: number;
  readonly stars: 0 | 1 | 2 | 3;
  readonly moveDistribution: Readonly<Record<string, number>>;
  readonly globalRank: number;
}

export interface SubmitScoreResponse {
  readonly status: number;
  readonly body:
    | { readonly ok: true; readonly leaderboard: LeaderboardSummary }
    | { readonly ok: false; readonly error: string };
}

const SERVICE_CTX: CallerContext = { role: 'service_role', uid: null };

function computeStars(moves: number, thresholds: readonly [number, number, number]): 0 | 1 | 2 | 3 {
  if (moves <= thresholds[0]) return 3;
  if (moves <= thresholds[1]) return 2;
  if (moves <= thresholds[2]) return 1;
  return 0;
}

/**
 * Server-authoritative score submission handler:
 * Replays movesString using @blockgame/core, verifies win + par invariants,
 * recomputes exact stars, and updates leaderboards.
 */
export function handleSubmitScore(
  db: InMemorySupabaseDb,
  userId: string | null,
  rawBody: string,
): SubmitScoreResponse {
  if (!userId) return { status: 401, body: { ok: false, error: 'Unauthorized' } };

  const parsed = parseStrictJson(rawBody, SubmitScoreSchema);
  if (!parsed.ok) return { status: parsed.status, body: { ok: false, error: parsed.error } };

  const { levelId, movesString, claimedMoves } = parsed.data;
  const level = LEVEL_BY_ID.get(levelId);
  if (!level) {
    return { status: 404, body: { ok: false, error: `Unknown level ${levelId}` } };
  }

  if (claimedMoves !== undefined && claimedMoves < level.par) {
    return {
      status: 400,
      body: { ok: false, error: `Claimed moves (${claimedMoves}) is shorter than proven par (${level.par})` },
    };
  }

  const compiled = compile(level);
  const replayed = replay(compiled, movesString);

  if (replayed.result !== 'win') {
    return {
      status: 400,
      body: { ok: false, error: `Move string does not win level ${levelId} (result: ${replayed.result})` },
    };
  }

  if (replayed.steps < level.par) {
    return {
      status: 400,
      body: { ok: false, error: `Replayed moves (${replayed.steps}) below proven par (${level.par})` },
    };
  }

  if (claimedMoves !== undefined && claimedMoves !== replayed.steps) {
    return {
      status: 400,
      body: {
        ok: false,
        error: `Claimed moves (${claimedMoves}) does not match replayed step count (${replayed.steps})`,
      },
    };
  }

  const stars = computeStars(replayed.steps, level.stars);

  db.upsertLevelScore(SERVICE_CTX, {
    user_id: userId,
    level_id: levelId,
    moves: replayed.steps,
    stars,
    move_string: movesString,
    submitted_at: new Date().toISOString(),
  });

  // Compute per-level move distribution and global rank
  const levelScores = [...db.levelScores.values()].filter((s) => s.level_id === levelId);
  const moveDistribution: Record<string, number> = {};
  for (const s of levelScores) {
    const bucket = String(s.moves);
    moveDistribution[bucket] = (moveDistribution[bucket] ?? 0) + 1;
  }

  const sorted = [...levelScores].sort((a, b) => a.moves - b.moves);
  const rankIndex = sorted.findIndex((s) => s.user_id === userId);

  return {
    status: 200,
    body: {
      ok: true,
      leaderboard: {
        levelId,
        moves: replayed.steps,
        stars,
        moveDistribution,
        globalRank: rankIndex >= 0 ? rankIndex + 1 : sorted.length,
      },
    },
  };
}
