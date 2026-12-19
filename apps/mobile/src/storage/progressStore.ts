import type { MoveChar } from '@blockgame/core';
import type { ResumePayload, StarRating } from '../game/gameController.js';

export const PROGRESS_STORAGE_KEY = 'blockgame.progress.v1' as const;

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null> | string | null;
  setItem(key: string, value: string): Promise<void> | void;
  removeItem(key: string): Promise<void> | void;
}

export class MemoryStorageAdapter implements KeyValueStorage {
  private readonly store = new Map<string, string>();

  public getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  public setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  public removeItem(key: string): void {
    this.store.delete(key);
  }
}

export interface LevelProgressEntry {
  readonly completed: boolean;
  readonly stars: StarRating;
  readonly bestMoves: number;
}

export interface EquippedCosmetics {
  readonly blockSkin: string;
  readonly tileTheme: string;
  readonly trailEffect: string;
}

export interface SavedResumeState extends ResumePayload {
  readonly updatedAt: number;
}

export interface PlayerProgressState {
  readonly version: 1;
  readonly unlockedChapter: number;
  readonly unlockedLevelId: number;
  readonly coins: number;
  readonly levelProgress: Record<string, LevelProgressEntry>;
  readonly equippedCosmetics: EquippedCosmetics;
  readonly resumeState: SavedResumeState | null;
}

export function createDefaultProgressState(): PlayerProgressState {
  return {
    version: 1,
    unlockedChapter: 1,
    unlockedLevelId: 1,
    coins: 100,
    levelProgress: {},
    equippedCosmetics: {
      blockSkin: 'amber-classic',
      tileTheme: 'slate-prism',
      trailEffect: 'none',
    },
    resumeState: null,
  };
}

function isMoveChar(v: unknown): v is MoveChar {
  return v === 'L' || v === 'R' || v === 'U' || v === 'D' || v === 'S';
}

function parseProgressState(raw: string): PlayerProgressState {
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object') {
    return createDefaultProgressState();
  }
  const obj = parsed as Record<string, unknown>;
  const defaults = createDefaultProgressState();

  const unlockedChapter =
    typeof obj['unlockedChapter'] === 'number' && Number.isInteger(obj['unlockedChapter'])
      ? Math.max(1, obj['unlockedChapter'])
      : defaults.unlockedChapter;

  const unlockedLevelId =
    typeof obj['unlockedLevelId'] === 'number' && Number.isInteger(obj['unlockedLevelId'])
      ? Math.max(1, obj['unlockedLevelId'])
      : defaults.unlockedLevelId;

  const coins =
    typeof obj['coins'] === 'number' && Number.isFinite(obj['coins']) && obj['coins'] >= 0
      ? Math.floor(obj['coins'])
      : defaults.coins;

  const levelProgress: Record<string, LevelProgressEntry> = {};
  if (obj['levelProgress'] && typeof obj['levelProgress'] === 'object') {
    for (const [k, entry] of Object.entries(obj['levelProgress'] as Record<string, unknown>)) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      const stars = e['stars'];
      const bestMoves = e['bestMoves'];
      const completed = e['completed'];
      if (
        typeof completed === 'boolean' &&
        (stars === 0 || stars === 1 || stars === 2 || stars === 3) &&
        typeof bestMoves === 'number' &&
        Number.isInteger(bestMoves) &&
        bestMoves > 0
      ) {
        levelProgress[k] = { completed, stars, bestMoves };
      }
    }
  }

  let equippedCosmetics = defaults.equippedCosmetics;
  if (obj['equippedCosmetics'] && typeof obj['equippedCosmetics'] === 'object') {
    const c = obj['equippedCosmetics'] as Record<string, unknown>;
    equippedCosmetics = {
      blockSkin: typeof c['blockSkin'] === 'string' ? c['blockSkin'] : defaults.equippedCosmetics.blockSkin,
      tileTheme: typeof c['tileTheme'] === 'string' ? c['tileTheme'] : defaults.equippedCosmetics.tileTheme,
      trailEffect:
        typeof c['trailEffect'] === 'string' ? c['trailEffect'] : defaults.equippedCosmetics.trailEffect,
    };
  }

  let resumeState: SavedResumeState | null = null;
  if (obj['resumeState'] && typeof obj['resumeState'] === 'object') {
    const r = obj['resumeState'] as Record<string, unknown>;
    if (
      typeof r['levelId'] === 'number' &&
      typeof r['state'] === 'number' &&
      typeof r['moveCount'] === 'number' &&
      Array.isArray(r['moveHistory']) &&
      r['moveHistory'].every(isMoveChar) &&
      typeof r['updatedAt'] === 'number'
    ) {
      resumeState = {
        levelId: r['levelId'],
        state: r['state'],
        moveCount: r['moveCount'],
        moveHistory: [...r['moveHistory']],
        updatedAt: r['updatedAt'],
      };
    }
  }

  return {
    version: 1,
    unlockedChapter,
    unlockedLevelId,
    coins,
    levelProgress,
    equippedCosmetics,
    resumeState,
  };
}

