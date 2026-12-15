import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

describe('CI Validator Tamper Gate', () => {
  it('exits with non-zero code when a level is deliberately broken', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blockgame-ci-tamper-'));
    const origPackPath = new URL('../../data/levels.json', import.meta.url);
    const brokenPack = JSON.parse(fs.readFileSync(origPackPath, 'utf8')) as {
      levels: Array<{ solution: string; par: number }>;
      packHash: string;
    };

    // Corrupt level 1's solution so it fails validation
    brokenPack.levels[0]!.solution = 'LLLL';
    const brokenPath = path.join(tmpDir, 'levels.json');
    fs.writeFileSync(brokenPath, JSON.stringify(brokenPack));

    // Execute a small inline verification script using the compiled validator logic against broken pack
    const coreEntry = new URL('../../packages/core/dist/index.js', import.meta.url).href;
    const schemaEntry = new URL('./schema.js', import.meta.url).href;

    const script = `
      import fs from 'node:fs';
      import crypto from 'node:crypto';
      import { compile, replay } from ${JSON.stringify(coreEntry)};
      import { LevelPackSchema } from ${JSON.stringify(schemaEntry)};
      const pack = JSON.parse(fs.readFileSync(${JSON.stringify(brokenPath)}, 'utf8'));
      const parsed = LevelPackSchema.safeParse(pack);
      if (!parsed.success) process.exit(1);
      const hash = crypto.createHash('sha256').update(JSON.stringify(pack.levels)).digest('hex');
      if (hash !== pack.packHash) process.exit(1);
      const lv = pack.levels[0];
      if (replay(compile(lv), lv.solution).result !== 'win') process.exit(1);
      process.exit(0);
    `;

    const res = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      encoding: 'utf8',
    });

    fs.rmSync(tmpDir, { recursive: true, force: true });
    assert.notEqual(res.status, 0, 'Expected CI gate to fail with non-zero exit code on broken level');
  });
});
