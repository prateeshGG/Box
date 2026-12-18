// core.ts - rules engine + exact solver. Pure and deterministic. No I/O, no randomness.
// Shared by the game client, the level generator and the CI validator.
//
// Coordinates: x grows right, y grows DOWN. Moves: 0=L 1=R 2=U 3=D 4=SWAP (split mode only).
// Block orientation: 0=standing, 1=lying along x, 2=lying along y. (x,y) is the min cell.

export type Coord = readonly [number, number];
export type Orientation = 0 | 1 | 2;
export type MoveCode = 0 | 1 | 2 | 3 | 4;
export type MoveChar = 'L' | 'R' | 'U' | 'D' | 'S';
export type SwitchType = 'soft' | 'heavy';
export type BridgeAction = 'toggle' | 'open' | 'close';

export interface BridgeDef {
  readonly id: number;
  readonly open: boolean;
  readonly cells: readonly Coord[];
}

export interface SwitchTargetDef {
  readonly bridge: number;
  readonly action: BridgeAction;
}

export interface SwitchDef {
  readonly x: number;
  readonly y: number;
  readonly type: SwitchType;
  readonly targets: readonly SwitchTargetDef[];
}

export interface SplitterDef {
  readonly x: number;
  readonly y: number;
  readonly a: Coord;
  readonly b: Coord;
}

export interface LevelDef {
  readonly id?: number;
  readonly w: number;
  readonly h: number;
  readonly grid: readonly string[];
  readonly start: Coord;
  readonly goal: Coord;
  readonly bridges?: readonly BridgeDef[];
  readonly switches?: readonly SwitchDef[];
  readonly splitters?: readonly SplitterDef[];
}

export interface CompiledSwitch {
  readonly heavy: boolean;
  readonly acts: ReadonlyArray<readonly [number, BridgeAction]>;
}

export interface CompiledSplitter {
  readonly a: number;
  readonly b: number;
}

export interface CompiledLevel {
  readonly def: LevelDef;
  readonly W: number;
  readonly H: number;
  readonly N: number;
  readonly kind: Uint8Array;
  readonly bridgeOf: Int8Array;
  readonly switches: Array<CompiledSwitch | null>;
  readonly splitAt: Array<CompiledSplitter | null>;
  readonly start: number;
  readonly goal: number;
  readonly G: number;
  readonly M: number;
  readonly T: number;
  readonly hasSplit: boolean;
  readonly initMask: number;
  ns: number;
}

export const DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export const MOVE_CHARS = 'LRUDS' as const;

export const RES = {
  ILLEGAL: -1,
  FALL: 0,
  OK: 1,
  WIN: 2,
} as const;

export type StepResultCode = (typeof RES)[keyof typeof RES];

export interface StepResult {
  readonly res: StepResultCode;
  readonly s: number;
}

export type StateDescription =
  | {
      readonly mode: 'block';
      readonly cells: Array<[number, number]>;
      readonly open: number[];
    }
  | {
      readonly mode: 'split';
      readonly cells: [[number, number], [number, number]];
      readonly act: number;
      readonly open: number[];
    };

export interface AnalyzeOptions {
  readonly maxStates?: number;
}

export type AnalyzeResult =
  | {
      readonly tooBig: true;
      readonly par: -1;
    }
  | {
      readonly tooBig?: false;
      readonly visited: number;
      readonly par: number;
      readonly solution: string;
      readonly count: number;
      readonly deadRatio: number;
      readonly dead: number;
      readonly dist: Int32Array;
      readonly dg: Int32Array;
      readonly queue: Int32Array;
      readonly wins: number;
      readonly s0: number;
    };

export type HintResult =
  | { readonly status: 'won' }
  | { readonly status: 'dead' }
  | {
      readonly status: 'solvable';
      readonly move: string;
      readonly remaining: number;
      readonly path: string;
    };

export interface ReplayResult {
  readonly result: 'win' | 'win-early' | 'fall' | 'illegal' | 'incomplete';
  readonly steps: number;
  readonly events: string[];
}

