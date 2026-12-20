import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  compile,
  describe as describeState,
  initState,
  MOVE_CHARS,
  RES,
  step,
  type LevelDef,
  type MoveChar,
  type MoveCode,
} from '@blockgame/core';
import { BOARD_HTML } from './boardHtml.js';
import {
  buildBoardPayload,
  buildFramePayload,
  type MoveEventPayload,
} from './boardPayload.js';

const MV = {
  L: 0 as MoveCode,
  R: 1 as MoveCode,
  U: 2 as MoveCode,
  D: 3 as MoveCode,
  S: 4 as MoveCode,
} as const;

function makeLevel(
  def: Omit<LevelDef, 'w' | 'h'> & { w?: number; h?: number },
): LevelDef {
  return {
    id: def.id ?? 900,
    w: def.w ?? def.grid[0]!.length,
    h: def.h ?? def.grid.length,
    grid: def.grid,
    start: def.start,
    goal: def.goal,
    bridges: def.bridges ?? [],
    switches: def.switches ?? [],
    splitters: def.splitters ?? [],
  };
}

function runStep(
  L: ReturnType<typeof compile>,
  s: number,
  mv: MoveCode,
  seq = 1,
): {
  res: ReturnType<typeof step>['res'];
  s: number;
  events: string[];
  moveEvent: MoveEventPayload;
} {
  const events: string[] = [];
  const r = step(L, s, mv, events);
  return {
    res: r.res,
    s: r.s,
    events,
    moveEvent: {
      seq,
      move: MOVE_CHARS[mv] as MoveChar,
      resultCode: r.res,
      events,
    },
  };
}

