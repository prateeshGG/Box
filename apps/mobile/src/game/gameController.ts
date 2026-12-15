import {
  compile,
  describe,
  initState,
  MOVE_CHARS,
  RES,
  step,
  type CompiledLevel,
  type MoveChar,
  type StateDescription,
  type StepResultCode,
} from '@blockgame/core';
import type { LevelData } from '../types/level.js';

export type GameStatus = 'playing' | 'fallen' | 'won';
export type StarRating = 0 | 1 | 2 | 3;

export interface UndoFrame {
  readonly state: number;
  readonly moveCount: number;
  readonly status: GameStatus;
  readonly moveHistory: readonly MoveChar[];
}

export interface MoveOutcome {
  readonly accepted: boolean;
  readonly resultCode: StepResultCode;
  readonly events: readonly string[];
  readonly snapshot: GameSnapshot;
}

export interface ResumePayload {
  readonly levelId: number;
  readonly state: number;
  readonly moveCount: number;
  readonly moveHistory: readonly MoveChar[];
}

export interface GameSnapshot {
  readonly levelId: number;
  readonly levelName: string;
  readonly par: number;
  readonly state: number;
  readonly description: StateDescription;
  readonly moveCount: number;
  readonly status: GameStatus;
  readonly stars: StarRating;
  readonly canUndo: boolean;
  readonly canSwap: boolean;
  readonly moveHistory: readonly MoveChar[];
  readonly lastMove: MoveChar | null;
  readonly lastEvents: readonly string[];
}

/**
 * Computes star rating from move count and level par:
 * - 3 stars: moves <= par
 * - 2 stars: moves <= ceil(par * 1.25)
 * - 1 star:  moves <= ceil(par * 1.6)
 * - 0 stars: moves >  ceil(par * 1.6)
 */
export function calculateStars(
  moves: number,
  par: number,
  thresholds?: readonly [number, number, number],
): StarRating {
  const threeStarLimit = thresholds ? thresholds[0] : par;
  const twoStarLimit = thresholds ? thresholds[1] : Math.ceil(par * 1.25);
  const oneStarLimit = thresholds ? thresholds[2] : Math.ceil(par * 1.6);

  if (moves <= threeStarLimit) return 3;
  if (moves <= twoStarLimit) return 2;
  if (moves <= oneStarLimit) return 1;
  return 0;
}

export class GameController {
  public readonly level: LevelData;
  public readonly compiled: CompiledLevel;

  private currentState: number;
  private moveCount: number;
  private status: GameStatus;
  private moveHistory: MoveChar[];
  private undoStack: UndoFrame[];
  private lastMove: MoveChar | null;
  private lastEvents: string[];

  public constructor(level: LevelData) {
    this.level = level;
    this.compiled = compile(level);
    this.currentState = initState(this.compiled);
    this.moveCount = 0;
    this.status = 'playing';
    this.moveHistory = [];
    this.undoStack = [];
    this.lastMove = null;
    this.lastEvents = [];
  }

  public getSnapshot(): GameSnapshot {
    const description = describe(this.compiled, this.currentState);
    const stars: StarRating =
      this.status === 'won' ? calculateStars(this.moveCount, this.level.par, this.level.stars) : 0;

    return {
      levelId: this.level.id,
      levelName: this.level.name,
      par: this.level.par,
      state: this.currentState,
      description,
      moveCount: this.moveCount,
      status: this.status,
      stars,
      canUndo: this.undoStack.length > 0,
      canSwap: this.status === 'playing' && description.mode === 'split',
      moveHistory: [...this.moveHistory],
      lastMove: this.lastMove,
      lastEvents: [...this.lastEvents],
    };
  }

  public move(mvChar: MoveChar): MoveOutcome {
    if (this.status !== 'playing') {
      return {
        accepted: false,
        resultCode: RES.ILLEGAL,
        events: [],
        snapshot: this.getSnapshot(),
      };
    }

    const mvCode = MOVE_CHARS.indexOf(mvChar);
    if (mvCode < 0) {
      return {
        accepted: false,
        resultCode: RES.ILLEGAL,
        events: [],
        snapshot: this.getSnapshot(),
      };
    }

    const events: string[] = [];
    const result = step(this.compiled, this.currentState, mvCode, events);

    if (result.res === RES.ILLEGAL) {
      return {
        accepted: false,
        resultCode: RES.ILLEGAL,
        events: [],
        snapshot: this.getSnapshot(),
      };
    }

    this.undoStack.push({
      state: this.currentState,
      moveCount: this.moveCount,
      status: this.status,
      moveHistory: [...this.moveHistory],
    });

    this.moveCount += 1;
    this.moveHistory.push(mvChar);
    this.lastMove = mvChar;
    this.lastEvents = events;

    if (result.res === RES.FALL) {
      this.status = 'fallen';
    } else if (result.res === RES.WIN) {
      this.currentState = result.s;
      this.status = 'won';
    } else {
      this.currentState = result.s;
      this.status = 'playing';
    }

    return {
      accepted: true,
      resultCode: result.res,
      events,
      snapshot: this.getSnapshot(),
    };
  }

  public undo(): GameSnapshot {
    const frame = this.undoStack.pop();
    if (!frame) {
      return this.getSnapshot();
    }
    this.currentState = frame.state;
    this.moveCount = frame.moveCount;
    this.status = frame.status;
    this.moveHistory = [...frame.moveHistory];
    this.lastMove = this.moveHistory.length > 0 ? this.moveHistory[this.moveHistory.length - 1]! : null;
    this.lastEvents = [];
    return this.getSnapshot();
  }

  public restart(): GameSnapshot {
    this.currentState = initState(this.compiled);
    this.moveCount = 0;
    this.status = 'playing';
    this.moveHistory = [];
    this.undoStack = [];
    this.lastMove = null;
    this.lastEvents = [];
    return this.getSnapshot();
  }

  public exportResumePayload(): ResumePayload | null {
    if (this.status !== 'playing' || this.moveCount === 0) {
      return null;
    }
    return {
      levelId: this.level.id,
      state: this.currentState,
      moveCount: this.moveCount,
      moveHistory: [...this.moveHistory],
    };
  }

  public restoreFromResume(payload: ResumePayload): GameSnapshot {
    if (payload.levelId !== this.level.id) {
      throw new Error(`Resume payload levelId ${payload.levelId} does not match level ${this.level.id}`);
    }
    this.restart();
    for (const mv of payload.moveHistory) {
      const outcome = this.move(mv);
      if (!outcome.accepted) {
        this.restart();
        return this.getSnapshot();
      }
    }
    return this.getSnapshot();
  }
}
