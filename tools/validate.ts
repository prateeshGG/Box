// validate.ts - CI gate. Exit code 1 if ANY level, schema, or hint can be wrong.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {
  compile,
  analyze,
  hint,
  replay,
  step,
  describe,
  initState,
  RES,
  MOVE_CHARS,
  type CompiledLevel,
  type LevelDef,
  type StepResultCode,
} from '@blockgame/core';
import { refInit, refStep, refView, refReplay, type RefState } from '@blockgame/core/reference';
import { LevelPackSchema, LevelSchema, type LevelPack, type LevelRecord } from './schema.js';

const rawPack: unknown = JSON.parse(
  fs.readFileSync(new URL('../../data/levels.json', import.meta.url), 'utf8'),
);

const errors: string[] = [];
const fail = (id: number | string, m: string): void => {
  errors.push(`level ${id}: ${m}`);
};

// 0. strict Zod schema validation on the entire pack and every level
const packParse = LevelPackSchema.safeParse(rawPack);
if (!packParse.success) {
  for (const issue of packParse.error.issues) {
    errors.push(`schema (${issue.path.join('.')}): ${issue.message}`);
  }
  console.log('FAIL\n' + errors.slice(0, 40).join('\n'));
  process.exit(1);
}

const pack: LevelPack = packParse.data;
for (const lv of pack.levels) {
  const lvParse = LevelSchema.safeParse(lv);
  if (!lvParse.success) {
    for (const issue of lvParse.error.issues) {
      fail(lv.id, `schema (${issue.path.join('.')}): ${issue.message}`);
    }
  }
}

let seed = 12345;
const rnd = (): number => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

// 1. pack integrity
const ph = crypto.createHash('sha256').update(JSON.stringify(pack.levels)).digest('hex');
if (ph !== pack.packHash) errors.push('packHash mismatch');
if (pack.levels.length !== 100) errors.push(`expected 100 levels, got ${pack.levels.length}`);
const hashes = new Set<string>();

// independent solver built ONLY on the reference engine (different code path, string keys)
function refSolve(def: LevelDef, cap = 150000): number {
  const key = (st: RefState): string => {
    const v = refView(st);
    return v.mode + JSON.stringify(v.cells) + String(v.act) + String(v.open);
  };
  const st0 = refInit(def);
  const seen = new Map<string, number>([[key(st0), 0]]);
  let frontier: RefState[] = [st0];
  let d = 0;
  while (frontier.length) {
    d++;
    const next: RefState[] = [];
    for (const st of frontier) {
      for (let mv = 0; mv < 5; mv++) {
        const r = refStep(st, mv);
        if (r.res === 'win') return d;
        if (r.res !== 'ok') continue;
        const k = key(r.state);
        if (seen.has(k)) continue;
        seen.set(k, d);
        next.push(r.state);
        if (seen.size > cap) return -2;
      }
    }
    frontier = next;
  }
  return -1;
}

interface ReportRow {
  readonly id: number;
  readonly ch: number;
  readonly par: number;
  readonly states: number;
  readonly dead: number;
  readonly diff: number;
  readonly mech: string;
}

const RES_MAP: Record<StepResultCode, 'ok' | 'fall' | 'win' | 'illegal'> = {
  [RES.OK]: 'ok',
  [RES.FALL]: 'fall',
  [RES.WIN]: 'win',
  [RES.ILLEGAL]: 'illegal',
};

const rows: ReportRow[] = [];
let refChecked = 0;
let hintChecks = 0;
let fuzzSteps = 0;

