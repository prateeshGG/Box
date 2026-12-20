import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DIALOG_SETTLE_DELAY_MS,
  MOTION_TIMEOUT_MS,
  MotionSequenceController,
  isMotionDoneMessage,
  type MotionSequenceState,
  type MotionTimerApi,
} from './motionSequence.js';

interface ScheduledTask {
  readonly id: number;
  readonly dueAt: number;
  readonly fn: () => void;
  cancelled: boolean;
}

class FakeClock implements MotionTimerApi {
  now = 0;
  private nextId = 1;
  private tasks: ScheduledTask[] = [];

  setTimeout(fn: () => void, ms: number): number {
    const id = this.nextId++;
    this.tasks.push({ id, dueAt: this.now + ms, fn, cancelled: false });
    return id;
  }

  clearTimeout(id: number): void {
    for (const t of this.tasks) {
      if (t.id === id) t.cancelled = true;
    }
  }

  advance(ms: number): void {
    const target = this.now + ms;
    while (true) {
      const due = this.tasks
        .filter((t) => !t.cancelled && t.dueAt <= target)
        .sort((a, b) => a.dueAt - b.dueAt || a.id - b.id);
      const next = due[0];
      if (!next) break;
      next.cancelled = true;
      this.now = next.dueAt;
      next.fn();
    }
    this.now = target;
  }
}

