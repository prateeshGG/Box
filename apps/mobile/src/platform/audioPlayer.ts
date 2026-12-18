import { createAudioPlayer, type AudioPlayer as ExpoPlayer } from 'expo-audio';
import type { AudioPlayer } from './feedback.js';
import type { FeedbackKind } from './feedbackMap.js';

// Metro resolves these static requires at bundle time (ElevenLabs-generated sound effects).
const req = require as unknown as (path: string) => number;
const SOURCES: Readonly<Record<FeedbackKind, number>> = {
  move: req('../../assets/sfx/move.mp3'),
  win: req('../../assets/sfx/win.mp3'),
  fall: req('../../assets/sfx/fall.mp3'),
  crack: req('../../assets/sfx/crack.mp3'),
  switch_soft: req('../../assets/sfx/switch_soft.mp3'),
  switch_heavy: req('../../assets/sfx/switch_heavy.mp3'),
  bridge: req('../../assets/sfx/bridge.mp3'),
  split: req('../../assets/sfx/split.mp3'),
  merge: req('../../assets/sfx/merge.mp3'),
  tap: req('../../assets/sfx/tap.mp3'),
  star: req('../../assets/sfx/star.mp3'),
  hint: req('../../assets/sfx/hint.mp3'),
};

export interface SoundControl extends AudioPlayer {
  setEnabled(enabled: boolean): void;
}

/** Plays short sound effects; players are created lazily and every failure is swallowed so audio can never crash gameplay. */
export function createExpoAudioPlayer(): SoundControl {
  const players = new Map<FeedbackKind, ExpoPlayer>();
  let enabled = true;
  return {
    setEnabled(v: boolean): void {
      enabled = v;
    },
    play(kind: FeedbackKind): void {
      if (!enabled) return;
      try {
        let p = players.get(kind);
        if (!p) {
          p = createAudioPlayer(SOURCES[kind]);
          players.set(kind, p);
        }
        p.volume = kind === 'move' ? 0.7 : 1;
        void p.seekTo(0);
        p.play();
      } catch {
        // audio is optional
      }
    },
  };
}