/** Geometry of a merged-block roll. Pure function of (x,y,o,move). */
export function roll(x: number, y: number, o: number, mv: number): [number, number, Orientation] {
  const dir = DIRS[mv];
  if (!dir) {
    throw new RangeError(`invalid move direction: ${mv}`);
  }
  const dx = dir[0];
  const dy = dir[1];
  if (o === 0) return dx ? [dx > 0 ? x + 1 : x - 2, y, 1] : [x, dy > 0 ? y + 1 : y - 2, 2];
  if (o === 1) {
    if (dx > 0) return [x + 2, y, 0];
    if (dx < 0) return [x - 1, y, 0];
    return [x, y + dy, 1];
  }
  if (dy > 0) return [x, y + 2, 0];
  if (dy < 0) return [x, y - 1, 0];
  return [x + dx, y, 2];
}

/** Validate a level definition and compile it to lookup tables. Throws on any defect. */
export function compile(def: LevelDef): CompiledLevel {
  const bad = (m: string): never => {
    throw new Error(`level ${def && def.id}: ${m}`);
  };
  if (!def || typeof def !== 'object') bad('not an object');
  const W = def.w;
  const H = def.h;
  if (!Number.isInteger(W) || !Number.isInteger(H) || W < 2 || H < 2 || W > 16 || H > 16) bad('bad size');
  const N = W * H;
  if (!Array.isArray(def.grid) || def.grid.length !== H) bad('grid height mismatch');
  const kind = new Uint8Array(N); // 0 void, 1 normal, 2 fragile
  for (let y = 0; y < H; y++) {
    const row = def.grid[y];
    if (typeof row !== 'string' || row.length !== W) bad(`grid row ${y} width mismatch`);
    const safeRow = row as string;
    for (let x = 0; x < W; x++) {
      const ch = safeRow[x];
      if (ch === '-') kind[y * W + x] = 0;
      else if (ch === 'n') kind[y * W + x] = 1;
      else if (ch === 'f') kind[y * W + x] = 2;
      else bad(`bad grid char '${ch}'`);
    }
  }
  const idx = (p: Coord, what: string): number => {
    if (
      !Array.isArray(p) ||
      p.length !== 2 ||
      !Number.isInteger(p[0]) ||
      !Number.isInteger(p[1]) ||
      p[0] < 0 ||
      p[0] >= W ||
      p[1] < 0 ||
      p[1] >= H
    ) {
      bad(`${what} out of range`);
    }
    return p[1] * W + p[0];
  };
  const bridgeOf = new Int8Array(N).fill(-1);
  const bridges = def.bridges ?? [];
  if (bridges.length > 3) bad('max 3 bridges');
  let initMask = 0;
  bridges.forEach((b, i) => {
    if (b.id !== i) bad('bridge ids must be 0..n-1 in order');
    if (!Array.isArray(b.cells) || !b.cells.length) bad('bridge without cells');
    for (const c of b.cells) {
      const k = idx(c, 'bridge cell');
      if (kind[k] === 0) bad('bridge cell on void');
      if (kind[k] === 2) bad('bridge cell may not be fragile');
      if (bridgeOf[k] !== -1) bad('cell in two bridges');
      bridgeOf[k] = i;
    }
    if (b.open) initMask |= 1 << i;
  });
  const start = idx(def.start, 'start');
  const goal = idx(def.goal, 'goal');
  if (kind[start] !== 1 || kind[goal] !== 1) bad('start/goal must be normal tiles');
  if ((bridgeOf[start] ?? -1) >= 0 || (bridgeOf[goal] ?? -1) >= 0) bad('start/goal on bridge');
  if (start === goal) bad('start equals goal');
  const switches: Array<CompiledSwitch | null> = new Array<CompiledSwitch | null>(N).fill(null);
  for (const s of def.switches ?? []) {
    const k = idx([s.x, s.y], 'switch');
    if (kind[k] === 0) bad('switch on void');
    if ((bridgeOf[k] ?? -1) >= 0) bad('switch on bridge');
    if (k === goal) bad('switch on goal');
    if (s.type !== 'soft' && s.type !== 'heavy') bad('switch type');
    if (switches[k]) bad('two switches on one cell');
    if (!Array.isArray(s.targets) || !s.targets.length) bad('switch without targets');
    const acts: Array<readonly [number, BridgeAction]> = s.targets.map((t) => {
      if (!Number.isInteger(t.bridge) || t.bridge < 0 || t.bridge >= bridges.length) bad('switch target bridge');
      if (t.action !== 'toggle' && t.action !== 'open' && t.action !== 'close') bad('switch action');
      return [t.bridge, t.action] as const;
    });
    switches[k] = { heavy: s.type === 'heavy', acts };
  }
  const splitAt: Array<CompiledSplitter | null> = new Array<CompiledSplitter | null>(N).fill(null);
  const splitters = def.splitters ?? [];
  for (const sp of splitters) {
    const p = idx([sp.x, sp.y], 'splitter');
    const a = idx(sp.a, 'splitter cube a');
    const b = idx(sp.b, 'splitter cube b');
    if (kind[p] !== 1) bad('splitter must be on a normal tile');
    if ((bridgeOf[p] ?? -1) >= 0 || p === goal || p === start) bad('splitter on bridge/goal/start');
    if (splitAt[p]) bad('two splitters on one cell');
    for (const c of [a, b]) {
      if (kind[c] === 0) bad('splitter cube cell on void');
      if ((bridgeOf[c] ?? -1) >= 0) bad('splitter cube cell on bridge');
      if (c === p) bad('splitter cube on splitter cell');
    }
    if (a === b) bad('splitter cubes coincide');
    const ax = a % W;
    const ay = (a - ax) / W;
    const bx = b % W;
    const by = (b - bx) / W;
    if (Math.abs(ax - bx) + Math.abs(ay - by) < 2) bad('splitter cubes adjacent');
    splitAt[p] = { a, b };
  }
  const G = bridges.length;
  const M = 1 << G;
  const hasSplit = splitters.length > 0;
  const T = 3 * N + (hasSplit ? 2 * N * N : 0);
  return { def, W, H, N, kind, bridgeOf, switches, splitAt, start, goal, G, M, T, hasSplit, initMask, ns: 0 };
}

