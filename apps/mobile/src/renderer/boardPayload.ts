import { describe, type CompiledLevel, type MoveChar, type StepResultCode } from '@blockgame/core';
import type { HintResponse } from '../game/hintService.js';
import type { FinishId } from '../storage/shopStore.js';
import { getBlockFinishPalettes, type FinishPalettes } from './blockFinishes.js';

export type BridgeChannel = 'amber' | 'cyan' | 'emerald';

const BRIDGE_CHANNELS: readonly BridgeChannel[] = ['amber', 'cyan', 'emerald'];

export function bridgeIdToChannel(bridgeId: number): BridgeChannel {
  return BRIDGE_CHANNELS[bridgeId] ?? 'amber';
}

export interface SwitchPayload {
  readonly x: number;
  readonly y: number;
  readonly type: 'soft' | 'heavy';
  readonly channel: BridgeChannel;
  readonly bridge: number;
}

export interface SplitterPayload {
  readonly x: number;
  readonly y: number;
}

export interface BoardPayload {
  readonly W: number;
  readonly H: number;
  readonly kind: readonly number[];
  readonly bridgeOf: readonly number[];
  readonly start: number;
  readonly goal: number;
  readonly switches: readonly SwitchPayload[];
  readonly splitters: readonly SplitterPayload[];
}

export interface MoveEventPayload {
  readonly seq: number;
  readonly move: MoveChar;
  readonly resultCode: StepResultCode;
  readonly events: readonly string[];
}

export interface FramePayload {
  readonly desc: ReturnType<typeof describe>;
  readonly hint: ReadonlyArray<readonly [number, number]> | null;
  readonly dead: boolean;
  readonly jump: boolean;
  readonly finish?: FinishPalettes;
  readonly moveEvent?: MoveEventPayload | null;
}

export function buildBoardPayload(c: CompiledLevel): BoardPayload {
  return {
    W: c.W,
    H: c.H,
    kind: Array.from(c.kind),
    bridgeOf: Array.from(c.bridgeOf),
    start: c.start,
    goal: c.goal,
    switches: (c.def.switches ?? []).map((s) => {
      const bridgeId = s.targets[0]?.bridge ?? 0;
      return {
        x: s.x,
        y: s.y,
        type: s.type,
        channel: bridgeIdToChannel(bridgeId),
        bridge: bridgeId,
      };
    }),
    splitters: (c.def.splitters ?? []).map((s) => ({ x: s.x, y: s.y })),
  };
}

export function buildFramePayload(
  c: CompiledLevel,
  state: number,
  hint: HintResponse | null,
  jump: boolean,
  finishId?: FinishId,
  moveEvent?: MoveEventPayload | null,
): FramePayload {
  let pts: Array<readonly [number, number]> | null = null;
  if (hint !== null && hint.status === 'solvable' && hint.steps.length > 0) {
    const first = hint.steps[0]!;
    pts = [[first.from[0] + 0.5, first.from[1] + 0.5]];
    for (const s of hint.steps) pts.push([s.to[0] + 0.5, s.to[1] + 0.5]);
  }
  const base: FramePayload = {
    desc: describe(c, state),
    hint: pts,
    dead: hint !== null && hint.status === 'dead',
    jump,
    ...(finishId !== undefined ? { finish: getBlockFinishPalettes(finishId) } : {}),
    ...(moveEvent !== undefined ? { moveEvent } : {}),
  };
  return base;
}
