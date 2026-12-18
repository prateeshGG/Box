import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RES, type MoveChar } from '@blockgame/core';
import type { LevelPackData } from '../types/level.js';
import { calculateStars, GameController } from './gameController.js';
import { mapIsoSwipeToMove, mapKeyToAction, mapSwipeToMove } from './input.js';

const pack = JSON.parse(
  fs.readFileSync(new URL('../../../../../data/levels.json', import.meta.url), 'utf8'),
) as LevelPackData;

describe('Game Loop Controller & Input Mapper', () => {
  it('plays through all 100 shipped solutions and wins every level in exact par with 3 stars', () => {
    assert.equal(pack.levels.length, 100);

    for (const lv of pack.levels) {
      const ctrl = new GameController(lv);
      assert.equal(ctrl.getSnapshot().status, 'playing');
      assert.equal(ctrl.getSnapshot().moveCount, 0);

      for (let i = 0; i < lv.solution.length; i++) {
        const mv = lv.solution[i]! as MoveChar;
        const outcome = ctrl.move(mv);
        assert.equal(outcome.accepted, true, `level ${lv.id} rejected move ${i} (${mv})`);
      }

      const finalSnap = ctrl.getSnapshot();
      assert.equal(finalSnap.status, 'won', `level ${lv.id} did not reach won state`);
      assert.equal(finalSnap.moveCount, lv.par, `level ${lv.id} moveCount != par`);
      assert.equal(finalSnap.stars, 3, `level ${lv.id} did not award 3 stars at par`);
    }
  });

  it('handles undo stack, fall recovery, illegal swap, and restart cleanly', () => {
    const lv1 = pack.levels[0]!;
    const ctrl = new GameController(lv1);

    // Swap is illegal in block mode and must not push onto undo stack or change moveCount
    const illegalSwap = ctrl.move('S');
    assert.equal(illegalSwap.accepted, false);
    assert.equal(illegalSwap.resultCode, RES.ILLEGAL);
    assert.equal(ctrl.getSnapshot().moveCount, 0);
    assert.equal(ctrl.getSnapshot().canUndo, false);

    // Find a move that rolls off the board from the start (layout-independent)
    const fallMove = (['L', 'R', 'U', 'D'] as const).find(
      (m) => new GameController(lv1).move(m).resultCode === RES.FALL,
    );
    assert.ok(fallMove, 'level 1 must have at least one falling move from start');
    const fallOutcome = ctrl.move(fallMove);
    assert.equal(fallOutcome.accepted, true);
    assert.equal(fallOutcome.resultCode, RES.FALL);
    assert.equal(ctrl.getSnapshot().status, 'fallen');
    assert.equal(ctrl.getSnapshot().moveCount, 1);

    // Undo restores playing state before fall
    const afterUndo = ctrl.undo();
    assert.equal(afterUndo.status, 'playing');
    assert.equal(afterUndo.moveCount, 0);
    assert.equal(afterUndo.canUndo, false);

    // Make valid moves then restart
    const firstValid = lv1.solution[0]! as MoveChar;
    ctrl.move(firstValid);
    assert.equal(ctrl.getSnapshot().moveCount, 1);
    assert.equal(ctrl.getSnapshot().canUndo, true);

    const restarted = ctrl.restart();
    assert.equal(restarted.moveCount, 0);
    assert.equal(restarted.status, 'playing');
    assert.equal(restarted.canUndo, false);
  });

  it('computes 3-star, 2-star, 1-star, and 0-star thresholds accurately', () => {
    // par = 10 => 3* <= 10, 2* <= 13 (ceil 12.5), 1* <= 16 (ceil 16.0), 0* > 16
    assert.equal(calculateStars(10, 10), 3);
    assert.equal(calculateStars(11, 10), 2);
    assert.equal(calculateStars(13, 10), 2);
    assert.equal(calculateStars(14, 10), 1);
    assert.equal(calculateStars(16, 10), 1);
    assert.equal(calculateStars(17, 10), 0);
  });

  it('maps swipe deltas and keyboard events accurately', () => {
    assert.equal(mapSwipeToMove(10, 5), null);
    assert.equal(mapSwipeToMove(50, 10), 'R');
    assert.equal(mapSwipeToMove(-60, 10), 'L');
    assert.equal(mapSwipeToMove(5, 45), 'D');
    assert.equal(mapSwipeToMove(5, -45), 'U');

    assert.equal(mapIsoSwipeToMove(10, 5), null);
    assert.equal(mapIsoSwipeToMove(40, 40), 'R');
    assert.equal(mapIsoSwipeToMove(-40, 40), 'D');
    assert.equal(mapIsoSwipeToMove(-40, -40), 'L');
    assert.equal(mapIsoSwipeToMove(40, -40), 'U');
    assert.equal(mapIsoSwipeToMove(60, 5), 'R');
    assert.equal(mapIsoSwipeToMove(5, -60), 'U');

    assert.deepEqual(mapKeyToAction('ArrowLeft'), { type: 'move', move: 'L' });
    assert.deepEqual(mapKeyToAction('d'), { type: 'move', move: 'R' });
    assert.deepEqual(mapKeyToAction(' '), { type: 'move', move: 'S' });
    assert.deepEqual(mapKeyToAction('z'), { type: 'undo' });
    assert.deepEqual(mapKeyToAction('r'), { type: 'restart' });
    assert.equal(mapKeyToAction('x'), null);
  });
});
