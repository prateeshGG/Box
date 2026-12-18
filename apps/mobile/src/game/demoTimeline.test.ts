import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { compile, describe as describeState, initState, RES } from '@blockgame/core';
import type { LevelPackData } from '../types/level.js';
import { buildDemoTimeline } from './demoTimeline.js';

const pack = JSON.parse(
  fs.readFileSync(new URL('../../../../../data/levels.json', import.meta.url), 'utf8'),
) as LevelPackData;

describe('Hint video timeline', () => {
  it('replays an exact-par winning path from the start of every level', () => {
    for (const lv of pack.levels) {
      const c = compile(lv);
      const t = buildDemoTimeline(c, initState(c));
      assert.ok(t, `level ${lv.id} has no timeline`);
      assert.equal(t.moves.length, lv.par, `level ${lv.id} timeline length != par`);
      assert.equal(t.states.length, t.moves.length + 1);
      assert.equal(t.results[t.results.length - 1], RES.WIN);
      assert.equal(describeState(c, t.states[0]!).mode !== undefined, true);
    }
  });

  it('starts from a mid-level position and returns null once won', () => {
    const lv = pack.levels[5]!;
    const c = compile(lv);
    const t = buildDemoTimeline(c, initState(c))!;
    const mid = buildDemoTimeline(c, t.states[2]!)!;
    assert.equal(mid.moves.length, lv.par - 2);
    assert.equal(buildDemoTimeline(c, t.states[t.states.length - 1]!), null);
  });
});
