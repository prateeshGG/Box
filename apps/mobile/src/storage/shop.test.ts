import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { MemoryStorageAdapter, ProgressStore } from './progressStore.js';
import { ShopStore, parseShopState, FINISHES } from './shopStore.js';
import { parsePrefs, DEFAULT_PREFS } from './prefs.js';

test('spendCoins refuses when the balance is too low and changes nothing', async () => {
  const store = new ProgressStore(new MemoryStorageAdapter());
  await store.hydrate();
  assert.equal(await store.spendCoins(101), null);
  assert.equal(store.getState().coins, 100);
  const after = await store.spendCoins(40);
  assert.equal(after?.coins, 60);
  assert.equal(await store.spendCoins(-1), null);
  assert.equal(await store.spendCoins(1.5), null);
});

test('addCoins only accepts positive integers', async () => {
  const store = new ProgressStore(new MemoryStorageAdapter());
  await store.hydrate();
  assert.equal((await store.addCoins(0)).coins, 100);
  assert.equal((await store.addCoins(50)).coins, 150);
});

test('shop state always owns the free finish, drops unknown ids and survives bad JSON', () => {
  assert.deepEqual(parseShopState(null).owned, ['rose']);
  assert.deepEqual(parseShopState('not json').owned, ['rose']);
  const s = parseShopState(JSON.stringify({ owned: ['obsidian', 'bogus'], adsRemoved: true }));
  assert.deepEqual(s.owned, ['rose', 'obsidian']);
  assert.equal(s.adsRemoved, true);
});

test('ShopStore persists purchases', async () => {
  const mem = new MemoryStorageAdapter();
  const a = new ShopStore(mem);
  await a.hydrate();
  await a.addFinish('ivory');
  await a.addFinish('ivory');
  const b = new ShopStore(mem);
  assert.deepEqual((await b.hydrate()).owned, ['rose', 'ivory']);
  assert.ok(FINISHES.length === 6);
});

test('prefs fall back to defaults', () => {
  assert.deepEqual(parsePrefs(null), DEFAULT_PREFS);
  assert.deepEqual(parsePrefs('{"haptics":false}'), { ...DEFAULT_PREFS, haptics: false });
  assert.deepEqual(parsePrefs('garbage'), DEFAULT_PREFS);
});
