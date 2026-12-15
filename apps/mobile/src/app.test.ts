import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { RES } from '@blockgame/core';
import { INITIAL_STACK, currentRoute, navReducer } from './navigation.js';
import { isBackendConfigured, readConfig } from './config.js';
import { SupabaseAuthTransport, SupabaseEconomyTransport, type FetchLike } from './backend/supabaseTransport.js';
import { createGLCanvas } from './renderer/glCanvas.js';
import { feedbackForResult } from './platform/feedbackMap.js';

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
});

describe('GL canvas stand-in', () => {
  it('gives three.js the DOM-like members it touches without needing document', () => {
    const gl = { drawingBufferWidth: 800, drawingBufferHeight: 1600 };
    const c = createGLCanvas(gl) as unknown as {
      width: number; height: number; style: object; addEventListener(): void; getContext(): unknown;
    };
    assert.equal(c.width, 800);
    assert.equal(c.height, 1600);
    assert.deepEqual(c.style, {});
    assert.equal(c.getContext(), gl);
    assert.doesNotThrow(() => c.addEventListener());
    assert.equal(typeof (globalThis as { document?: unknown }).document, 'undefined');
  });
});
