import type { LevelPackData } from './types/level.js';

declare const require: (path: string) => unknown;

/** The bundled level pack (data/levels.json); integrity is verified at startup via its packHash. */
export function loadBundledPack(): LevelPackData {
  return require('../../../data/levels.json') as LevelPackData;
}
