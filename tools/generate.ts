// generate.ts - "generator proposes, solver disposes".
// Random constructive proposals are only a *source of candidates*. A candidate becomes a level
// ONLY if the exact solver proves it solvable, every mechanic is necessary, and metrics fit the slot.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {
  compile,
  analyze,
  replay,
  roll,
  type BridgeDef,
  type CompiledLevel,
  type Coord,
  type LevelDef,
  type Orientation,
  type SplitterDef,
  type SwitchDef,
} from '@blockgame/core';
import { refReplay } from '@blockgame/core/reference';
import type { LevelRecord } from './schema.js';

const SEED = Number(process.argv[2] ?? 20261215);
const GEN_VERSION = 2;
const MAX_STATES = 200000;
const ONLY = process.env['CH'] ? process.env['CH'].split(',').map(Number) : null;
const POOL_ENV = Number(process.env['POOL'] ?? 0);
const BUDGET_MS = Number(process.env['BUDGET_S'] ?? 240) * 1000;
const MERGE = process.env['MERGE'] === '1';
const DRY = process.env['DRY'] === '1';

type Rng = () => number;
type Range = readonly [number, number];

interface ChapterConfig {
  readonly name: string;
  readonly w: Range;
  readonly h: Range;
  readonly steps: Range;
  readonly par: Range;
  readonly dec: Range;
  readonly frag: Range;
  readonly br: Range;
  readonly ds: Range;
  readonly split: Range;
  readonly heavy: number;
  readonly dlen: Range;
  readonly minDead: number;
  readonly maxOpt: number;
}

interface ProposedDef extends Omit<LevelDef, 'id'> {
  readonly bridges: BridgeDef[];
  readonly switches: SwitchDef[];
  readonly splitters: SplitterDef[];
}

interface EvaluatedCandidate {
  readonly def: ProposedDef;
  readonly par: number;
  readonly solution: string;
  readonly metrics: {
    readonly states: number;
    readonly optimalSolutions: number;
    readonly deadStateRatio: number;
    readonly difficulty: number;
  };
  readonly mechanics: Array<'fragile' | 'soft-switch' | 'heavy-switch' | 'bridge' | 'splitter'>;
  hash?: string;
}

