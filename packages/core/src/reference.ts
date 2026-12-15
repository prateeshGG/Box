// reference.ts - a deliberately DIFFERENT, slow implementation of the same rules, written with
// explicit cell lists and geometry instead of packed integers/orientation codes.
// It is used only for differential testing: if the fast engine and this one ever disagree, CI fails.

import type { LevelDef, SwitchDef } from './core.js';

export type RefCell = [number, number];

export type RefState =
  | {
      readonly def: LevelDef;
      readonly mode: 'block';
      readonly cells: RefCell[];
      readonly cubes?: null;
      readonly act?: number;
      readonly open: Set<number>;
    }
  | {
      readonly def: LevelDef;
      readonly mode: 'split';
      readonly cells: null;
      readonly cubes: [RefCell, RefCell];
      readonly act: number;
      readonly open: Set<number>;
    };

export type RefStepResult =
  | { readonly res: 'ok' | 'win'; readonly state: RefState }
  | { readonly res: 'fall' | 'illegal'; readonly state?: undefined };

export interface RefView {
  readonly mode: 'block' | 'split';
  readonly cells: RefCell[];
  readonly act: number | undefined;
  readonly open: number[];
}

export type RefReplayResult = 'win' | 'win-early' | 'fall' | 'illegal' | 'incomplete';

const D: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export function refInit(def: LevelDef): RefState {
  const open = new Set<number>();
  (def.bridges ?? []).forEach((b) => {
    if (b.open) open.add(b.id);
  });
  return { def, mode: 'block', cells: [[def.start[0], def.start[1]]], cubes: null, act: 0, open };
}

function cellBridge(def: LevelDef, x: number, y: number): number {
  for (const b of def.bridges ?? []) {
    for (const c of b.cells) {
      if (c[0] === x && c[1] === y) return b.id;
    }
  }
  return -1;
}

function floor(def: LevelDef, x: number, y: number, open: Set<number>): boolean {
  if (x < 0 || y < 0 || x >= def.w || y >= def.h) return false;
  const row = def.grid[y];
  if (!row || row[x] === '-') return false;
  const b = cellBridge(def, x, y);
  return b < 0 || open.has(b);
}

function switchAt(def: LevelDef, x: number, y: number): SwitchDef | undefined {
  return (def.switches ?? []).find((s) => s.x === x && s.y === y);
}

function fire(_def: LevelDef, sw: SwitchDef, open: Set<number>): void {
  for (const t of sw.targets) {
    if (t.action === 'toggle') {
      if (open.has(t.bridge)) open.delete(t.bridge);
      else open.add(t.bridge);
    } else if (t.action === 'open') {
      open.add(t.bridge);
    } else {
      open.delete(t.bridge);
    }
  }
}

/** Returns {res:'ok'|'fall'|'win'|'illegal', state}. Never mutates its input. */
export function refStep(st: RefState, mv: number): RefStepResult {
  const def = st.def;
  const open = new Set(st.open);
  if (st.mode === 'block') {
    if (mv === 4) return { res: 'illegal' };
    const d = D[mv];
    if (!d) return { res: 'illegal' };
    let nc: RefCell[];
    if (st.cells.length === 1) {
      const [x, y] = st.cells[0]!;
      nc = [
        [x + d[0], y + d[1]],
        [x + 2 * d[0], y + 2 * d[1]],
      ];
    } else {
      const [p, q] = st.cells as [RefCell, RefCell];
      const along =
        (q[0] - p[0] === d[0] && q[1] - p[1] === d[1]) ||
        (p[0] - q[0] === d[0] && p[1] - q[1] === d[1]);
      if (along) {
        const lead = p[0] * d[0] + p[1] * d[1] > q[0] * d[0] + q[1] * d[1] ? p : q;
        nc = [[lead[0] + d[0], lead[1] + d[1]]];
      } else {
        nc = [
          [p[0] + d[0], p[1] + d[1]],
          [q[0] + d[0], q[1] + d[1]],
        ];
      }
    }
    if (!nc.every(([x, y]) => floor(def, x, y, open))) return { res: 'fall' };
    if (nc.length === 1 && def.grid[nc[0]![1]]?.[nc[0]![0]] === 'f') return { res: 'fall' };
    for (const [x, y] of nc) {
      const sw = switchAt(def, x, y);
      if (sw && (sw.type === 'soft' || nc.length === 1)) fire(def, sw, open);
    }
    if (!nc.every(([x, y]) => floor(def, x, y, open))) return { res: 'fall' };
    if (nc.length === 1) {
      const [x, y] = nc[0]!;
      if (x === def.goal[0] && y === def.goal[1]) {
        return { res: 'win', state: { def, mode: 'block', cells: nc, open } };
      }
      const sp = (def.splitters ?? []).find((s) => s.x === x && s.y === y);
      if (sp) {
        return {
          res: 'ok',
          state: {
            def,
            mode: 'split',
            cells: null,
            cubes: [
              [sp.a[0], sp.a[1]],
              [sp.b[0], sp.b[1]],
            ],
            act: 0,
            open,
          },
        };
      }
    }
    return { res: 'ok', state: { def, mode: 'block', cells: nc, open } };
  }
  // split
  if (mv === 4) return { res: 'ok', state: { ...st, act: st.act ^ 1, open } };
  const d = D[mv];
  if (!d) return { res: 'illegal' };
  const me = st.cubes[st.act]!;
  const other = st.cubes[st.act ^ 1]!;
  const n: RefCell = [me[0] + d[0], me[1] + d[1]];
  if (!floor(def, n[0], n[1], open)) return { res: 'fall' };
  if (n[0] === other[0] && n[1] === other[1]) return { res: 'illegal' };
  const sw = switchAt(def, n[0], n[1]);
  if (sw && sw.type === 'soft') fire(def, sw, open);
  if (!floor(def, n[0], n[1], open) || !floor(def, other[0], other[1], open)) return { res: 'fall' };
  if (Math.abs(n[0] - other[0]) + Math.abs(n[1] - other[1]) === 1) {
    return { res: 'ok', state: { def, mode: 'block', cells: [n, other], cubes: null, act: 0, open } };
  }
  const cubes: [RefCell, RefCell] = [
    [st.cubes[0][0], st.cubes[0][1]],
    [st.cubes[1][0], st.cubes[1][1]],
  ];
  cubes[st.act] = n;
  return { res: 'ok', state: { def, mode: 'split', cells: null, cubes, act: st.act, open } };
}

/** Canonical view, comparable with core.describe(). */
export function refView(st: RefState): RefView {
  const cells = st.mode === 'block' ? st.cells : st.cubes;
  const sorted: RefCell[] =
    st.mode === 'block'
      ? cells.map((c): RefCell => [c[0], c[1]]).sort((a, b) => a[1] - b[1] || a[0] - b[0])
      : cells.map((c): RefCell => [c[0], c[1]]);
  return {
    mode: st.mode,
    cells: sorted,
    act: st.mode === 'split' ? st.act : undefined,
    open: [...st.open].sort((a, b) => a - b),
  };
}

/** Replay a move string. Result: win only if the LAST move wins. */
export function refReplay(def: LevelDef, moves: string): RefReplayResult {
  let st = refInit(def);
  for (let i = 0; i < moves.length; i++) {
    const mv = 'LRUDS'.indexOf(moves[i]!);
    const r = refStep(st, mv);
    if (r.res === 'win') return i === moves.length - 1 ? 'win' : 'win-early';
    if (r.res !== 'ok') return r.res;
    st = r.state;
  }
  return 'incomplete';
}
