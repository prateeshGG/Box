import type { KeyValueStorage } from './progressStore.js';

export interface Prefs {
  readonly music: boolean;
  readonly haptics: boolean;
  readonly reducedMotion: boolean;
}

export const DEFAULT_PREFS: Prefs = { music: true, haptics: true, reducedMotion: false };
export const PREFS_KEY = 'blockgame.prefs.v1';

export function parsePrefs(raw: string | null): Prefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    return {
      music: typeof o['music'] === 'boolean' ? o['music'] : DEFAULT_PREFS.music,
      haptics: typeof o['haptics'] === 'boolean' ? o['haptics'] : DEFAULT_PREFS.haptics,
      reducedMotion: typeof o['reducedMotion'] === 'boolean' ? o['reducedMotion'] : DEFAULT_PREFS.reducedMotion,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function loadPrefs(storage: KeyValueStorage): Promise<Prefs> {
  return parsePrefs(await Promise.resolve(storage.getItem(PREFS_KEY)));
}

export async function savePrefs(storage: KeyValueStorage, prefs: Prefs): Promise<void> {
  await Promise.resolve(storage.setItem(PREFS_KEY, JSON.stringify(prefs)));
}