describe('Step 2 Motion Scenarios driven strictly by @blockgame/core', () => {
  it('verifies all 12 (orientation x direction) rolling transitions through @blockgame/core', () => {
    const lv = makeLevel({
      grid: [
        'nnnnnnn',
        'nnnnnnn',
        'nnnnnnn',
        'nnnnnnn',
        'nnnnnnn',
        'nnnnnnn',
        'nnnnnnn',
      ],
      start: [3, 3],
      goal: [0, 0],
    });
    const L = compile(lv);
    const sStand = initState(L);
    const dirs: readonly MoveCode[] = [MV.L, MV.R, MV.U, MV.D];

    for (const mv of dirs) {
      const r = runStep(L, sStand, mv, 1);
      assert.equal(r.res, RES.OK);
      const f = buildFramePayload(L, r.s, null, false, 'rose', r.moveEvent);
      assert.equal(f.desc.mode, 'block');
      assert.equal(f.desc.cells.length, 2, 'Standing roll must land lying on 2 cells');
      assert.equal(f.moveEvent?.move, MOVE_CHARS[mv]);
      assert.equal(f.moveEvent?.resultCode, RES.OK);
    }

    const sLyingX = step(L, sStand, MV.R).s;
    for (const mv of dirs) {
      const r = runStep(L, sLyingX, mv, 2);
      assert.equal(r.res, RES.OK);
      const f = buildFramePayload(L, r.s, null, false, 'rose', r.moveEvent);
      assert.equal(f.desc.mode, 'block');
      const expectedCells = (mv === MV.L || mv === MV.R) ? 1 : 2;
      assert.equal(f.desc.cells.length, expectedCells);
    }

    const sLyingY = step(L, sStand, MV.D).s;
    for (const mv of dirs) {
      const r = runStep(L, sLyingY, mv, 3);
      assert.equal(r.res, RES.OK);
      const f = buildFramePayload(L, r.s, null, false, 'rose', r.moveEvent);
      assert.equal(f.desc.mode, 'block');
      const expectedCells = (mv === MV.U || mv === MV.D) ? 1 : 2;
      assert.equal(f.desc.cells.length, expectedCells);
    }
  });

  it('verifies all fall scenarios: standing edge, lying sideways, lying end, half overhang, and island-edge collision board', () => {
    const grid = [
      'nnnn',
      'nnnn',
      'nnnn',
    ] as const;

    // 1. Standing rolls off right edge
    const L1 = compile(makeLevel({ grid, start: [3, 1], goal: [0, 0] }));
    assert.equal(runStep(L1, initState(L1), MV.R).res, RES.FALL);

    // 2. Lying sideways off bottom edge & 3. Lying end off right edge
    const L2 = compile(makeLevel({ grid, start: [1, 2], goal: [0, 0] }));
    const sLyingBottom = step(L2, initState(L2), MV.R).s; // lying X on (2,2)&(3,2)
    assert.equal(runStep(L2, sLyingBottom, MV.D).res, RES.FALL);
    assert.equal(runStep(L2, sLyingBottom, MV.R).res, RES.FALL);

    // 4. Half-over-edge overhang: start at (2,1), roll R -> (3,1)&(4,1) where (4,1) is void
    const L4 = compile(makeLevel({ grid, start: [2, 1], goal: [0, 0] }));
    assert.equal(runStep(L4, initState(L4), MV.R).res, RES.FALL);

    // 5. Recessed L-notch island-edge collision board
    const Ln = compile(makeLevel({
      grid: [
        'nn--',
        'nnnn',
        'nnnn',
      ],
      start: [1, 0],
      goal: [0, 2],
    }));
    assert.equal(runStep(Ln, initState(Ln), MV.R).res, RES.FALL);
  });

  it('verifies fragile glass: lying holds (RES.OK) and standing shatters (RES.FALL + crack event)', () => {
    const glassLv = makeLevel({
      grid: [
        'nnfnn',
        'nnnnn',
      ],
      start: [0, 0],
      goal: [4, 0],
    });
    const L = compile(glassLv);
    const rHold = runStep(L, initState(L), MV.R);
    assert.equal(rHold.res, RES.OK);
    assert.equal(rHold.events.some((e) => e.startsWith('crack:')), false);

    const crackLv = makeLevel({
      grid: [
        'nnnfn',
        'nnnnn',
      ],
      start: [0, 0],
      goal: [4, 0],
    });
    const Lc = compile(crackLv);
    const s1 = runStep(Lc, initState(Lc), MV.R, 1);
    assert.equal(s1.res, RES.OK);
    const s2 = runStep(Lc, s1.s, MV.R, 2);
    assert.equal(s2.res, RES.FALL);
    assert.ok(
      s2.events.some((e) => e.startsWith('crack:')),
      `Expected crack:<cell> event, got ${JSON.stringify(s2.events)}`,
    );
  });

  it('verifies goal hole: standing wins (RES.WIN), lying passes over (RES.OK)', () => {
    const goalLv = makeLevel({
      grid: [
        'nnnnn',
        'nnnnn',
      ],
      start: [0, 0],
      goal: [3, 0],
    });
    const L = compile(goalLv);
    const s1 = runStep(L, initState(L), MV.R, 1);
    assert.equal(s1.res, RES.OK);
    const s2 = runStep(L, s1.s, MV.R, 2);
    assert.equal(s2.res, RES.WIN);

    const goalPassLv = makeLevel({
      grid: [
        'nnnnn',
        'nnnnn',
      ],
      start: [0, 0],
      goal: [2, 0],
    });
    const Lp = compile(goalPassLv);
    const rPass = runStep(Lp, initState(Lp), MV.R, 1);
    assert.equal(rPass.res, RES.OK);
  });

  it('verifies soft & heavy switches and bridge open/close/toggle state transitions', () => {
    const swLv = makeLevel({
      grid: [
        'nnnnnn',
        'nnnnnn',
      ],
      start: [0, 0],
      goal: [5, 0],
      bridges: [
        { id: 0, open: false, cells: [[3, 0], [4, 0]] },
      ],
      switches: [
        { x: 2, y: 0, type: 'soft', targets: [{ bridge: 0, action: 'toggle' }] },
        { x: 3, y: 1, type: 'heavy', targets: [{ bridge: 0, action: 'close' }] },
      ],
    });
    const L = compile(swLv);
    const board = buildBoardPayload(L);
    assert.equal(board.switches.length, 2);
    assert.equal(board.switches[0]?.channel, 'amber');
    assert.equal(board.switches[1]?.channel, 'amber');

    // Step R from (0,0) -> lying on (1,0)&(2,0): hits soft switch at (2,0) -> opens bridge 0
    const r1 = runStep(L, initState(L), MV.R, 1);
    assert.equal(r1.res, RES.OK);
    assert.deepEqual(describeState(L, r1.s).open, [0]);

    // Step D -> lying on (1,1)&(2,1), then R -> standing on (3,1) heavy switch -> closes bridge 0
    const r2 = runStep(L, r1.s, MV.D, 2);
    assert.equal(r2.res, RES.OK);
    assert.deepEqual(describeState(L, r2.s).open, [0]);

    const r3 = runStep(L, r2.s, MV.R, 3);
    assert.equal(r3.res, RES.OK);
    assert.deepEqual(describeState(L, r3.s).open, []);

    // Verify heavy switch does NOT trigger for lying block
    const heavyIgnoreLv = makeLevel({
      grid: [
        'nnnnn',
        'nnnnn',
      ],
      start: [0, 0],
      goal: [4, 1],
      bridges: [{ id: 0, open: false, cells: [[4, 0]] }],
      switches: [{ x: 2, y: 0, type: 'heavy', targets: [{ bridge: 0, action: 'open' }] }],
    });
    const Lh = compile(heavyIgnoreLv);
    const rh = runStep(Lh, initState(Lh), MV.R, 1); // lying on (1,0)&(2,0)
    assert.equal(rh.res, RES.OK);
    assert.deepEqual(describeState(Lh, rh.s).open, []);
    assert.equal(rh.events.length, 0);
  });

  it('verifies split-cube mode: split, cube roll, swap, join, single cube on goal (RES.OK), and single cube fall', () => {
    const splitLv = makeLevel({
      grid: [
        'nnnnnn',
        'nnnnnn',
      ],
      start: [0, 0],
      goal: [5, 0],
      splitters: [
        { x: 3, y: 0, a: [1, 1], b: [4, 0] },
      ],
    });
    const L = compile(splitLv);
    const s1 = runStep(L, initState(L), MV.R, 1);
    assert.equal(s1.res, RES.OK);
    const s2 = runStep(L, s1.s, MV.R, 2);
    assert.equal(s2.res, RES.OK);
    assert.ok(s2.events.some((e) => e.startsWith('split:')));
    const fSplit = buildFramePayload(L, s2.s, null, false, 'rose', s2.moveEvent);
    assert.equal(fSplit.desc.mode, 'split');
    if (fSplit.desc.mode === 'split') {
      assert.equal(fSplit.desc.act, 0);
      assert.equal(fSplit.desc.cells.length, 2);
    }

    // Swap active cube (0 -> 1)
    const sSwap = runStep(L, s2.s, MV.S, 3);
    assert.equal(sSwap.res, RES.OK);
    const fSwap = buildFramePayload(L, sSwap.s, null, false, 'rose', sSwap.moveEvent);
    assert.equal(fSwap.desc.mode, 'split');
    if (fSwap.desc.mode === 'split') {
      assert.equal(fSwap.desc.act, 1);
    }

    // Move cube B (at 4,0) R onto goal (5,0): per packages/core, single cube on goal returns RES.OK and rests!
    const sCubeOnGoal = runStep(L, sSwap.s, MV.R, 4);
    assert.equal(sCubeOnGoal.res, RES.OK, 'Single split cube on goal must return RES.OK per packages/core');
    assert.equal(buildFramePayload(L, sCubeOnGoal.s, null, false).desc.mode, 'split');

    // Move cube B (at 5,0) R off void edge -> RES.FALL
    const sCubeFall = runStep(L, sCubeOnGoal.s, MV.R, 5);
    assert.equal(sCubeFall.res, RES.FALL);

    // Move cube B from (4,0) down to (4,1), left to (3,1), left to (2,1) -> adjacent to cube A (1,1) -> MERGE!
    let cur = sSwap.s;
    cur = step(L, cur, MV.D).s;
    cur = step(L, cur, MV.L).s;
    const rMerge = runStep(L, cur, MV.L, 6);
    assert.equal(rMerge.res, RES.OK);
    assert.ok(rMerge.events.includes('merge'));
    const fMerged = buildFramePayload(L, rMerge.s, null, false, 'rose', rMerge.moveEvent);
    assert.equal(fMerged.desc.mode, 'block');
    assert.equal(fMerged.desc.cells.length, 2);
  });

  it('embeds exact Step 2 RK4 physics constants, clipped goal shaft, edge collision, and zero debug overlays in BOARD_HTML', () => {
    assert.ok(BOARD_HTML.includes('var SUBSTEP_DT=1/480;'));
    assert.ok(BOARD_HTML.includes('var GRAVITY=72.0;'));
    assert.ok(BOARD_HTML.includes('var EXCESS_ENERGY=16.0;'));
    assert.ok(BOARD_HTML.includes('var MU_STATIC=0.42;'));
    assert.ok(BOARD_HTML.includes('var EDGE_RESTITUTION=0.28;'));
    assert.ok(BOARD_HTML.includes('settledOnce'));
    assert.ok(BOARD_HTML.includes('drawGoalClippedBlock'));
    assert.ok(BOARD_HTML.includes('totalEdgeHits'));
    assert.ok(BOARD_HTML.includes('run12RollAudit'));
    assert.equal(BOARD_HTML.includes('drawDebugOverlay'), false, 'Debug overlays must not be shipped');
  });
});