export const initState = (L: CompiledLevel): number => L.start * L.M + L.initMask;

const applyAct = (mask: number, g: number, act: BridgeAction): number =>
  act === 'toggle' ? mask ^ (1 << g) : act === 'open' ? mask | (1 << g) : mask & ~(1 << g);

const walkable = (L: CompiledLevel, c: number, mask: number): boolean => {
  const b = L.bridgeOf[c] ?? -1;
  return (L.kind[c] ?? 0) !== 0 && (b < 0 || ((mask >> b) & 1) === 1);
};

/** Core transition. Returns RES.*; on FALL/ILLEGAL L.ns is meaningless. Writes next state to L.ns. */
export function stepInto(L: CompiledLevel, s: number, mv: number, ev?: string[]): StepResultCode {
  const { W, H, N, M } = L;
  const mask = s % M;
  const id = (s - mask) / M;
  if (id < 3 * N) {
    if (mv === 4) return RES.ILLEGAL;
    const o = Math.floor(id / N);
    const c = id - o * N;
    const x = c % W;
    const y = (c - x) / W;
    const [nx, ny, no] = roll(x, y, o, mv);
    const x2 = no === 1 ? nx + 1 : nx;
    const y2 = no === 2 ? ny + 1 : ny;
    if (nx < 0 || ny < 0 || x2 >= W || y2 >= H) return RES.FALL;
    const c1 = ny * W + nx;
    const c2 = no === 0 ? c1 : y2 * W + x2;
    if (!walkable(L, c1, mask) || !walkable(L, c2, mask)) return RES.FALL;
    if (no === 0 && L.kind[c1] === 2) {
      if (ev) ev.push('crack:' + c1); // fragile tile gives way under a standing block
      return RES.FALL;
    }
    let m2 = mask;
    for (const cc of no === 0 ? [c1] : [c1, c2]) {
      const sw = L.switches[cc];
      if (sw && (!sw.heavy || no === 0)) {
        for (const [g, act] of sw.acts) m2 = applyAct(m2, g, act);
        if (ev) ev.push('sw:' + cc);
      }
    }
    if (m2 !== mask && (!walkable(L, c1, m2) || !walkable(L, c2, m2))) return RES.FALL;
    if (no === 0 && c1 === L.goal) {
      L.ns = (0 * N + c1) * M + m2;
      return RES.WIN;
    }
    const sp = no === 0 ? L.splitAt[c1] : null;
    if (sp) {
      if (ev) ev.push('split:' + c1);
      L.ns = (3 * N + ((sp.a * N + sp.b) * 2 + 0)) * M + m2;
      return RES.OK;
    }
    L.ns = (no * N + ny * W + nx) * M + m2;
    return RES.OK;
  }
  // split mode: two 1x1 cubes, one active
  const r = id - 3 * N;
  const act = r % 2;
  const ab = (r - act) / 2;
  const b = ab % N;
  const a = (ab - b) / N;
  if (mv === 4) {
    L.ns = (3 * N + (ab * 2 + (act ^ 1))) * M + mask;
    return RES.OK;
  }
  const cur = act === 0 ? a : b;
  const other = act === 0 ? b : a;
  const cx = cur % W;
  const cy = (cur - cx) / W;
  const dir = DIRS[mv];
  if (!dir) return RES.ILLEGAL;
  const nx = cx + dir[0];
  const ny = cy + dir[1];
  if (nx < 0 || ny < 0 || nx >= W || ny >= H) return RES.FALL;
  const nc = ny * W + nx;
  if (!walkable(L, nc, mask)) return RES.FALL;
  if (nc === other) return RES.ILLEGAL;
  let m2 = mask;
  const sw = L.switches[nc];
  if (sw && !sw.heavy) {
    for (const [g, ac] of sw.acts) m2 = applyAct(m2, g, ac);
    if (ev) ev.push('sw:' + nc);
  }
  if (m2 !== mask && (!walkable(L, nc, m2) || !walkable(L, other, m2))) return RES.FALL;
  const ox = other % W;
  const oy = (other - ox) / W;
  if (Math.abs(nx - ox) + Math.abs(ny - oy) === 1) {
    // cubes touch: merge into a lying block
    if (ev) ev.push('merge');
    const no = ny === oy ? 1 : 2;
    const mx = Math.min(nx, ox);
    const my = Math.min(ny, oy);
    L.ns = (no * N + my * W + mx) * M + m2;
    return RES.OK;
  }
  const na = act === 0 ? nc : a;
  const nb = act === 0 ? b : nc;
  L.ns = (3 * N + ((na * N + nb) * 2 + act)) * M + m2;
  return RES.OK;
}

