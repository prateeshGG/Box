import type { KeyValueStorage } from './progressStore.js';

export const FINISHES = [
  { id: 'rose', name: 'Gloss Rose', desc: 'Signature lacquered pink', price: 0, colors: { top: '#ff5c93', left: '#ec2f6b', right: '#9e1443', spec: '#ff9ec2' } },
  { id: 'obsidian', name: 'Smoked Obsidian', desc: 'Volcanic glass \u00b7 rose rim', price: 100, colors: { top: '#434d66', left: '#262d40', right: '#141824', spec: '#ff70a0' } },
  { id: 'ivory', name: 'Ceramic Ivory', desc: 'Matte porcelain \u00b7 soft sheen', price: 180, colors: { top: '#f6f1f4', left: '#d9cdd5', right: '#9d909b', spec: '#ffffff' } },
  { id: 'glacier', name: 'Glacier Prism', desc: 'Translucent icy cyan glass', price: 240, colors: { top: '#98f0ff', left: '#53c8e6', right: '#236b8e', spec: '#e3fbff' } },
  { id: 'brass', name: 'Brushed Brass', desc: 'Satin champagne gold alloy', price: 320, colors: { top: '#ffe296', left: '#e5b34c', right: '#966b1d', spec: '#fff5d1' } },
  { id: 'jade', name: 'Celestial Jade', desc: 'Polished deep emerald stone', price: 400, colors: { top: '#7ef2cc', left: '#34b890', right: '#14614d', spec: '#d0ffef' } },
] as const;

export type FinishId = (typeof FINISHES)[number]['id'];

export const COIN_PACKS = [
  { id: 'small', tier: 'Small', coins: 150, price: '$0.99', best: false },
  { id: 'medium', tier: 'Medium', coins: 500, price: '$2.99', best: false },
  { id: 'large', tier: 'Vault', coins: 1400, price: '$6.99', best: true },
] as const;

const KEY = 'blockgame.shop.v1';

export interface ShopState {
  readonly owned: readonly string[];
  readonly adsRemoved: boolean;
}

export function parseShopState(raw: string | null): ShopState {
  const base: ShopState = { owned: ['rose'], adsRemoved: false };
  if (!raw) return base;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    const known = new Set<string>(FINISHES.map((f) => f.id));
    const owned = Array.isArray(o['owned']) ? o['owned'].filter((x): x is string => typeof x === 'string' && known.has(x)) : [];
    if (!owned.includes('rose')) owned.unshift('rose');
    return { owned, adsRemoved: o['adsRemoved'] === true };
  } catch {
    return base;
  }
}

/** Owned finishes and the remove-ads flag. Purchases are only recorded here after the store/coin step succeeded. */
export class ShopStore {
  private state: ShopState = { owned: ['rose'], adsRemoved: false };
  public constructor(private readonly storage: KeyValueStorage) {}

  public get(): ShopState {
    return this.state;
  }

  public async hydrate(): Promise<ShopState> {
    this.state = parseShopState(await Promise.resolve(this.storage.getItem(KEY)));
    return this.state;
  }

  public async addFinish(id: FinishId): Promise<ShopState> {
    if (!this.state.owned.includes(id)) this.state = { ...this.state, owned: [...this.state.owned, id] };
    await Promise.resolve(this.storage.setItem(KEY, JSON.stringify(this.state)));
    return this.state;
  }

  public async setAdsRemoved(v: boolean): Promise<ShopState> {
    this.state = { ...this.state, adsRemoved: v };
    await Promise.resolve(this.storage.setItem(KEY, JSON.stringify(this.state)));
    return this.state;
  }
}
