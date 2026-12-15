import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { analyze, compile, initState, MOVE_CHARS, RES, step } from '@blockgame/core';
import type { LevelPackData } from '../types/level.js';
import { DEAD_END_MESSAGE, getHint } from './hintService.js';

const pack = JSON.parse(
  fs.readFileSync(new URL('../../../../../data/levels.json', import.meta.url), 'utf8'),
) as LevelPackData;

describe('3-Tier Exact Hint Service', () => {
  it('wins all 100 levels in exact par moves by walking Tier 1 hints from start', () => {
    assert.equal(pack.levels.length, 100);

    for (const lv of pack.levels) {
      const compiled = compile(lv);
      let state = initState(compiled);
      let stepsTaken = 0;
      let won = false;

      while (stepsTaken <= lv.par + 1) {
        const res = getHint(compiled, state, 'next_move');
        assert.equal(res.status, 'solvable', `level ${lv.id} hint walk hit ${res.status}`);
        assert.equal(res.moves.length, 1);
        assert.equal(res.remaining, lv.par - stepsTaken);

        const r = step(compiled, state, MOVE_CHARS.indexOf(res.nextMove));
        stepsTaken++;
        state = r.s;
        if (r.res === RES.WIN) {
          won = true;
          break;
        }
        assert.equal(r.res, RES.OK, `level ${lv.id} hint move failed with ${r.res}`);
      }

      assert.equal(won, true, `level ${lv.id} did not win via hint walk`);
      assert.equal(stepsTaken, lv.par, `level ${lv.id} hint walk took ${stepsTaken} != par ${lv.par}`);

      // Once standing on the goal, hint service reports 'won'
      const wonRes = getHint(compiled, state, 'next_move');
      assert.equal(wonRes.status, 'won');
    }
  });

  it('returns up to 3 consecutive optimal moves for Tier 2 and full path for Tier 3', () => {
    const lv = pack.levels[99]!; // level 100, par 31
    const compiled = compile(lv);
    const s0 = initState(compiled);

    const tier2 = getHint(compiled, s0, 'next_3_moves');
    assert.equal(tier2.status, 'solvable');
    assert.equal(tier2.moves.length, 3);
    assert.equal(tier2.steps.length, 3);
    assert.equal(tier2.remaining, lv.par);

    const tier3 = getHint(compiled, s0, 'full_solution');
    assert.equal(tier3.status, 'solvable');
    assert.equal(tier3.moves.length, lv.par);
    assert.equal(tier3.steps.length, lv.par);
    assert.equal(tier3.remaining, lv.par);
  });

  it('detects dead states and returns the exact UI message', () => {
    // Find a level with a reachable dead state via core analyze()
    let deadStateFound = false;
    for (const lv of pack.levels) {
      if (lv.metrics.deadStateRatio <= 0) continue;
      const compiled = compile(lv);
      const analysis = analyze(compiled);
      if (analysis.tooBig) continue;

      for (let i = 0; i < analysis.queue.length; i++) {
        const st = analysis.queue[i]!;
        if (analysis.dg[st] === -1) {
          const deadHint = getHint(compiled, st, 'next_move');
          assert.equal(deadHint.status, 'dead');
          assert.equal(deadHint.message, DEAD_END_MESSAGE);
          assert.equal(deadHint.message, 'THIS POSITION CANNOT BE WON');
          assert.deepEqual(deadHint.suggestedActions, ['undo', 'restart']);
          deadStateFound = true;
          break;
        }
      }
      if (deadStateFound) break;
    }

    assert.equal(deadStateFound, true, 'Expected at least one reachable dead state in level pack');
  });
});
