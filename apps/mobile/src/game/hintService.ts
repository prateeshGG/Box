import {
  describe,
  hint,
  MOVE_CHARS,
  RES,
  step,
  type CompiledLevel,
  type MoveChar,
  type StateDescription,
} from '@blockgame/core';
import type { HintPathStep, HintTier } from '../types/level.js';

export const DEAD_END_MESSAGE = 'THIS POSITION CANNOT BE WON' as const;

export type HintResponse =
  | {
      readonly status: 'won';
      readonly tier: HintTier;
    }
  | {
      readonly status: 'dead';
      readonly tier: HintTier;
      readonly message: typeof DEAD_END_MESSAGE;
      readonly suggestedActions: readonly ['undo', 'restart'];
    }
  | {
      readonly status: 'solvable';
      readonly tier: HintTier;
      readonly nextMove: MoveChar;
      readonly moves: readonly MoveChar[];
      readonly remaining: number;
      readonly steps: readonly HintPathStep[];
    };

function anchorCell(desc: StateDescription): readonly [number, number] {
  if (desc.mode === 'block') {
    const first = desc.cells[0]!;
    if (desc.cells.length === 1) {
      return [first[0], first[1]];
    }
    const second = desc.cells[1]!;
    return [(first[0] + second[0]) / 2, (first[1] + second[1]) / 2];
  }
  const active = desc.cells[desc.act]!;
  return [active[0], active[1]];
}

function projectHintSteps(
  compiled: CompiledLevel,
  startState: number,
  moves: readonly MoveChar[],
): HintPathStep[] {
  const steps: HintPathStep[] = [];
  let cursor = startState;
  for (let i = 0; i < moves.length; i++) {
    const mv = moves[i]!;
    const fromDesc = describe(compiled, cursor);
    const mvCode = MOVE_CHARS.indexOf(mv);
    const nextRes = step(compiled, cursor, mvCode);
    if (nextRes.res !== RES.OK && nextRes.res !== RES.WIN) {
      break;
    }
    const toDesc = describe(compiled, nextRes.s);
    steps.push({
      stepIndex: i + 1,
      move: mv,
      from: anchorCell(fromDesc),
      to: anchorCell(toDesc),
    });
    cursor = nextRes.s;
    if (nextRes.res === RES.WIN) {
      break;
    }
  }
  return steps;
}

function toMoveChars(path: string): MoveChar[] {
  const result: MoveChar[] = [];
  for (let i = 0; i < path.length; i++) {
    const ch = path[i];
    if (ch === 'L' || ch === 'R' || ch === 'U' || ch === 'D' || ch === 'S') {
      result.push(ch);
    }
  }
  return result;
}

/**
 * Computes a 3-tier exact optimal hint from any board state using @blockgame/core's hint().
 */
export function getHint(compiled: CompiledLevel, state: number, tier: HintTier): HintResponse {
  const raw = hint(compiled, state);

  if (raw.status === 'won') {
    return { status: 'won', tier };
  }

  if (raw.status === 'dead') {
    return {
      status: 'dead',
      tier,
      message: DEAD_END_MESSAGE,
      suggestedActions: ['undo', 'restart'],
    };
  }

  const allMoves = toMoveChars(raw.path);
  const selectedMoves: MoveChar[] =
    tier === 'next_move'
      ? allMoves.slice(0, 1)
      : tier === 'next_3_moves'
        ? allMoves.slice(0, 3)
        : allMoves;

  const nextMove = selectedMoves[0]!;
  const steps = projectHintSteps(compiled, state, selectedMoves);

  return {
    status: 'solvable',
    tier,
    nextMove,
    moves: selectedMoves,
    remaining: raw.remaining,
    steps,
  };
}
