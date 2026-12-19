import { createAudioPlayer, type AudioPlayer as ExpoPlayer } from 'expo-audio';
import type { AudioPlayer } from './feedback.js';
import type { FeedbackKind } from './feedbackMap.js';
import { setUiSoundEnabled } from './uiSound.js';

// Metro resolves these static requires at bundle time (ElevenLabs-generated sound effects).
const SOURCES: Readonly<Record<FeedbackKind, number>> = {
  move: require('../../assets/sfx/move.mp3') as number,
  win: require('../../assets/sfx/win.mp3') as number,
  fall: require('../../assets/sfx/fall.mp3') as number,
  crack: require('../../assets/sfx/crack.mp3') as number,
  switch_soft: require('../../assets/sfx/switch_soft.mp3') as number,
  switch_heavy: require('../../assets/sfx/switch_heavy.mp3') as number,
  bridge: require('../../assets/sfx/bridge.mp3') as number,
  split: require('../../assets/sfx/split.mp3') as number,
  merge: require('../../assets/sfx/merge.mp3') as number,
  tap: require('../../assets/sfx/tap.mp3') as number,
  star: require('../../assets/sfx/star.mp3') as number,
  hint: require('../../assets/sfx/hint.mp3') as number,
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
      setUiSoundEnabled(v);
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