export function step(L: CompiledLevel, s: number, mv: number, ev?: string[]): StepResult {
  const res = stepInto(L, s, mv, ev);
  return { res, s: res === RES.FALL || res === RES.ILLEGAL ? s : L.ns };
}

/** Human/test readable view of a state. */
export function describe(L: CompiledLevel, s: number): StateDescription {
  const { W, N, M } = L;
  const mask = s % M;
  const id = (s - mask) / M;
  const xy = (c: number): [number, number] => [c % W, Math.floor(c / W)];
  const open: number[] = [];
  for (let g = 0; g < L.G; g++) if ((mask >> g) & 1) open.push(g);
  if (id < 3 * N) {
    const o = Math.floor(id / N);
    const c = id - o * N;
    const [x, y] = xy(c);
    const cells: Array<[number, number]> =
      o === 0 ? [[x, y]] : o === 1 ? [[x, y], [x + 1, y]] : [[x, y], [x, y + 1]];
    return { mode: 'block', cells, open };
  }
  const r = id - 3 * N;
  const act = r % 2;
  const ab = (r - act) / 2;
  const b = ab % N;
  const a = (ab - b) / N;
  return { mode: 'split', cells: [xy(a), xy(b)], act, open };
}

/** Exhaustive search of the whole reachable state space from the start. */
export function analyze(L: CompiledLevel, { maxStates = 400000 }: AnalyzeOptions = {}): AnalyzeResult {
  const total = L.T * L.M;
  const dist = new Int32Array(total).fill(-1);
  const parent = new Int32Array(total).fill(-1);
  const pmv = new Int8Array(total);
  const cnt = new Float64Array(total);
  const isWin = new Uint8Array(total);
  const q = new Int32Array(total);
  const eu: number[] = [];
  const ev: number[] = [];
  let qh = 0;
  let qt = 0;
  const s0 = initState(L);
  dist[s0] = 0;
  cnt[s0] = 1;
  q[qt++] = s0;
  while (qh < qt) {
    const u = q[qh++]!;
    if (isWin[u]) continue;
    const du = dist[u]!;
    const cu = cnt[u]!;
    for (let mv = 0; mv < 5; mv++) {
      const res = stepInto(L, u, mv);
      if (res !== RES.OK && res !== RES.WIN) continue;
      const v = L.ns;
      if (dist[v] === -1) {
        dist[v] = du + 1;
        parent[v] = u;
        pmv[v] = mv;
        cnt[v] = cu;
        if (res === RES.WIN) isWin[v] = 1;
        q[qt++] = v;
        if (qt > maxStates) return { tooBig: true, par: -1 };
      } else if (dist[v] === du + 1) {
        cnt[v] = cnt[v]! + cu;
      }
      eu.push(u);
      ev.push(v);
    }
  }
  let par = -1;
  const wins: number[] = [];
  for (let i = 0; i < qt; i++) {
    const v = q[i]!;
    if (isWin[v]) {
      wins.push(v);
      const dv = dist[v]!;
      if (par < 0 || dv < par) par = dv;
    }
  }
  let solution = '';
  let count = 0;
  if (par >= 0) {
    let best = -1;
    for (const w of wins) {
      if (dist[w] === par) {
        count += cnt[w]!;
        if (best < 0) best = w;
      }
    }
    let v = best;
    const out: string[] = [];
    while (v !== s0) {
      out.push(MOVE_CHARS[pmv[v]!]!);
      v = parent[v]!;
    }
    solution = out.reverse().join('');
  }
  // exact distance-to-goal for every reachable state (reverse BFS over recorded edges)
  const head = new Int32Array(total).fill(-1);
  const nxt = new Int32Array(eu.length);
  for (let e = 0; e < eu.length; e++) {
    const evE = ev[e]!;
    nxt[e] = head[evE]!;
    head[evE] = e;
  }
  const dg = new Int32Array(total).fill(-1);
  const rq = new Int32Array(qt);
  let rh = 0;
  let rt = 0;
  for (const w of wins) {
    dg[w] = 0;
    rq[rt++] = w;
  }
  while (rh < rt) {
    const v = rq[rh++]!;
    const dgv = dg[v]!;
    for (let e = head[v]!; e !== -1; e = nxt[e]!) {
      const u = eu[e]!;
      if (dg[u] === -1) {
        dg[u] = dgv + 1;
        rq[rt++] = u;
      }
    }
  }
  let dead = 0;
  for (let i = 0; i < qt; i++) if (dg[q[i]!] === -1) dead++;
  return {
    visited: qt,
    par,
    solution,
    count,
    deadRatio: dead / qt,
    dead,
    dist,
    dg,
    queue: q.subarray(0, qt),
    wins: wins.length,
    s0,
  };
}

