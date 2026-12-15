import { z } from 'zod';
import { parseStrictJson } from '../_shared/validation.js';
import type { CallerContext, InMemorySupabaseDb, LevelProgressRow } from '../_shared/rlsSimulator.js';

export const SyncProgressRequestSchema = z
  .object({
    entries: z
      .array(
        z
          .object({
            levelId: z.number().int().min(1).max(100),
            bestMoves: z.number().int().positive(),
            bestStars: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
            completedAt: z.string().min(1),
          })
          .strict(),
      )
      .max(100),
  })
  .strict();

export interface SyncProgressResponse {
  readonly status: number;
  readonly body:
    | { readonly ok: true; readonly merged: readonly LevelProgressRow[] }
    | { readonly ok: false; readonly error: string };
}

const SERVICE_CTX: CallerContext = { role: 'service_role', uid: null };

/**
 * Edge Function handler merging client progress with server-stored progress
 * using monotonic best-moves / best-stars conflict resolution.
 */
export function handleSyncProgress(
  db: InMemorySupabaseDb,
  authenticatedUserId: string | null,
  rawBody: string,
): SyncProgressResponse {
  if (!authenticatedUserId) {
    return { status: 401, body: { ok: false, error: 'Unauthorized' } };
  }

  const parsed = parseStrictJson(rawBody, SyncProgressRequestSchema);
  if (!parsed.ok) {
    return { status: parsed.status, body: { ok: false, error: parsed.error } };
  }

  const existing = db.selectLevelProgress(SERVICE_CTX, authenticatedUserId);
  const byLevel = new Map<number, LevelProgressRow>(existing.map((r) => [r.level_id, r]));

  for (const item of parsed.data.entries) {
    const prev = byLevel.get(item.levelId);
    const merged: LevelProgressRow = {
      user_id: authenticatedUserId,
      level_id: item.levelId,
      best_moves: prev ? Math.min(prev.best_moves, item.bestMoves) : item.bestMoves,
      best_stars: (prev ? Math.max(prev.best_stars, item.bestStars) : item.bestStars) as 0 | 1 | 2 | 3,
      completed_at: prev ? prev.completed_at : item.completedAt,
      skipped: prev ? prev.skipped : false,
    };
    db.upsertLevelProgress(SERVICE_CTX, merged);
    byLevel.set(item.levelId, merged);
  }

  return {
    status: 200,
    body: {
      ok: true,
      merged: [...byLevel.values()].sort((a, b) => a.level_id - b.level_id),
    },
  };
}
