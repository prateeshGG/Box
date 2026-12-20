import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  compile,
  initState,
  MOVE_CHARS,
  RES,
  step,
} from '@blockgame/core';
import type { LevelData, LevelPackData } from '../types/level.js';
import { getHint } from '../game/hintService.js';
import { FINISHES } from '../storage/shopStore.js';
import { BLOCK_FINISH_PALETTES, getBlockFinishPalettes } from './blockFinishes.js';
import { BOARD_HTML } from './boardHtml.js';
import { bridgeIdToChannel, buildBoardPayload, buildFramePayload } from './boardPayload.js';

const pack = JSON.parse(
  fs.readFileSync(new URL('../../../../../data/levels.json', import.meta.url), 'utf8'),
) as LevelPackData;

function getLevelById(id: number): LevelData {
  const lv = pack.levels.find((item) => item.id === id);
  assert.ok(lv, `Expected level ${id} in data/levels.json`);
  return lv;
}

describe('2D Canvas WebView Renderer (boardPayload + blockFinishes + boardHtml)', () => {
  const targetIds = [1, 36, 61, 100] as const;

  for (const levelId of targetIds) {
    it(`serializes board and replays full @blockgame/core solution to WIN for level ${levelId}`, () => {
      const lv = getLevelById(levelId);
      const compiled = compile(lv);
      const board = buildBoardPayload(compiled);

      assert.equal(board.W, compiled.W);
      assert.equal(board.H, compiled.H);
      assert.equal(board.kind.length, compiled.N);
      assert.equal(board.bridgeOf.length, compiled.N);
      assert.equal(board.start, compiled.start);
      assert.equal(board.goal, compiled.goal);
      assert.equal(board.switches.length, (lv.switches ?? []).length);
      assert.equal(board.splitters.length, (lv.splitters ?? []).length);

      // Verify every switch inherits the channel of its controlled bridge
      for (let i = 0; i < board.switches.length; i++) {
        const sw = board.switches[i]!;
        const defSw = lv.switches![i]!;
        const expectedBridge = defSw.targets[0]?.bridge ?? 0;
        assert.equal(sw.bridge, expectedBridge);
        assert.equal(sw.channel, bridgeIdToChannel(expectedBridge));
      }

      let state = initState(compiled);
      let finalRes: number = RES.OK;
      let sawSplitMode = false;

      for (let i = 0; i < lv.solution.length; i++) {
        const ch = lv.solution[i]!;
        const mv = MOVE_CHARS.indexOf(ch);
        const r = step(compiled, state, mv);
        finalRes = r.res;
        assert.ok(r.res === RES.OK || r.res === RES.WIN, `Unexpected res ${r.res} at step ${i}`);
        state = r.s;

        const frame = buildFramePayload(compiled, state, null, false, 'rose');
        if (frame.desc.mode === 'split') {
          sawSplitMode = true;
          assert.equal(frame.desc.cells.length, 2);
          assert.ok(frame.desc.act === 0 || frame.desc.act === 1);
        } else {
          assert.ok(frame.desc.cells.length === 1 || frame.desc.cells.length === 2);
        }
      }

      assert.equal(finalRes, RES.WIN);
      if ((lv.splitters ?? []).length > 0) {
        assert.equal(sawSplitMode, true, `Level ${levelId} should enter split mode during solution`);
      }

      const finalFrame = buildFramePayload(compiled, state, null, false);
      assert.equal(finalFrame.desc.mode, 'block');
      assert.equal(finalFrame.desc.cells.length, 1);
      assert.deepEqual(finalFrame.desc.cells[0], lv.goal);
    });
  }

  it('maps bridge channels 0, 1, 2 to amber, cyan, emerald', () => {
    assert.equal(bridgeIdToChannel(0), 'amber');
    assert.equal(bridgeIdToChannel(1), 'cyan');
    assert.equal(bridgeIdToChannel(2), 'emerald');
  });

  it('keeps default Gloss Rose pixel-identical to the approved preview and derives all 6 shop finishes', () => {
    const rose = getBlockFinishPalettes('rose');
    assert.deepEqual(rose.active.deep, [111, 13, 46]);
    assert.deepEqual(rose.active.right, [158, 20, 67]);
    assert.deepEqual(rose.active.left, [236, 47, 107]);
    assert.deepEqual(rose.active.top, [255, 92, 147]);
    assert.deepEqual(rose.active.spec, [255, 158, 194]);
    assert.deepEqual(rose.inactive.top, [158, 54, 106]);

    for (const f of FINISHES) {
      const pal = BLOCK_FINISH_PALETTES[f.id];
      assert.ok(pal, `Expected palette for finish ${f.id}`);
      for (const stop of [pal.active.deep, pal.active.right, pal.active.left, pal.active.top, pal.active.spec]) {
        assert.equal(stop.length, 3);
        for (const ch of stop) {
          assert.ok(Number.isInteger(ch) && ch >= 0 && ch <= 255);
        }
      }
    }
  });

  it('builds hint overlays for all 3 tiers and dead-end state', () => {
    const lv = getLevelById(1);
    const compiled = compile(lv);
    const s0 = initState(compiled);

    const h1 = getHint(compiled, s0, 'next_move');
    const f1 = buildFramePayload(compiled, s0, h1, false);
    assert.ok(f1.hint && f1.hint.length >= 2);
    assert.equal(f1.dead, false);

    const h2 = getHint(compiled, s0, 'next_3_moves');
    const f2 = buildFramePayload(compiled, s0, h2, false);
    assert.ok(f2.hint && f2.hint.length >= 4);

    const h3 = getHint(compiled, s0, 'full_solution');
    const f3 = buildFramePayload(compiled, s0, h3, false);
    assert.ok(f3.hint && f3.hint.length >= lv.par);
  });

  it('embeds exact preview projector constants and all reference tile/block renderers in BOARD_HTML', () => {
    assert.ok(BOARD_HTML.includes('var YAW=-0.66;'));
    assert.ok(BOARD_HTML.includes('var PITCH=0.64;'));
    assert.ok(BOARD_HTML.includes('16/(16-pz*0.36)'));
    assert.ok(BOARD_HTML.includes('bridge_closed'));
    assert.ok(BOARD_HTML.includes('bridge_amber'));
    assert.ok(BOARD_HTML.includes('bridge_cyan'));
    assert.ok(BOARD_HTML.includes('bridge_emerald'));
    assert.ok(BOARD_HTML.includes('soft_'));
    assert.ok(BOARD_HTML.includes('heavy_'));
    assert.ok(BOARD_HTML.includes('splitter'));
    assert.ok(BOARD_HTML.includes('glass'));
    assert.ok(BOARD_HTML.includes('goal'));
    assert.ok(BOARD_HTML.includes('start'));
    assert.ok(BOARD_HTML.includes('postMessage'));
    assert.ok(BOARD_HTML.includes('"ready"'));
  });
});
