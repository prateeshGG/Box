import { MOVE_CHARS, RES, step, type CompiledLevel, type MoveChar, type StepResultCode } from '@blockgame/core';
import { getHint } from './hintService.js';

export interface DemoTimeline {
  /** states[0] is the start; states[i] is the state after moves[i-1]. */
  readonly states: readonly number[];
  readonly moves: readonly MoveChar[];
  /** Core events and result code for each move (index i belongs to moves[i]). */
  readonly events: ReadonlyArray<readonly string[]>;
  readonly results: readonly StepResultCode[];
}

/**
 * Builds the frame list for the "watch the solution" hint video from any position.
 * Moves come from the exact solver; every state is produced by the core `step`.
 * Returns null when the position cannot be won (or is already won).
 */
export function buildDemoTimeline(compiled: CompiledLevel, state: number): DemoTimeline | null {
  const h = getHint(compiled, state, 'full_solution');
  if (h.status !== 'solvable') return null;
  const states: number[] = [state];
  const events: string[][] = [];
  const results: StepResultCode[] = [];
  const moves: MoveChar[] = [];
  let cur = state;
  for (const mv of h.moves) {
    const ev: string[] = [];
    const r = step(compiled, cur, MOVE_CHARS.indexOf(mv), ev);
    if (r.res !== RES.OK && r.res !== RES.WIN) return null;
    cur = r.s;
    states.push(cur);
    moves.push(mv);
    events.push(ev);
    results.push(r.res);
    if (r.res === RES.WIN) break;
  }
  return { states, moves, events, results };
}
