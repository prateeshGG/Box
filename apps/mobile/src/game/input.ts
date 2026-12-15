import type { MoveChar } from '@blockgame/core';

export type InputAction =
  | { readonly type: 'move'; readonly move: MoveChar }
  | { readonly type: 'undo' }
  | { readonly type: 'restart' };

export interface SwipeOptions {
  readonly thresholdPx?: number;
}

/**
 * Maps a 2D touch swipe delta (dx, dy) into a cardinal MoveChar ('L' | 'R' | 'U' | 'D'),
 * or null if the drag distance is below the dead-zone threshold.
 */
export function mapSwipeToMove(dx: number, dy: number, options: SwipeOptions = {}): MoveChar | null {
  const threshold = options.thresholdPx ?? 24;
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (Math.max(absX, absY) < threshold) {
    return null;
  }
  if (absX >= absY) {
    return dx > 0 ? 'R' : 'L';
  }
  return dy > 0 ? 'D' : 'U';
}

/**
 * Maps a screen-space swipe to a move for the isometric board camera (camera at +x,+z looking at the origin).
 * On screen: R points down-right, D down-left, L up-left, U up-right. The swipe is matched to the
 * nearest of those four diagonals, so it follows what the player sees rather than raw screen axes.
 */
export function mapIsoSwipeToMove(dx: number, dy: number, options: SwipeOptions = {}): MoveChar | null {
  const threshold = options.thresholdPx ?? 24;
  if (Math.hypot(dx, dy) < threshold) {
    return null;
  }
  const candidates: ReadonlyArray<readonly [MoveChar, number, number]> = [
    ['R', 1, 1],
    ['D', -1, 1],
    ['L', -1, -1],
    ['U', 1, -1],
  ];
  let best: MoveChar = 'R';
  let bestDot = -Infinity;
  for (const [move, vx, vy] of candidates) {
    const dot = dx * vx + dy * vy;
    if (dot > bestDot) {
      bestDot = dot;
      best = move;
    }
  }
  return best;
}

/**
 * Maps a keyboard key string into a game InputAction (directional move, swap, undo, or restart).
 */
export function mapKeyToAction(key: string): InputAction | null {
  switch (key) {
    case 'ArrowLeft':
    case 'a':
    case 'A':
      return { type: 'move', move: 'L' };
    case 'ArrowRight':
    case 'd':
    case 'D':
      return { type: 'move', move: 'R' };
    case 'ArrowUp':
    case 'w':
    case 'W':
      return { type: 'move', move: 'U' };
    case 'ArrowDown':
    case 's':
    case 'S':
      return { type: 'move', move: 'D' };
    case ' ':
    case 'Tab':
    case 'e':
    case 'E':
      return { type: 'move', move: 'S' };
    case 'z':
    case 'Z':
    case 'Backspace':
      return { type: 'undo' };
    case 'r':
    case 'R':
      return { type: 'restart' };
    default:
      return null;
  }
}
