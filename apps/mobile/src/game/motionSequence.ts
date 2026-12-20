export type MotionKind = 'roll' | 'fall' | 'goal' | 'shatter';

export interface MotionDoneMessage {
  readonly type: 'motionDone';
  readonly seq: number;
  readonly kind: MotionKind;
}

export type PendingDialogKind = 'fallen' | 'won' | null;

export const DIALOG_SETTLE_DELAY_MS = 250;
export const MOTION_TIMEOUT_MS = 2500;

export interface MotionSequenceState {
  readonly pendingSeq: number | null;
  readonly pendingDialog: PendingDialogKind;
  readonly visibleDialog: PendingDialogKind;
  readonly motionLocked: boolean;
}

export interface MotionTimerApi {
  setTimeout(fn: () => void, ms: number): number;
  clearTimeout(id: number): void;
}

export interface MotionSequenceCallbacks {
  readonly onChange: (state: MotionSequenceState) => void;
  readonly onDialogOpen?: (kind: 'fallen' | 'won') => void;
  readonly onTimeout?: (seq: number, kind: 'fallen' | 'won') => void;
}

const DEFAULT_TIMERS: MotionTimerApi = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms) as unknown as number,
  clearTimeout: (id) => {
    globalThis.clearTimeout(id as unknown as ReturnType<typeof globalThis.setTimeout>);
  },
};

/**
 * Pure presentation sequencer that gates Fell Off and Level Complete dialogs
 * on WebView `motionDone` messages matched by move sequence number (`seq`),
 * with a 250ms post-settle pause, a 2.5s safety-net timeout, and clean cancel
 * on undo/restart/demo transitions. Contains zero gameplay rule logic.
 */
export class MotionSequenceController {
  private pendingSeq: number | null = null;
  private pendingDialog: PendingDialogKind = null;
  private visibleDialog: PendingDialogKind = null;
  private motionLocked = false;
  private timeoutId: number | null = null;
  private settleId: number | null = null;
  private readonly timers: MotionTimerApi;
  private readonly callbacks: MotionSequenceCallbacks;

  constructor(callbacks: MotionSequenceCallbacks, timers: MotionTimerApi = DEFAULT_TIMERS) {
    this.callbacks = callbacks;
    this.timers = timers;
  }

  getState(): MotionSequenceState {
    return {
      pendingSeq: this.pendingSeq,
      pendingDialog: this.pendingDialog,
      visibleDialog: this.visibleDialog,
      motionLocked: this.motionLocked,
    };
  }

  /** Called immediately when @blockgame/core reports a move outcome. */
  beginMove(seq: number, status: 'playing' | 'fallen' | 'won'): void {
    this.clearTimers();
    if (status === 'playing') {
      this.pendingSeq = null;
      this.pendingDialog = null;
      this.visibleDialog = null;
      this.motionLocked = false;
      this.emit();
      return;
    }

    this.pendingSeq = seq;
    this.pendingDialog = status;
    this.visibleDialog = null;
    this.motionLocked = true;
    this.emit();

    const expectedSeq = seq;
    const expectedDialog = status;
    this.timeoutId = this.timers.setTimeout(() => {
      this.timeoutId = null;
      if (this.pendingSeq !== expectedSeq || this.pendingDialog !== expectedDialog) return;
      this.callbacks.onTimeout?.(expectedSeq, expectedDialog);
      this.openDialog(expectedDialog);
    }, MOTION_TIMEOUT_MS);
  }

  /** Called when the WebView renderer posts `{ type: 'motionDone', seq, kind }`. */
  handleMotionDone(msg: MotionDoneMessage): boolean {
    if (this.pendingSeq === null || this.pendingDialog === null) return false;
    if (msg.seq !== this.pendingSeq) return false;

    this.clearTimers();
    const expectedSeq = this.pendingSeq;
    const expectedDialog = this.pendingDialog;
    this.settleId = this.timers.setTimeout(() => {
      this.settleId = null;
      if (this.pendingSeq !== expectedSeq || this.pendingDialog !== expectedDialog) return;
      this.openDialog(expectedDialog);
    }, DIALOG_SETTLE_DELAY_MS);
    return true;
  }

  /** Called on undo, restart, demo start/close, or screen unmount. */
  cancel(): void {
    this.clearTimers();
    this.pendingSeq = null;
    this.pendingDialog = null;
    this.visibleDialog = null;
    this.motionLocked = false;
    this.emit();
  }

  private openDialog(kind: 'fallen' | 'won'): void {
    this.clearTimers();
    this.pendingSeq = null;
    this.pendingDialog = null;
    this.visibleDialog = kind;
    this.motionLocked = false;
    this.emit();
    this.callbacks.onDialogOpen?.(kind);
  }

  private clearTimers(): void {
    if (this.timeoutId !== null) {
      this.timers.clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
    if (this.settleId !== null) {
      this.timers.clearTimeout(this.settleId);
      this.settleId = null;
    }
  }

  private emit(): void {
    this.callbacks.onChange(this.getState());
  }
}

export function isMotionDoneMessage(raw: unknown): raw is MotionDoneMessage {
  if (typeof raw !== 'object' || raw === null) return false;
  const r = raw as Record<string, unknown>;
  return (
    r['type'] === 'motionDone' &&
    typeof r['seq'] === 'number' &&
    (r['kind'] === 'roll' || r['kind'] === 'fall' || r['kind'] === 'goal' || r['kind'] === 'shatter')
  );
}