/** Runtime hint: exact shortest solution from ANY state (also off the planned path). */
export function hint(L: CompiledLevel, s: number): HintResult {
  if ((s - (s % L.M)) / L.M === L.goal) return { status: 'won' }; // standing on the goal (terminal)
  const dist = new Map<number, number>();
  const parent = new Map<number, number>();
  const pmv = new Map<number, number>();
  dist.set(s, 0);
  const queue: number[] = [s];
  for (let h = 0; h < queue.length; h++) {
    const u = queue[h]!;
    const du = dist.get(u)!;
    for (let mv = 0; mv < 5; mv++) {
      const res = stepInto(L, u, mv);
      if (res !== RES.OK && res !== RES.WIN) continue;
      const v = L.ns;
      if (dist.has(v)) continue;
      dist.set(v, du + 1);
      parent.set(v, u);
      pmv.set(v, mv);
      if (res === RES.WIN) {
        const out: string[] = [];
        let c = v;
        while (c !== s) {
          out.push(MOVE_CHARS[pmv.get(c)!]!);
          c = parent.get(c)!;
        }
        const path = out.reverse().join('');
        return { status: 'solvable', move: path[0]!, remaining: path.length, path };
      }
      queue.push(v);
    }
  }
  return { status: 'dead' }; // no winning continuation exists: tell the player to undo/restart
}

/** Replay a move string with the fast engine; returns {result, steps, events}. */
export function replay(L: CompiledLevel, moves: string): ReplayResult {
  let s = initState(L);
  const events: string[] = [];
  for (let i = 0; i < moves.length; i++) {
    const ch = moves[i]!;
    const mv = MOVE_CHARS.indexOf(ch);
    const res = stepInto(L, s, mv, events);
    if (res === RES.WIN) return { result: i === moves.length - 1 ? 'win' : 'win-early', steps: i + 1, events };
    if (res === RES.FALL) return { result: 'fall', steps: i + 1, events };
    if (res === RES.ILLEGAL) return { result: 'illegal', steps: i + 1, events };
    s = L.ns;
  }
  return { result: 'incomplete', steps: moves.length, events };
}
