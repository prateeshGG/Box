import { describe, type CompiledLevel } from '@blockgame/core';
import type { HintResponse } from '../game/hintService.js';

export interface BoardPayload {
  readonly W: number;
  readonly H: number;
  readonly kind: readonly number[];
  readonly bridgeOf: readonly number[];
  readonly goal: number;
  readonly switches: ReadonlyArray<{ readonly x: number; readonly y: number; readonly type: string }>;
  readonly splitters: ReadonlyArray<{ readonly x: number; readonly y: number }>;
}

export interface FramePayload {
  readonly desc: ReturnType<typeof describe>;
  readonly hint: ReadonlyArray<readonly [number, number]> | null;
  readonly dead: boolean;
  readonly jump: boolean;
}

export function buildBoardPayload(c: CompiledLevel): BoardPayload {
  return {
    W: c.W,
    H: c.H,
    kind: Array.from(c.kind),
    bridgeOf: Array.from(c.bridgeOf),
    goal: c.goal,
    switches: (c.def.switches ?? []).map((s) => ({ x: s.x, y: s.y, type: s.type })),
    splitters: (c.def.splitters ?? []).map((s) => ({ x: s.x, y: s.y })),
  };
}

export function buildFramePayload(
  c: CompiledLevel,
  state: number,
  hint: HintResponse | null,
  jump: boolean,
): FramePayload {
  let pts: Array<readonly [number, number]> | null = null;
  if (hint !== null && hint.status === 'solvable' && hint.steps.length > 0) {
    const first = hint.steps[0]!;
    pts = [[first.from[0] + 0.5, first.from[1] + 0.5]];
    for (const s of hint.steps) pts.push([s.to[0] + 0.5, s.to[1] + 0.5]);
  }
  return { desc: describe(c, state), hint: pts, dead: hint !== null && hint.status === 'dead', jump };
}