export class ProgressStore {
  private readonly storage: KeyValueStorage;
  private readonly storageKey: string;
  private state: PlayerProgressState;

  public constructor(storage: KeyValueStorage, storageKey: string = PROGRESS_STORAGE_KEY) {
    this.storage = storage;
    this.storageKey = storageKey;
    this.state = createDefaultProgressState();
  }

  public getState(): PlayerProgressState {
    return this.state;
  }

  public async hydrate(): Promise<PlayerProgressState> {
    const raw = await this.storage.getItem(this.storageKey);
    if (!raw) {
      this.state = createDefaultProgressState();
      return this.state;
    }
    try {
      this.state = parseProgressState(raw);
    } catch {
      this.state = createDefaultProgressState();
    }
    return this.state;
  }

  public async persist(): Promise<void> {
    await this.storage.setItem(this.storageKey, JSON.stringify(this.state));
  }

  public async recordLevelCompletion(
    levelId: number,
    moves: number,
    stars: StarRating,
    coinReward = 25,
  ): Promise<PlayerProgressState> {
    const key = String(levelId);
    const existing = this.state.levelProgress[key];
    const bestMoves = existing ? Math.min(existing.bestMoves, moves) : moves;
    const bestStars: StarRating = existing ? (Math.max(existing.stars, stars) as StarRating) : stars;

    const nextLevelId = Math.min(100, Math.max(this.state.unlockedLevelId, levelId + 1));
    const nextChapter = Math.min(10, Math.max(this.state.unlockedChapter, Math.ceil(nextLevelId / 10)));
    const earnedCoins = existing ? Math.max(0, (bestStars - existing.stars) * 10) : coinReward + stars * 5;

    this.state = {
      ...this.state,
      unlockedLevelId: nextLevelId,
      unlockedChapter: nextChapter,
      coins: this.state.coins + earnedCoins,
      levelProgress: {
        ...this.state.levelProgress,
        [key]: {
          completed: true,
          stars: bestStars,
          bestMoves,
        },
      },
      resumeState: this.state.resumeState?.levelId === levelId ? null : this.state.resumeState,
    };

    await this.persist();
    return this.state;
  }

  public async saveResumeState(payload: ResumePayload, now = Date.now()): Promise<PlayerProgressState> {
    this.state = {
      ...this.state,
      resumeState: {
        ...payload,
        moveHistory: [...payload.moveHistory],
        updatedAt: now,
      },
    };
    await this.persist();
    return this.state;
  }

  public async clearResumeState(): Promise<PlayerProgressState> {
    this.state = {
      ...this.state,
      resumeState: null,
    };
    await this.persist();
    return this.state;
  }

  public async equipCosmetic(partial: Partial<EquippedCosmetics>): Promise<PlayerProgressState> {
    this.state = {
      ...this.state,
      equippedCosmetics: {
        ...this.state.equippedCosmetics,
        ...partial,
      },
    };
    await this.persist();
    return this.state;
  }

  /** Removes coins if the balance covers it; returns null (and changes nothing) when it does not. */
  public async spendCoins(amount: number): Promise<PlayerProgressState | null> {
    if (!Number.isInteger(amount) || amount < 0 || amount > this.state.coins) return null;
    this.state = { ...this.state, coins: this.state.coins - amount };
    await this.persist();
    return this.state;
  }

  public async addCoins(amount: number): Promise<PlayerProgressState> {
    if (!Number.isInteger(amount) || amount <= 0) return this.state;
    this.state = { ...this.state, coins: this.state.coins + amount };
    await this.persist();
    return this.state;
  }

  public getTotalStars(): number {
    return Object.values(this.state.levelProgress).reduce((sum, entry) => sum + entry.stars, 0);
  }

  public getChapterStars(chapter: number): number {
    const startId = (chapter - 1) * 10 + 1;
    let total = 0;
    for (let id = startId; id < startId + 10; id++) {
      total += this.state.levelProgress[String(id)]?.stars ?? 0;
    }
    return total;
  }
}
