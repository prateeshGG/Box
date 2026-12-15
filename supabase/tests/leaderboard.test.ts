import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { InMemorySupabaseDb } from '../functions/_shared/rlsSimulator.js';
import { handleSubmitScore } from '../functions/submit-score/index.js';

interface ShippedPack {
  readonly levels: ReadonlyArray<{
    readonly id: number;
    readonly par: number;
    readonly solution: string;
  }>;
}

const pack = JSON.parse(
  fs.readFileSync(new URL('../../../data/levels.json', import.meta.url), 'utf8'),
) as ShippedPack;

describe('Server-Authoritative Score Submission & Leaderboards', () => {
  it('accepts a valid winning solution string and computes exact stars and leaderboard distribution', () => {
    const db = new InMemorySupabaseDb();
    const lv1 = pack.levels[0]!;

    const res = handleSubmitScore(
      db,
      'player-1',
      JSON.stringify({
        levelId: lv1.id,
        movesString: lv1.solution,
        claimedMoves: lv1.par,
      }),
    );

    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    if (res.body.ok) {
      assert.equal(res.body.leaderboard.levelId, lv1.id);
      assert.equal(res.body.leaderboard.moves, lv1.par);
      assert.equal(res.body.leaderboard.stars, 3);
      assert.equal(res.body.leaderboard.globalRank, 1);
      assert.equal(res.body.leaderboard.moveDistribution[String(lv1.par)], 1);
    }
  });

  it('rejects a non-winning move string', () => {
    const db = new InMemorySupabaseDb();
    const lv1 = pack.levels[0]!;

    const nonWinning = lv1.solution.slice(0, -1); // incomplete
    const res1 = handleSubmitScore(
      db,
      'player-1',
      JSON.stringify({ levelId: lv1.id, movesString: nonWinning }),
    );
    assert.equal(res1.status, 400);
    assert.equal(res1.body.ok, false);

    // Falling move string
    const res2 = handleSubmitScore(
      db,
      'player-1',
      JSON.stringify({ levelId: lv1.id, movesString: 'LLLL' }),
    );
    assert.equal(res2.status, 400);
    assert.equal(res2.body.ok, false);
  });

  it('rejects a claimed score shorter than proven par', () => {
    const db = new InMemorySupabaseDb();
    const lv10 = pack.levels[9]!;

    const res = handleSubmitScore(
      db,
      'cheater-1',
      JSON.stringify({
        levelId: lv10.id,
        movesString: lv10.solution,
        claimedMoves: lv10.par - 1,
      }),
    );

    assert.equal(res.status, 400);
    assert.equal(res.body.ok, false);
  });
});
