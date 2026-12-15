import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LevelPackSchema, LevelSchema } from './schema.js';

const rawPack: unknown = JSON.parse(
  fs.readFileSync(new URL('../../data/levels.json', import.meta.url), 'utf8'),
);

describe('Level and LevelPack Zod schemas', () => {
  it('validates the full level pack and all 100 levels in data/levels.json', () => {
    const packResult = LevelPackSchema.safeParse(rawPack);
    assert.equal(packResult.success, true, packResult.success ? '' : packResult.error.message);
    assert.equal(packResult.data.levels.length, 100);

    for (const lv of packResult.data.levels) {
      const lvResult = LevelSchema.safeParse(lv);
      assert.equal(lvResult.success, true, `level ${lv.id} failed schema validation`);
    }
  });

  it('rejects a level containing an unknown extra field', () => {
    const packResult = LevelPackSchema.parse(rawPack);
    const sample = structuredClone(packResult.levels[0]!);
    const withUnknownField: Record<string, unknown> = {
      ...sample,
      unexpectedExtraField: 'should-fail',
    };

    const result = LevelSchema.safeParse(withUnknownField);
    assert.equal(result.success, false, 'Expected unknown extra field to be rejected');
    if (!result.success) {
      assert.ok(
        result.error.issues.some((issue) => issue.code === 'unrecognized_keys'),
        `Expected unrecognized_keys issue, got: ${JSON.stringify(result.error.issues)}`,
      );
    }
  });

  it('rejects a level with an invalid grid character (e.g. "x" or "?")', () => {
    const packResult = LevelPackSchema.parse(rawPack);

    const badCharX = structuredClone(packResult.levels[0]!);
    badCharX.grid[0] = 'x' + badCharX.grid[0]!.slice(1);
    const resultX = LevelSchema.safeParse(badCharX);
    assert.equal(resultX.success, false, 'Expected grid char "x" to be rejected');

    const badCharQ = structuredClone(packResult.levels[0]!);
    badCharQ.grid[0] = '?' + badCharQ.grid[0]!.slice(1);
    const resultQ = LevelSchema.safeParse(badCharQ);
    assert.equal(resultQ.success, false, 'Expected grid char "?" to be rejected');
  });
});
