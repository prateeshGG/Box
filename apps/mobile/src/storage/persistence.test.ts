import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { MoveChar } from '@blockgame/core';
import type { LevelPackData } from '../types/level.js';
import { GameController } from '../game/gameController.js';
import { verifyLevelPackIntegrity } from './packIntegrity.js';
import { MemoryStorageAdapter, ProgressStore } from './progressStore.js';

const pack = JSON.parse(
  fs.readFileSync(new URL('../../../../../data/levels.json', import.meta.url), 'utf8'),
) as LevelPackData;

describe('Local Persistence Store & Pack Integrity', () => {
  it('persists completions, stars, coins, cosmetics, and resume state across app kill/reopen', async () => {
    const storage = new MemoryStorageAdapter();

    // Session 1: play, complete levels, equip cosmetic, save in-progress resume state
    const storeSession1 = new ProgressStore(storage);
    await storeSession1.hydrate();

    await storeSession1.recordLevelCompletion(1, 4, 3);
    await storeSession1.recordLevelCompletion(2, 6, 2);
    await storeSession1.equipCosmetic({ blockSkin: 'cobalt-prism', trailEffect: 'cyan-spark' });

    // Start level 3, make 2 moves, save resume payload
    const lv3 = pack.levels[2]!;
    const ctrl1 = new GameController(lv3);
    ctrl1.move(lv3.solution[0]! as MoveChar);
    ctrl1.move(lv3.solution[1]! as MoveChar);
    const resumePayload = ctrl1.exportResumePayload();
    assert.ok(resumePayload, 'Expected non-null resume payload after 2 moves');
    await storeSession1.saveResumeState(resumePayload, 1734300000000);

    const snapshotBeforeKill = storeSession1.getState();

    // Simulate killing the app: instantiate brand-new ProgressStore backed by same storage
    const storeSession2 = new ProgressStore(storage);
    const rehydrated = await storeSession2.hydrate();

    assert.deepEqual(rehydrated, snapshotBeforeKill);
    assert.equal(rehydrated.unlockedLevelId, 3);
    assert.equal(rehydrated.unlockedChapter, 1);
    assert.equal(rehydrated.levelProgress['1']?.stars, 3);
    assert.equal(rehydrated.levelProgress['1']?.bestMoves, 4);
    assert.equal(rehydrated.levelProgress['2']?.stars, 2);
    assert.equal(rehydrated.levelProgress['2']?.bestMoves, 6);
    assert.equal(storeSession2.getTotalStars(), 5);
    assert.equal(storeSession2.getChapterStars(1), 5);
    assert.equal(rehydrated.equippedCosmetics.blockSkin, 'cobalt-prism');
    assert.equal(rehydrated.equippedCosmetics.trailEffect, 'cyan-spark');
    assert.ok(rehydrated.resumeState);

    // Rehydrate GameController from persisted resume state and finish level 3 to win
    const ctrl2 = new GameController(lv3);
    const restoredSnap = ctrl2.restoreFromResume(rehydrated.resumeState);
    assert.equal(restoredSnap.moveCount, 2);
    for (let i = 2; i < lv3.solution.length; i++) {
      ctrl2.move(lv3.solution[i]! as MoveChar);
    }
    assert.equal(ctrl2.getSnapshot().status, 'won');
    assert.equal(ctrl2.getSnapshot().stars, 3);
  });

  it('passes pack integrity verification on bundled data/levels.json and catches tampering', () => {
    const valid = verifyLevelPackIntegrity(pack);
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.levelCount, 100);
      assert.equal(valid.computedHash, pack.packHash);
    }

    // Tamper with a level par value
    const tamperedLevelPack = structuredClone(pack) as {
      -readonly [K in keyof LevelPackData]: LevelPackData[K];
    } & { levels: Array<{ par: number }> };
    tamperedLevelPack.levels[0]!.par = 999;

    const failedLevelCheck = verifyLevelPackIntegrity(tamperedLevelPack as unknown as LevelPackData);
    assert.equal(failedLevelCheck.ok, false);
    if (!failedLevelCheck.ok) {
      assert.equal(failedLevelCheck.errorCode, 'PACK_INTEGRITY_MISMATCH');
      assert.equal(failedLevelCheck.title, 'LEVEL PACK INTEGRITY ERROR');
    }

    // Tamper with packHash directly
    const tamperedHashPack: LevelPackData = {
      ...pack,
      packHash: '0'.repeat(64),
    };
    const failedHashCheck = verifyLevelPackIntegrity(tamperedHashPack);
    assert.equal(failedHashCheck.ok, false);
  });
});
