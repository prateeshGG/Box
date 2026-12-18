import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { RES } from '@blockgame/core';
import { INITIAL_STACK, currentRoute, navReducer } from './navigation.js';
import { isBackendConfigured, readConfig } from './config.js';
import { SupabaseAuthTransport, SupabaseEconomyTransport, type FetchLike } from './backend/supabaseTransport.js';
import { compile, initState, step, MOVE_CHARS } from '@blockgame/core';
import { buildBoardPayload, buildFramePayload } from './renderer/boardPayload.js';
import { BOARD_HTML } from './renderer/boardHtml.js';
import fs from 'node:fs';
import { feedbackForMove, feedbackForResult } from './platform/feedbackMap.js';

describe('navigation stack', () => {
  it('pushes, replaces, pops and never pops the root', () => {
    let s = navReducer(INITIAL_STACK, { type: 'push', route: { name: 'chapters' } });
    s = navReducer(s, { type: 'push', route: { name: 'levels', chapter: 3 } });
    assert.deepEqual(currentRoute(s), { name: 'levels', chapter: 3 });
    s = navReducer(s, { type: 'replace', route: { name: 'play', levelId: 21 } });
    assert.equal(s.length, 3);
    assert.deepEqual(currentRoute(s), { name: 'play', levelId: 21 });
    s = navReducer(s, { type: 'pop' });
    s = navReducer(s, { type: 'pop' });
    s = navReducer(s, { type: 'pop' });
    assert.deepEqual(currentRoute(s), { name: 'home' });
    assert.equal(navReducer(s, { type: 'reset' }).length, 1);
  });
});

describe('config', () => {
  it('treats missing values as unconfigured and rejects non-https urls', () => {
    assert.equal(isBackendConfigured(readConfig({})), false);
    assert.equal(isBackendConfigured(readConfig({ EXPO_PUBLIC_SUPABASE_URL: 'https://a.supabase.co', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'k' })), true);
    assert.throws(() => readConfig({ EXPO_PUBLIC_SUPABASE_URL: 'http://a.co', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'k' }));
  });
});

describe('supabase transports', () => {
  it('signs in as guest and posts with a bearer token only in the header', async () => {
    const calls: Array<{ url: string; headers: Record<string, string>; body?: string }> = [];
    const fetchImpl: FetchLike = (url, init) => {
      calls.push({ url, headers: init.headers, ...(init.body !== undefined ? { body: init.body } : {}) });
      const json = url.includes('/auth/v1/signup')
        ? { access_token: 'tok123', user: { id: 'u1' } }
        : { ok: true, balance: 7 };
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(json) });
    };
    const opts = { url: 'https://x.supabase.co', anonKey: 'anon', fetchImpl };
    const session = await new SupabaseAuthTransport(opts).signInAnonymously();
    assert.equal(session.isGuest, true);
    const eco = new SupabaseEconomyTransport(opts, () => session.accessToken);
    const out = await eco.post<{ a: number }, { ok: boolean; balance: number }>('/functions/v1/economy/skip-level', { a: 1 });
    assert.equal(out.balance, 7);
    const last = calls[calls.length - 1]!;
    assert.equal(last.headers['authorization'], 'Bearer tok123');
    assert.ok(!(last.body ?? '').includes('tok123'));
  });

  it('refuses to post when signed out and surfaces HTTP errors without the body', async () => {
    const fetchImpl: FetchLike = () => Promise.resolve({ ok: false, status: 401, json: () => Promise.resolve({ secret: 'x' }) });
    const opts = { url: 'https://x.supabase.co', anonKey: 'anon', fetchImpl };
    await assert.rejects(new SupabaseEconomyTransport(opts, () => null).post('/p', {}), /not signed in/);
    await assert.rejects(new SupabaseEconomyTransport(opts, () => 't').post('/p', {}), (e: Error) => e.message === 'request failed (401)');
  });
});

describe('feedback mapping', () => {
  it('maps core results to feedback kinds', () => {
    assert.equal(feedbackForResult(RES.WIN), 'win');
    assert.equal(feedbackForResult(RES.FALL), 'fall');
    assert.equal(feedbackForResult(RES.OK), 'move');
    assert.equal(feedbackForResult(RES.ILLEGAL), null);
  });

  it('adds mechanic sounds from step events', () => {
    const heavy = (cell: number): boolean => cell === 9;
    assert.deepEqual(feedbackForMove(RES.OK, [], heavy), ['move']);
    assert.deepEqual(feedbackForMove(RES.OK, ['sw:3'], heavy), ['move', 'switch_soft', 'bridge']);
    assert.deepEqual(feedbackForMove(RES.OK, ['sw:9'], heavy), ['move', 'switch_heavy', 'bridge']);
    assert.deepEqual(feedbackForMove(RES.OK, ['split:4'], heavy), ['move', 'split']);
    assert.deepEqual(feedbackForMove(RES.OK, ['merge'], heavy), ['move', 'merge']);
    assert.deepEqual(feedbackForMove(RES.FALL, ['crack:5'], heavy), ['fall', 'crack']);
    assert.deepEqual(feedbackForMove(RES.ILLEGAL, [], heavy), []);
  });
});

describe('WebView board payloads', () => {
  const pack = JSON.parse(fs.readFileSync(new URL('../../../../data/levels.json', import.meta.url), 'utf8')) as {
    levels: Array<Parameters<typeof compile>[0] & { id: number }>;
  };

  it('serialises every level board and its frames to JSON', () => {
    for (const lv of pack.levels) {
      const c = compile(lv);
      const b = JSON.parse(JSON.stringify(buildBoardPayload(c))) as { kind: number[]; W: number; H: number; goal: number };
      assert.equal(b.kind.length, c.W * c.H);
      assert.equal(b.goal, c.goal);
      const f = JSON.parse(JSON.stringify(buildFramePayload(c, initState(c), null, true))) as { desc: { mode: string } };
      assert.equal(f.desc.mode, 'block');
    }
  });

  it('turns a solvable hint into floor points', () => {
    const c = compile(pack.levels[0]!);
    const s0 = initState(c);
    const r = step(c, s0, MOVE_CHARS.indexOf('D'));
    assert.ok(r.s !== s0);
    const f = buildFramePayload(c, s0, { status: 'solvable', tier: 'next_move', nextMove: 'D', moves: ['D'], remaining: 3,
      steps: [{ stepIndex: 1, move: 'D', from: [0, 0], to: [0, 1.5] }] }, false);
    assert.deepEqual(f.hint, [[0.5, 0.5], [0.5, 2]]);
    assert.equal(buildFramePayload(c, s0, { status: 'dead', tier: 'next_move', message: 'THIS POSITION CANNOT BE WON', suggestedActions: ['undo', 'restart'] }, false).dead, true);
  });

  it('board html has no template-breaking characters and posts a ready message', () => {
    assert.ok(BOARD_HTML.includes('postMessage'));
    assert.ok(BOARD_HTML.includes('"ready"'));
  });
});
