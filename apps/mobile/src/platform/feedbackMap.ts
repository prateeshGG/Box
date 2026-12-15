import { RES, type StepResultCode } from '@blockgame/core';

export type FeedbackKind = 'move' | 'win' | 'fall';

/** Maps a core step result to a feedback kind (pure, unit-tested). */
export function feedbackForResult(code: StepResultCode): FeedbackKind | null {
  if (code === RES.WIN) return 'win';
  if (code === RES.FALL) return 'fall';
  if (code === RES.OK) return 'move';
  return null;
}
