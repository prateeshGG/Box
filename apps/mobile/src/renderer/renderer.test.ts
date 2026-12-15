import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  compile,
  describe as describeState,
  initState,
  MOVE_CHARS,
  RES,
  step,
  type MoveChar,
} from '@blockgame/core';
import type { LevelData, LevelPackData } from '../types/level.js';
import { getHint } from '../game/hintService.js';
import {
  buildBoardScene,
  computeRollAnimation,
  fitCameraToAspect,
  setDeadEndDesaturation,
  updateBoardScene,
  updateHintOverlay,
} from './sceneBuilder.js';

const pack = JSON.parse(
  fs.readFileSync(new URL('../../../../../data/levels.json', import.meta.url), 'utf8'),
) as LevelPackData;

function getLevelById(id: number): LevelData {
  const lv = pack.levels.find((item) => item.id === id);
  assert.ok(lv, `Expected level ${id} in data/levels.json`);
  return lv;
}

describe('3D Board Renderer (sceneBuilder)', () => {
  const targetIds = [1, 36, 61, 100] as const;

  for (const levelId of targetIds) {
    it(`builds headless Three.js scene graph and replays solution to won state for level ${levelId}`, () => {
      const lv = getLevelById(levelId);
      const compiled = compile(lv);
      const graph = buildBoardScene(compiled);

      // Count expected normal (non-bridge) and fragile tiles
      let expectedNormal = 0;
      let expectedFragile = 0;
      for (let i = 0; i < compiled.N; i++) {
        if ((compiled.bridgeOf[i] ?? -1) >= 0) continue;
        if (compiled.kind[i] === 1) expectedNormal++;
        else if (compiled.kind[i] === 2) expectedFragile++;
      }

      const expectedSoft = (lv.switches ?? []).filter((s) => s.type === 'soft').length;
      const expectedHeavy = (lv.switches ?? []).filter((s) => s.type === 'heavy').length;
      const expectedBridges = (lv.bridges ?? []).length;
      const expectedSplitters = (lv.splitters ?? []).length;

      assert.equal(graph.normalTiles.length, expectedNormal);
      assert.equal(graph.fragileTiles.length, expectedFragile);
      assert.equal(graph.bridges.length, expectedBridges);
      assert.equal(graph.softSwitches.length, expectedSoft);
      assert.equal(graph.heavySwitches.length, expectedHeavy);
      assert.equal(graph.splitters.length, expectedSplitters);
      assert.equal(graph.goalGroup.children.length, 3); // core, ring, light beam
      assert.equal(graph.blockMesh.name, 'player-block');
      assert.equal(graph.cubes.length, 2);

      // Replay shipped solution through @blockgame/core and update scene graph each step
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

        const desc = updateBoardScene(graph, compiled, state);
        if (desc.mode === 'split') {
          sawSplitMode = true;
          assert.equal(graph.blockMesh.visible, false);
          assert.equal(graph.cubes[0].group.visible, true);
          assert.equal(graph.cubes[1].group.visible, true);
          assert.equal(graph.cubes[desc.act]!.glowRing.visible, true);
          assert.equal(graph.cubes[desc.act]!.chevron.visible, true);
          assert.equal(graph.cubes[desc.act ^ 1]!.glowRing.visible, false);
        } else {
          assert.equal(graph.blockMesh.visible, true);
          assert.equal(graph.cubes[0].group.visible, false);
          assert.equal(graph.cubes[1].group.visible, false);
        }
      }

      assert.equal(finalRes, RES.WIN);
      if (expectedSplitters > 0) {
        assert.equal(sawSplitMode, true, `Level ${levelId} should enter split mode during solution`);
      }

      const finalDesc = describeState(compiled, state);
      assert.equal(finalDesc.mode, 'block');
      assert.equal(finalDesc.cells.length, 1);
      assert.deepEqual(finalDesc.cells[0], lv.goal);
    });
  }

  it('computes roll, cube_step, and fall animation poses and hint/dead-end overlays', () => {
    const lv = getLevelById(1);
    const compiled = compile(lv);
    const graph = buildBoardScene(compiled);
    const s0 = initState(compiled);
    const firstMove = lv.solution[0]! as MoveChar;
    const step1 = step(compiled, s0, MOVE_CHARS.indexOf(firstMove));

    const fromDesc = describeState(compiled, s0);
    const toDesc = describeState(compiled, step1.s);

    const midRoll = computeRollAnimation({
      kind: 'roll',
      from: fromDesc,
      to: toDesc,
      move: firstMove,
      progress: 0.5,
    });
    assert.equal(midRoll.kind, 'roll');
    assert.equal(midRoll.opacity, 1);

    const fallPose = computeRollAnimation({
      kind: 'fall',
      from: fromDesc,
      to: fromDesc,
      move: 'L',
      progress: 0.8,
    });
    assert.ok(fallPose.position[1] < 0, 'Falling block should drop below y=0');
    assert.ok(fallPose.opacity < 1, 'Falling block should fade');

    // Hint overlays for all 3 tiers
    const h1 = getHint(compiled, s0, 'next_move');
    updateHintOverlay(graph, h1);
    assert.ok(graph.hintOverlayGroup.children.length >= 2);

    const h2 = getHint(compiled, s0, 'next_3_moves');
    updateHintOverlay(graph, h2);
    assert.ok(graph.hintOverlayGroup.children.length >= 4);

    const h3 = getHint(compiled, s0, 'full_solution');
    updateHintOverlay(graph, h3);
    assert.ok(graph.hintOverlayGroup.children.length >= lv.par);

    // Dead-end desaturation toggle
    setDeadEndDesaturation(graph, true);
    assert.equal(graph.isDesaturated, true);
    setDeadEndDesaturation(graph, false);
    assert.equal(graph.isDesaturated, false);
  });
});

describe('Camera aspect fitting (regression: stretched board on non-square viewports)', () => {
  it('keeps tiles square and the board in view for portrait, landscape and invalid aspects', () => {
    const graph = buildBoardScene(compile(getLevelById(1)));
    const span = Math.max(graph.width, graph.height) * 0.9 + 2;

    for (const aspect of [0.46, 1, 1.78]) {
      fitCameraToAspect(graph, aspect);
      const w = graph.camera.right - graph.camera.left;
      const h = graph.camera.top - graph.camera.bottom;
      assert.ok(Math.abs(w / h - aspect) < 1e-9, `frustum aspect ${w / h} should equal ${aspect}`);
      assert.ok(Math.min(w, h) >= span * 2 - 1e-9, 'shorter axis must still cover the base span');
    }

    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      fitCameraToAspect(graph, bad);
      assert.equal(graph.camera.right - graph.camera.left, graph.camera.top - graph.camera.bottom);
    }
  });
});