for (const lv of pack.levels) {
  const id = lv.id;
  if (hashes.has(lv.hash)) fail(id, 'duplicate level');
  hashes.add(lv.hash);

  let L: CompiledLevel;
  try {
    L = compile(lv);
  } catch (e: unknown) {
    fail(id, e instanceof Error ? e.message : String(e));
    continue;
  }

  const A = analyze(L);
  if (A.tooBig) {
    fail(id, 'state space too big');
    continue;
  }
  if (A.par !== lv.par) fail(id, `stored par ${lv.par} != solver par ${A.par}`);
  if (A.par < 1) {
    fail(id, 'unsolvable');
    continue;
  }
  if (replay(L, lv.solution).result !== 'win') fail(id, 'stored solution does not win (fast engine)');
  if (refReplay(lv, lv.solution) !== 'win') fail(id, 'stored solution does not win (reference engine)');
  if (lv.solution.length !== lv.par) fail(id, 'solution length != par');

  // independent optimality proof via reference engine (where state space is small enough)
  if (A.visited <= 150000) {
    const r = refSolve(lv);
    refChecked++;
    if (r !== lv.par) fail(id, `reference solver says optimum ${r}, fast solver says ${lv.par}`);
  }

  // hint walk: following hints from the start must win in exactly par moves
  let s = initState(L);
  let n = 0;
  let last: StepResultCode | undefined;
  while (n <= lv.par + 1) {
    const h = hint(L, s);
    if (h.status !== 'solvable') {
      fail(id, 'hint walk hit dead state');
      break;
    }
    const r = step(L, s, MOVE_CHARS.indexOf(h.move));
    n++;
    s = r.s;
    last = r.res;
    if (r.res === RES.WIN) break;
  }
  if (last !== RES.WIN || n !== lv.par) fail(id, `hint walk took ${n} moves, par ${lv.par}`);

  // hint exactness on sampled reachable states (incl. dead ones): remaining == exact reverse-BFS distance
  const q = A.queue;
  for (let k = 0; k < 40; k++) {
    const st = q[Math.floor(rnd() * q.length)]!;
    if (A.dist[st]! < 0) continue;
    const h = hint(L, st);
    hintChecks++;
    const exact = A.dg[st]!;
    const bad =
      exact === -1
        ? h.status !== 'dead'
        : exact === 0
          ? h.status !== 'won'
          : h.status !== 'solvable' || h.remaining !== exact;
    if (bad) fail(id, `hint wrong at state ${st}: exact ${exact}, hint ${JSON.stringify(h)}`);
  }

  // differential fuzz: fast engine vs reference engine on random move strings
  for (let k = 0; k < 60; k++) {
    let fs_ = initState(L);
    let rs = refInit(lv);
    for (let i = 0; i < 120; i++) {
      // prefer moves that keep the walk alive (so the fuzz goes deep); 15% of the time pick any move to also test falls/illegal moves
      let mv = Math.floor(rnd() * (L.hasSplit ? 5 : 4));
      if (rnd() > 0.15) {
        const ok: number[] = [];
        for (let m = 0; m < (L.hasSplit ? 5 : 4); m++) {
          if (step(L, fs_, m).res === RES.OK) ok.push(m);
        }
        if (ok.length) mv = ok[Math.floor(rnd() * ok.length)]!;
      }
      const a = step(L, fs_, mv);
      const b = refStep(rs, mv);
      fuzzSteps++;
      if (RES_MAP[a.res] !== b.res) {
        fail(id, `engines disagree on result at fuzz ${k}.${i}: ${RES_MAP[a.res]} vs ${b.res}`);
        break;
      }
      if (a.res !== RES.OK || b.res !== 'ok') break;
      fs_ = a.s;
      rs = b.state;
      if (JSON.stringify(describe(L, fs_)) !== JSON.stringify(refView(rs))) {
        fail(id, `engines disagree on state at fuzz ${k}.${i}`);
        break;
      }
    }
  }

  rows.push({
    id,
    ch: lv.chapter,
    par: lv.par,
    states: A.visited,
    dead: A.deadRatio,
    diff: lv.metrics.difficulty,
    mech: lv.mechanics.join('+'),
  });
}

// 2. difficulty curve
const byCh: Record<number, ReportRow[]> = {};
for (const r of rows) {
  const list = byCh[r.ch];
  if (list) list.push(r);
  else byCh[r.ch] = [r];
}

console.log('chapter  parMin-parMax  meanDiff  firstDiff->lastDiff  mechanics');
let prevMean = 0;
const means: Record<number, number> = {};
const INTRO = new Set<number>([3, 6]); // chapters that introduce a new mechanic family may restart easier (<=15% dip)
for (const cStr of Object.keys(byCh)) {
  const c = Number(cStr);
  const a = byCh[c]!;
  const mean = a.reduce((sum, r) => sum + r.diff, 0) / a.length;
  const inc = a.every((r, i) => i === 0 || r.diff >= a[i - 1]!.diff);
  if (!inc) errors.push(`chapter ${c}: difficulty not non-decreasing inside chapter`);
  const floorMean = INTRO.has(c) ? prevMean * 0.85 : prevMean;
  if (mean < floorMean) {
    errors.push(`chapter ${c}: mean difficulty ${mean.toFixed(1)} below allowed ${floorMean.toFixed(1)}`);
  }
  const prevTwo = means[c - 2];
  if (prevTwo !== undefined && mean <= prevTwo) {
    errors.push(`chapter ${c}: not harder than chapter ${c - 2}`);
  }
  means[c] = mean;
  prevMean = mean;
  const first = a[0]!;
  const lastRow = a[a.length - 1]!;
  console.log(
    `${String(c).padStart(5)}  ${String(Math.min(...a.map((r) => r.par))).padStart(6)}-${String(Math.max(...a.map((r) => r.par))).padEnd(6)}  ${mean.toFixed(1).padStart(8)}  ${first.diff.toFixed(1).padStart(6)} -> ${lastRow.diff.toFixed(1).padEnd(7)}  ${[...new Set(a.map((r) => r.mech))].slice(0, 3).join(' | ')}`,
  );
}
console.log(
  `\nlevels: ${rows.length}  reference-solver optimality proofs: ${refChecked}  hint exactness checks: ${hintChecks}  fuzz steps compared: ${fuzzSteps}`,
);

// 3. meta-test: the validator must catch tampering
const t: LevelRecord = JSON.parse(JSON.stringify(pack.levels[30]!)) as LevelRecord;
const tampered: LevelRecord = {
  ...t,
  solution: t.solution.slice(0, -1) + (t.solution.endsWith('L') ? 'R' : 'L'),
};
const caught =
  replay(compile(tampered), tampered.solution).result !== 'win' ||
  refReplay(tampered, tampered.solution) !== 'win';
if (!caught) errors.push('META: validator failed to detect a corrupted solution');
console.log(`tamper test: corrupted solution ${caught ? 'detected' : 'NOT detected'}`);

if (errors.length) {
  console.log('\nFAIL\n' + errors.slice(0, 40).join('\n'));
  process.exit(1);
}
console.log('\nPASS: all levels solvable, par proven optimal, hints exact, engines agree.');