describe('Problem 2 Motion Sequencing & Dialog Gating', () => {
  it('waits for matching motionDone + 250ms pause before opening Fell Off dialog', () => {
    const clock = new FakeClock();
    const opened: string[] = [];
    let latest: MotionSequenceState | null = null;
    const seq = new MotionSequenceController(
      {
        onChange: (st) => {
          latest = st;
        },
        onDialogOpen: (kind) => opened.push(kind),
      },
      clock,
    );

    seq.beginMove(3, 'fallen');
    assert.equal(seq.getState().motionLocked, true);
    assert.equal(seq.getState().visibleDialog, null);
    assert.deepEqual(opened, []);

    // Motion finishes at t=600ms -> still locked for 250ms settle pause
    clock.advance(600);
    assert.equal(seq.handleMotionDone({ type: 'motionDone', seq: 3, kind: 'fall' }), true);
    assert.equal(seq.getState().visibleDialog, null);

    clock.advance(DIALOG_SETTLE_DELAY_MS - 1);
    assert.equal(seq.getState().visibleDialog, null);

    clock.advance(1);
    assert.equal(seq.getState().visibleDialog, 'fallen');
    assert.equal(seq.getState().motionLocked, false);
    assert.deepEqual(opened, ['fallen']);
    assert.ok(latest !== null);
  });

  it('waits for matching motionDone + 250ms pause before opening Level Complete dialog', () => {
    const clock = new FakeClock();
    const opened: string[] = [];
    const seq = new MotionSequenceController(
      { onChange: () => undefined, onDialogOpen: (kind) => opened.push(kind) },
      clock,
    );

    seq.beginMove(7, 'won');
    assert.equal(seq.getState().motionLocked, true);
    assert.equal(seq.getState().visibleDialog, null);

    clock.advance(500);
    assert.equal(seq.handleMotionDone({ type: 'motionDone', seq: 7, kind: 'goal' }), true);
    clock.advance(DIALOG_SETTLE_DELAY_MS);
    assert.equal(seq.getState().visibleDialog, 'won');
    assert.equal(seq.getState().motionLocked, false);
    assert.deepEqual(opened, ['won']);
  });

  it('ignores late motionDone messages from an older move sequence', () => {
    const clock = new FakeClock();
    const opened: string[] = [];
    const seq = new MotionSequenceController(
      { onChange: () => undefined, onDialogOpen: (kind) => opened.push(kind) },
      clock,
    );

    seq.beginMove(5, 'fallen');
    // Late message from move 4 must be ignored
    assert.equal(seq.handleMotionDone({ type: 'motionDone', seq: 4, kind: 'roll' }), false);
    clock.advance(500);
    assert.equal(seq.getState().visibleDialog, null);
    assert.equal(seq.getState().motionLocked, true);
    assert.deepEqual(opened, []);

    // Matching seq=5 opens dialog after 250ms
    assert.equal(seq.handleMotionDone({ type: 'motionDone', seq: 5, kind: 'shatter' }), true);
    clock.advance(DIALOG_SETTLE_DELAY_MS);
    assert.equal(seq.getState().visibleDialog, 'fallen');
    assert.deepEqual(opened, ['fallen']);
  });

  it('opens dialog via 2.5s safety-net timeout when motionDone never arrives', () => {
    const clock = new FakeClock();
    const timeouts: Array<{ seq: number; kind: string }> = [];
    const opened: string[] = [];
    const seq = new MotionSequenceController(
      {
        onChange: () => undefined,
        onDialogOpen: (kind) => opened.push(kind),
        onTimeout: (s, kind) => timeouts.push({ seq: s, kind }),
      },
      clock,
    );

    seq.beginMove(9, 'fallen');
    clock.advance(MOTION_TIMEOUT_MS - 1);
    assert.equal(seq.getState().visibleDialog, null);
    assert.deepEqual(timeouts, []);

    clock.advance(1);
    assert.equal(seq.getState().visibleDialog, 'fallen');
    assert.equal(seq.getState().motionLocked, false);
    assert.deepEqual(timeouts, [{ seq: 9, kind: 'fallen' }]);
    assert.deepEqual(opened, ['fallen']);
  });

  it('cancels pending dialog, clears timeout, and unlocks input on undo during a fall', () => {
    const clock = new FakeClock();
    const opened: string[] = [];
    const timeouts: number[] = [];
    const seq = new MotionSequenceController(
      {
        onChange: () => undefined,
        onDialogOpen: (kind) => opened.push(kind),
        onTimeout: (s) => timeouts.push(s),
      },
      clock,
    );

    seq.beginMove(2, 'fallen');
    clock.advance(200);
    // Player presses Undo mid-fall
    seq.cancel();
    assert.equal(seq.getState().motionLocked, false);
    assert.equal(seq.getState().visibleDialog, null);
    assert.equal(seq.getState().pendingSeq, null);

    // Late motionDone from cancelled fall and timeout must do nothing
    assert.equal(seq.handleMotionDone({ type: 'motionDone', seq: 2, kind: 'fall' }), false);
    clock.advance(MOTION_TIMEOUT_MS + 500);
    assert.equal(seq.getState().visibleDialog, null);
    assert.deepEqual(opened, []);
    assert.deepEqual(timeouts, []);
  });

  it('cancels pending dialog cleanly on restart during a fall', () => {
    const clock = new FakeClock();
    const opened: string[] = [];
    const seq = new MotionSequenceController(
      { onChange: () => undefined, onDialogOpen: (kind) => opened.push(kind) },
      clock,
    );

    seq.beginMove(4, 'fallen');
    // motionDone arrives, entering 250ms settle pause, then player hits Restart at 100ms
    seq.handleMotionDone({ type: 'motionDone', seq: 4, kind: 'fall' });
    clock.advance(100);
    seq.cancel();

    clock.advance(500);
    assert.equal(seq.getState().visibleDialog, null);
    assert.equal(seq.getState().motionLocked, false);
    assert.deepEqual(opened, []);
  });

  it('validates motionDone message shapes strictly', () => {
    assert.equal(isMotionDoneMessage({ type: 'motionDone', seq: 1, kind: 'fall' }), true);
    assert.equal(isMotionDoneMessage({ type: 'motionDone', seq: 2, kind: 'goal' }), true);
    assert.equal(isMotionDoneMessage({ type: 'motionDone', seq: 3, kind: 'shatter' }), true);
    assert.equal(isMotionDoneMessage({ type: 'motionDone', seq: 4, kind: 'roll' }), true);
    assert.equal(isMotionDoneMessage({ type: 'motionDone', seq: '4', kind: 'roll' }), false);
    assert.equal(isMotionDoneMessage({ type: 'motionDone', seq: 4, kind: 'unknown' }), false);
    assert.equal(isMotionDoneMessage({ t: 'ready' }), false);
  });
});
