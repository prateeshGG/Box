import { asyncStorage } from './storage/asyncStorageAdapter.js';

const KEY = 'bp.crumbs.v1';
const MAX = 40;
let trail: string[] = [];

/** Records a breadcrumb; persisted so the last step before a native crash survives a restart. */
export function crumb(msg: string): void {
  trail = [...trail, `${new Date().toISOString().slice(11, 19)} ${msg}`].slice(-MAX);
  try {
    void Promise.resolve(asyncStorage.setItem(KEY, JSON.stringify(trail))).catch(() => undefined);
  } catch {
    // diagnostics must never throw
  }
}

export async function takePreviousTrail(): Promise<string[]> {
  try {
    const raw = await asyncStorage.getItem(KEY);
    await asyncStorage.removeItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

interface ErrorUtilsLike {
  getGlobalHandler(): (e: unknown, fatal?: boolean) => void;
  setGlobalHandler(h: (e: unknown, fatal?: boolean) => void): void;
}

export function installGlobalErrorTrail(): void {
  const eu = (globalThis as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils;
  if (!eu) return;
  const prev = eu.getGlobalHandler();
  eu.setGlobalHandler((e, fatal) => {
    crumb(`${fatal === true ? 'FATAL' : 'error'}: ${e instanceof Error ? e.message : String(e)}`);
    prev(e, fatal);
  });
}