const GOAL_TRIES = Number(process.env['GOALS'] ?? 14);
function mulberry32(a: number): Rng {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ri = (rng: Rng, [a, b]: Range): number => a + Math.floor(rng() * (b - a + 1));

const shuffle = <T>(rng: Rng, arr: T[]): T[] => {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
};

const CHAPTERS: readonly ChapterConfig[] = [
  { name: 'First Steps', w: [5, 7], h: [5, 7], steps: [10, 18], par: [7, 18], dec: [5, 9], frag: [0, 0], br: [0, 0], ds: [0, 0], split: [0, 0], heavy: 0, dlen: [2, 4], minDead: 0, maxOpt: 2 },
  { name: 'Crumbling Tiles', w: [6, 8], h: [6, 8], steps: [16, 26], par: [9, 24], dec: [7, 13], frag: [2, 4], br: [0, 0], ds: [0, 0], split: [0, 0], heavy: 0, dlen: [2, 5], minDead: 0, maxOpt: 2 },
  { name: 'Soft Switches', w: [7, 9], h: [7, 9], steps: [20, 32], par: [12, 30], dec: [9, 15], frag: [1, 2], br: [1, 2], ds: [0, 1], split: [0, 0], heavy: 0, dlen: [2, 5], minDead: 0, maxOpt: 2 },
  { name: 'Heavy Switches', w: [7, 10], h: [7, 10], steps: [24, 38], par: [15, 36], dec: [10, 17], frag: [1, 3], br: [2, 2], ds: [1, 1], split: [0, 0], heavy: 0.8, dlen: [2, 5], minDead: 0, maxOpt: 2 },
  { name: 'Switch Networks', w: [8, 11], h: [8, 11], steps: [30, 46], par: [18, 44], dec: [12, 20], frag: [1, 3], br: [2, 3], ds: [1, 2], split: [0, 0], heavy: 0.6, dlen: [2, 6], minDead: 0, maxOpt: 2 },
  { name: 'Twin Cubes', w: [7, 10], h: [7, 10], steps: [12, 20], par: [20, 44], dec: [8, 16], frag: [0, 0], br: [0, 0], ds: [0, 0], split: [1, 1], heavy: 0, dlen: [2, 5], minDead: 0, maxOpt: 3 },
  { name: 'Twin Bridges', w: [8, 11], h: [8, 11], steps: [16, 26], par: [16, 50], dec: [10, 18], frag: [0, 2], br: [1, 2], ds: [1, 1], split: [1, 1], heavy: 0.5, dlen: [2, 6], minDead: 0.03, maxOpt: 3 },
  { name: 'Fragile Twins', w: [9, 12], h: [9, 12], steps: [20, 32], par: [18, 58], dec: [12, 20], frag: [2, 4], br: [1, 1], ds: [1, 2], split: [1, 1], heavy: 0.5, dlen: [2, 6], minDead: 0, maxOpt: 3 },
  { name: 'Labyrinths', w: [11, 14], h: [11, 14], steps: [40, 62], par: [22, 72], dec: [16, 28], frag: [2, 4], br: [1, 2], ds: [1, 2], split: [1, 1], heavy: 0.5, dlen: [3, 7], minDead: 0, maxOpt: 2 },
  { name: 'Master Trials', w: [11, 14], h: [11, 14], steps: [44, 66], par: [26, 95], dec: [20, 34], frag: [2, 3], br: [1, 1], ds: [1, 2], split: [1, 1], heavy: 0.5, dlen: [3, 8], minDead: 0, maxOpt: 2 },
];

function propose(rng: Rng, cfg: ChapterConfig): ProposedDef | null {
  const W = ri(rng, cfg.w);
  const H = ri(rng, cfg.h);
  const key = (x: number, y: number): number => y * W + x;
  const inb = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H;
  const fl = new Set<number>();
  const vis = new Map<number, Array<{ t: number; kind: 'stand' | 'lie' | 'cube' }>>();
  let T = 0;
  const addVisit = (x: number, y: number, kind: 'stand' | 'lie' | 'cube'): void => {
    const k = key(x, y);
    fl.add(k);
    const list = vis.get(k);
    if (list) list.push({ t: T, kind });
    else vis.set(k, [{ t: T, kind }]);
  };

  let x = ri(rng, [1, W - 2]);
  let y = ri(rng, [1, H - 2]);
  let o: Orientation = 0;
  const start: [number, number] = [x, y];
  addVisit(x, y, 'stand');
  const steps = ri(rng, cfg.steps);
  const nSplit = ri(rng, cfg.split);
  const lo = Math.floor(steps * 0.25);
  const hi = Math.max(lo, Math.floor(steps * 0.7));
  const splitTimes: number[] = [];
  for (let i = 0; i < nSplit; i++) splitTimes.push(ri(rng, [lo, hi]));
  splitTimes.sort((a, b) => a - b);
  const splitters: SplitterDef[] = [];
  let si = 0;
  let n = 0;
  let prev: [number, number, Orientation] | null = null;
  const special = new Set<number>([key(x, y)]);

  function cubePhase(px: number, py: number): { x: number; y: number; o: Orientation } | null {
    const dxArr = [-1, 1, 0, 0] as const;
    const dyArr = [0, 0, -1, 1] as const;
    for (let attempt = 0; attempt < 40; attempt++) {
      const pick = (): [number, number] | null => {
        const dx = ri(rng, [-4, 4]);
        const dy = ri(rng, [-4, 4]);
        const m = Math.abs(dx) + Math.abs(dy);
        return m >= 2 && m <= 4 && inb(px + dx, py + dy) ? [px + dx, py + dy] : null;
      };
      const a = pick();
      const b = pick();
      if (!a || !b || (a[0] === b[0] && a[1] === b[1]) || Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 2) {
        continue;
      }
      T++;
      addVisit(a[0], a[1], 'cube');
      addVisit(b[0], b[1], 'cube');
      const cubes: [[number, number], [number, number]] = [
        [a[0], a[1]],
        [b[0], b[1]],
      ];
      let act: 0 | 1 = 0;
      for (let k = 0; k < 90; k++) {
        T++;
        if (rng() < 0.2) {
          act = act === 0 ? 1 : 0;
          continue;
        }
        const c = cubes[act];
        const other = cubes[act === 0 ? 1 : 0];
        const dirs = shuffle(rng, [0, 1, 2, 3])
          .map((m): [number, number] => [c[0] + dxArr[m]!, c[1] + dyArr[m]!])
          .filter(([cx, cy]) => inb(cx, cy) && !(cx === other[0] && cy === other[1]));
        if (!dirs.length) continue;
        if (rng() < 0.6) {
          dirs.sort(
            (p, q) =>
              Math.abs(p[0] - other[0]) +
              Math.abs(p[1] - other[1]) -
              (Math.abs(q[0] - other[0]) + Math.abs(q[1] - other[1])),
          );
        }
        const [cx, cy] = dirs[0]!;
        c[0] = cx;
        c[1] = cy;
        addVisit(cx, cy, 'cube');
        if (Math.abs(cx - other[0]) + Math.abs(cy - other[1]) === 1) {
          splitters.push({ x: px, y: py, a, b });
          special.add(key(px, py));
          special.add(key(a[0], a[1]));
          special.add(key(b[0], b[1]));
          return cy === other[1]
            ? { x: Math.min(cx, other[0]), y: cy, o: 1 }
            : { x: cx, y: Math.min(cy, other[1]), o: 2 };
        }
      }
    }
    return null;
  }

  while (!(n >= steps && o === 0)) {
    if (n > steps + 10) return null;
    if (
      o === 0 &&
      si < splitTimes.length &&
      n >= splitTimes[si]! &&
      !(x === start[0] && y === start[1]) &&
      !special.has(key(x, y))
    ) {
      const r = cubePhase(x, y);
      if (!r) return null;
      x = r.x;
      y = r.y;
      o = r.o;
      si++;
      n++;
      prev = null;
      continue;
    }
    const cands: Array<{
      nx: number;
      ny: number;
      no: Orientation;
      cells: Array<[number, number]>;
      w: number;
    }> = [];
    for (let mv = 0; mv < 4; mv++) {
      const [nx, ny, no] = roll(x, y, o, mv);
      const x2 = no === 1 ? nx + 1 : nx;
      const y2 = no === 2 ? ny + 1 : ny;
      if (!inb(nx, ny) || !inb(x2, y2)) continue;
      const cells: Array<[number, number]> = no === 0 ? [[nx, ny]] : [[nx, ny], [x2, y2]];
      const novel = cells.filter(([cx, cy]) => !fl.has(key(cx, cy))).length;
      let w = 0.15 + novel * 3.0;
      // anti-shortcut: a new tile touching old floor from an earlier part of the path would let the
      // block cut across; heavily discourage it so corridors stay long and winding
      let touch = 0;
      for (const [cx, cy] of cells) {
        if (fl.has(key(cx, cy))) continue;
        for (const [ddx, ddy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nk = key(cx + ddx, cy + ddy);
          const vv = inb(cx + ddx, cy + ddy) ? vis.get(nk) : undefined;
          if (vv && vv.every((e) => e.t < T - 3)) touch++;
        }
      }
      if (touch > 0) w *= Math.pow(0.04, Math.min(touch, 3)) ** (cfg.dlen[0] >= 3 ? 1 : 0.6);
      if (prev && prev[0] === nx && prev[1] === ny && prev[2] === no) w *= 0.12;
      cands.push({ nx, ny, no, cells, w });
    }
    if (!cands.length) return null;
    let r = rng() * cands.reduce((s, c) => s + c.w, 0);
    let pick = cands[cands.length - 1]!;
    for (const c of cands) {
      r -= c.w;
      if (r <= 0) {
        pick = c;
        break;
      }
    }
    prev = [x, y, o];
    x = pick.nx;
    y = pick.ny;
    o = pick.no;
    n++;
    T++;
    for (const [cx, cy] of pick.cells) addVisit(cx, cy, o === 0 ? 'stand' : 'lie');
  }
  const goal: [number, number] = [x, y];
  if (goal[0] === start[0] && goal[1] === start[1]) return null;
  if (special.has(key(x, y))) return null;
  special.add(key(x, y));

  // decoy floor (dead ends, false paths)
  const decoyCells: number[] = [];
  const stepDirs: ReadonlyArray<readonly [number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (let i = 0, nd = ri(rng, cfg.dec); i < nd; i++) {
    const flArr = [...fl];
    const base = flArr[Math.floor(rng() * flArr.length)]!;
    let cx = base % W;
    let cy = Math.floor(base / W);
    for (let len = ri(rng, cfg.dlen); len > 0; len--) {
      const [dx, dy] = stepDirs[Math.floor(rng() * 4)]!;
      const nx = cx + dx;
      const ny = cy + dy;
      if (!inb(nx, ny)) break;
      if (!fl.has(key(nx, ny))) {
        fl.add(key(nx, ny));
        decoyCells.push(key(nx, ny));
      }
      cx = nx;
      cy = ny;
    }
  }

  // fragile tiles: only where the backbone never stands
  const fragile = new Set<number>();
  const fragCand = shuffle(
    rng,
    [...vis.entries()]
      .filter(([k, v]) => !special.has(k) && v.every((e) => e.kind !== 'stand'))
      .map(([k]) => k),
  );
  for (let i = 0, nf = Math.min(ri(rng, cfg.frag), fragCand.length); i < nf; i++) {
    fragile.add(fragCand[i]!);
  }
  const used = new Set<number>([...special, ...fragile]);

  // bridges + switches on the backbone
  const bridges: BridgeDef[] = [];
  const switches: SwitchDef[] = [];
  const nb = ri(rng, cfg.br);
  for (let b = 0; b < nb; b++) {
    const heavy = rng() < cfg.heavy;
    const swC = shuffle(
      rng,
      [...vis.entries()].filter(
        ([k, v]) => v.length === 1 && !used.has(k) && (!heavy || v[0]!.kind === 'stand'),
      ),
    );
    if (!swC.length) return null;
    const [k1, v1] = swC[0]!;
    const t1 = v1[0]!.t;
    const later = [...vis.entries()]
      .filter(([k, v]) => !used.has(k) && k !== k1 && v[0]!.t > t1 + 1)
      .sort((p, q) => p[1][0]!.t - q[1][0]!.t);
    const m = Math.min(ri(rng, [2, 4]), later.length);
    if (m < 2) return null;
    const i0 = Math.floor(rng() * (later.length - m + 1));
    const cells = later.slice(i0, i0 + m).map(([k]) => k);
    cells.forEach((k) => used.add(k));
    used.add(k1);
    if (cells.some((k) => fragile.has(k))) return null;
    bridges.push({
      id: b,
      open: false,
      cells: cells.map((k): Coord => [k % W, Math.floor(k / W)]),
    });
    switches.push({
      x: k1 % W,
      y: k1 === 0 ? 0 : Math.floor(k1 / W),
      type: heavy ? 'heavy' : 'soft',
      targets: [{ bridge: b, action: 'toggle' }],
    });
  }
  // decoy switches (traps): re-toggle a bridge from a dead-end area
  if (nb > 0) {
    const free = shuffle(
      rng,
      decoyCells.filter((k) => !used.has(k)),
    );
    for (let i = 0, nd = Math.min(ri(rng, cfg.ds), free.length); i < nd; i++) {
      const k = free[i]!;
      switches.push({
        x: k % W,
        y: Math.floor(k / W),
        type: 'soft',
        targets: [{ bridge: Math.floor(rng() * nb), action: 'toggle' }],
      });
      used.add(k);
    }
  }

  // crop to bounding box
  let minX = W;
  let minY = H;
  let maxX = 0;
  let maxY = 0;
  for (const k of fl) {
    const cx = k % W;
    const cy = Math.floor(k / W);
    minX = Math.min(minX, cx);
    minY = Math.min(minY, cy);
    maxX = Math.max(maxX, cx);
    maxY = Math.max(maxY, cy);
  }
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  if (w < 3 || h < 3) return null;
  const sh = ([cx, cy]: Coord): [number, number] => [cx - minX, cy - minY];
  const grid: string[] = [];
  for (let gy = minY; gy <= maxY; gy++) {
    let row = '';
    for (let gx = minX; gx <= maxX; gx++) {
      const k = key(gx, gy);
      row += !fl.has(k) ? '-' : fragile.has(k) ? 'f' : 'n';
    }
    grid.push(row);
  }
  return {
    w,
    h,
    grid,
    start: sh(start),
    goal: sh(goal),
    bridges: bridges.map((b) => ({ id: b.id, open: b.open, cells: b.cells.map(sh) })),
    switches: switches.map((s) => {
      const [sx, sy] = sh([s.x, s.y]);
      return { x: sx, y: sy, type: s.type, targets: s.targets };
    }),
    splitters: splitters.map((s) => {
      const [sx, sy] = sh([s.x, s.y]);
      return { x: sx, y: sy, a: sh(s.a), b: sh(s.b) };
    }),
  };
}

const hashDef = (d: ProposedDef): string =>
  crypto.createHash('sha256').update(JSON.stringify(d)).digest('hex').slice(0, 16);

const rng = mulberry32(SEED);
const REJ: Record<string, number> = {};
const PARS: number[] = [];
function evaluate(def: ProposedDef, cfg: ChapterConfig): EvaluatedCandidate | null {
  let L: CompiledLevel;
  try {
    L = compile({ id: 0, ...def });
  } catch {
    return null;
  }
  const A = analyze(L, { maxStates: MAX_STATES });
  if (process.env['DBG']) PARS.push(A.par);
  if (process.env['DBG']) REJ[A.tooBig ? 'big' : A.par < cfg.par[0] ? 'parlo' : A.par > cfg.par[1] ? 'parhi' : A.deadRatio < cfg.minDead ? 'dead' : A.count > cfg.maxOpt ? 'opt' : 'ok'] = (REJ[A.tooBig ? 'big' : A.par < cfg.par[0] ? 'parlo' : A.par > cfg.par[1] ? 'parhi' : A.deadRatio < cfg.minDead ? 'dead' : A.count > cfg.maxOpt ? 'opt' : 'ok'] ?? 0) + 1;
  if (A.tooBig || A.par < cfg.par[0] || A.par > cfg.par[1]) return null;
  if (A.deadRatio < cfg.minDead || A.count > cfg.maxOpt) return null;
  if (process.env['DBG']) REJ['passed-basic'] = (REJ['passed-basic'] ?? 0) + 1;
  const ev = replay(L, A.solution);
  if (ev.result !== 'win') return null;
  // every splitter and every real bridge must be used by the optimal solution
  for (const sp of def.splitters) {
    if (!ev.events.includes('split:' + (sp.y * def.w + sp.x))) return null;
  }
  for (const b of def.bridges) {
    const used = def.switches.some(
      (s) => s.targets.some((t) => t.bridge === b.id) && ev.events.includes('sw:' + (s.y * def.w + s.x)),
    );
    if (!used) return null;
  }
  // necessity: removing a mechanic must change the puzzle
  if (def.grid.some((r) => r.includes('f'))) {
    const v = analyze(compile({ id: 0, ...def, grid: def.grid.map((r) => r.replaceAll('f', 'n')) }));
    if (!v.tooBig && v.par === A.par && v.count === A.count) { if (process.env['DBG']) REJ['fragNotNeeded'] = (REJ['fragNotNeeded'] ?? 0) + 1; return null; }
  }
  if (def.bridges.length) {
    const v = analyze(compile({ id: 0, ...def, switches: [] }));
    if (!v.tooBig && v.par === A.par && v.count === A.count) return null;
  }
  const mech: EvaluatedCandidate['mechanics'] = [];
  if (def.grid.some((r) => r.includes('f'))) mech.push('fragile');
  if (def.switches.some((s) => s.type === 'soft')) mech.push('soft-switch');
  if (def.switches.some((s) => s.type === 'heavy')) mech.push('heavy-switch');
  if (def.bridges.length) mech.push('bridge');
  if (def.splitters.length) mech.push('splitter');
  const difficulty =
    A.par + 4 * Math.log2(A.visited) + 40 * A.deadRatio + 5 * mech.length + (A.count <= 2 ? 3 : 0);
  return {
    def,
    par: A.par,
    solution: A.solution,
    metrics: {
      states: A.visited,
      optimalSolutions: A.count,
      deadStateRatio: Number(A.deadRatio.toFixed(4)),
      difficulty: Number(difficulty.toFixed(2)),
    },
    mechanics: mech,
  };
}

// goal relocation: the proposal's own goal is only one candidate. We also try other plain floor
// cells and keep whichever goal the exact solver proves farthest (largest par) - harder, still proven.
function evaluateBest(def: ProposedDef, cfg: ChapterConfig): EvaluatedCandidate | null {
  const taken = new Set<string>();
  const mark = (p: Coord): void => void taken.add(`${p[0]},${p[1]}`);
  mark(def.start);
  def.bridges.forEach((b) => b.cells.forEach(mark));
  def.switches.forEach((q) => mark([q.x, q.y]));
  def.splitters.forEach((q) => {
    mark([q.x, q.y]);
    mark(q.a);
    mark(q.b);
  });
  const cells: Coord[] = [];
  def.grid.forEach((row, gy) => {
    for (let gx = 0; gx < row.length; gx++) {
      if (row[gx] === 'n' && !taken.has(`${gx},${gy}`)) cells.push([gx, gy]);
    }
  });
  shuffle(rng, cells);
  let best = evaluate(def, cfg);
  for (const g of cells.slice(0, GOAL_TRIES)) {
    const alt = evaluate({ ...def, goal: [g[0], g[1]] }, cfg);
    if (alt && (!best || alt.par > best.par)) best = alt;
  }
  return best;
}

const t0 = Date.now();

const POOL = POOL_ENV > 0 ? POOL_ENV : 60;
const levels: LevelRecord[] = [];
const seen = new Set<string>();
const report: string[] = [];

for (let c = 0; c < CHAPTERS.length; c++) {
  if (MERGE) break;
  if (ONLY && !ONLY.includes(c + 1)) continue;
  const cfg = CHAPTERS[c]!;
  const tc = Date.now();
  const pool: EvaluatedCandidate[] = [];
  let tries = 0;
  while (pool.length < POOL && !(pool.length >= 10 && Date.now() - tc > BUDGET_MS) && tries < (Number(process.env['TRIES'] ?? 0) || 60000)) {
    tries++;
    const def = propose(rng, cfg);
    if (!def) continue;
    const h = hashDef(def);
    if (seen.has(h)) continue;
    const r = evaluateBest(def, cfg);
    if (!r) continue;
    seen.add(h);
    r.hash = h;
    pool.push(r);
    if (pool.length % 5 === 0) console.error(`  ch${c + 1}: ${pool.length}/${POOL} after ${tries} tries, ${((Date.now() - tc) / 1000).toFixed(0)}s`);
  }
  pool.sort((a, b) => a.metrics.difficulty - b.metrics.difficulty);
  if (process.env['DBG']) { PARS.sort((a, b) => a - b); console.log(JSON.stringify(REJ), 'par p10/50/90/max', PARS[Math.floor(PARS.length * 0.1)], PARS[Math.floor(PARS.length / 2)], PARS[Math.floor(PARS.length * 0.9)], PARS[PARS.length - 1]); PARS.length = 0; for (const k of Object.keys(REJ)) delete REJ[k]; }
  if (DRY && pool.length < 10) {
    report.push(`chapter ${c + 1}: pool ${pool.length}/${tries} (calibration only)`);
    continue;
  }
  if (pool.length < 10) {
    throw new Error(`chapter ${c + 1}: pool too small (${pool.length}) after ${tries} tries`);
  }
  // 10 levels at evenly spaced quantiles of this chapter's pool => rising difficulty inside the chapter
  const chosen: number[] = [];
  for (let i = 0; i < 10; i++) {
    const ideal = Math.round((0.35 + 0.65 * (i / 9)) * (pool.length - 1));
    let best = -1;
    for (let d = 0; d < pool.length && best < 0; d++) {
      for (const cand of [ideal + d, ideal - d]) {
        if (cand >= 0 && cand < pool.length && !chosen.includes(cand)) {
          best = cand;
          break;
        }
      }
    }
    chosen.push(best);
  }
  chosen.sort((p, q) => p - q);
  chosen.forEach((idx, i) => {
    const r = pool[idx]!;
    levels.push({
      id: c * 10 + i + 1,
      chapter: c + 1,
      chapterName: cfg.name,
      name: `${c + 1}-${i + 1}`,
      w: r.def.w,
      h: r.def.h,
      grid: [...r.def.grid],
      start: [r.def.start[0], r.def.start[1]],
      goal: [r.def.goal[0], r.def.goal[1]],
      bridges: r.def.bridges.map((b) => ({
        id: b.id,
        open: b.open,
        cells: b.cells.map((cell): [number, number] => [cell[0], cell[1]]),
      })),
      switches: r.def.switches.map((s) => ({
        x: s.x,
        y: s.y,
        type: s.type,
        targets: s.targets.map((t) => ({ bridge: t.bridge, action: t.action })),
      })),
      splitters: r.def.splitters.map((s) => ({
        x: s.x,
        y: s.y,
        a: [s.a[0], s.a[1]],
        b: [s.b[0], s.b[1]],
      })),
      par: r.par,
      stars: [r.par, Math.ceil(r.par * 1.25), Math.ceil(r.par * 1.6)],
      solution: r.solution,
      mechanics: r.mechanics,
      metrics: r.metrics,
      hash: r.hash!,
    });
  });
  report.push(
    `chapter ${c + 1} ${cfg.name}: pool ${pool.length}/${tries} tries, difficulty ${pool[0]!.metrics.difficulty}..${pool[pool.length - 1]!.metrics.difficulty} par ${Math.min(...pool.map((q) => q.par))}-${Math.max(...pool.map((q) => q.par))} maxStates ${Math.max(...pool.map((q) => q.metrics.states))} (${((Date.now() - tc) / 1000).toFixed(0)}s)`,
  );
}

if (DRY) {
  console.log(report.join('\n'));
  process.exit(0);
}

if (MERGE) {
  for (let c = 1; c <= CHAPTERS.length; c++) {
    const part = JSON.parse(fs.readFileSync(new URL(`../.chapters/ch${c}.json`, import.meta.url), 'utf8')) as LevelRecord[];
    if (part.length !== 10) throw new Error(`chapter ${c}: expected 10 levels, got ${part.length}`);
    levels.push(...part);
  }
} else if (ONLY) {
  fs.mkdirSync(new URL('../.chapters/', import.meta.url), { recursive: true });
  for (const c of ONLY) {
    fs.writeFileSync(
      new URL(`../.chapters/ch${c}.json`, import.meta.url),
      JSON.stringify(levels.filter((l) => l.chapter === c)),
    );
  }
  console.log(report.join('\n'));
  process.exit(0);
}

// final independent cross-check with the reference engine before anything is written
for (const lv of levels) {
  const r = refReplay(lv, lv.solution);
  if (r !== 'win') throw new Error(`level ${lv.id}: reference engine rejects solution (${r})`);
}

const body = { schema: 1 as const, generator: GEN_VERSION, seed: SEED, count: levels.length, levels };
const packHash = crypto.createHash('sha256').update(JSON.stringify(levels)).digest('hex');
fs.writeFileSync(
  new URL('../../data/levels.json', import.meta.url),
  JSON.stringify({ ...body, packHash }, null, 1),
);
console.log(report.join('\n'));
console.log(
  `wrote ${levels.length} levels, packHash ${packHash.slice(0, 16)}, ${((Date.now() - t0) / 1000).toFixed(1)}s`,
);
