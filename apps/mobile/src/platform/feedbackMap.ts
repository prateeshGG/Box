import { RES, type StepResultCode } from '@blockgame/core';

export type FeedbackKind =
  | 'move'
  | 'win'
  | 'fall'
  | 'crack'
  | 'switch_soft'
  | 'switch_heavy'
  | 'bridge'
  | 'split'
  | 'merge'
  | 'tap'
  | 'star'
  | 'hint';

/** Maps a core step result to a feedback kind (pure, unit-tested). */
export function feedbackForResult(code: StepResultCode): FeedbackKind | null {
  if (code === RES.WIN) return 'win';
  if (code === RES.FALL) return 'fall';
  if (code === RES.OK) return 'move';
  return null;
}

/**
 * Sounds to play for one accepted move: the roll/win/fall sound plus one per mechanic event.
 * `switchIsHeavy` says whether the switch on a cell is a heavy one. Pure and unit-tested.
 */
export function feedbackForMove(
  code: StepResultCode,
  events: readonly string[],
  switchIsHeavy: (cell: number) => boolean,
): FeedbackKind[] {
  const out: FeedbackKind[] = [];
  const base = feedbackForResult(code);
  if (base) out.push(base);
  for (const e of events) {
    if (e.startsWith('crack:')) out.push('crack');
    else if (e.startsWith('sw:')) {
      out.push(switchIsHeavy(Number(e.slice(3))) ? 'switch_heavy' : 'switch_soft');
      out.push('bridge');
    } else if (e.startsWith('split:')) out.push('split');
    else if (e === 'merge') out.push('merge');
  }
  return out;
}
