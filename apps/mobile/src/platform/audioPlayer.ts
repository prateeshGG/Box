import { createAudioPlayer, type AudioPlayer as ExpoPlayer } from 'expo-audio';
import type { AudioPlayer } from './feedback.js';
import type { FeedbackKind } from './feedbackMap.js';
import { setUiSoundEnabled } from './uiSound.js';

// Synthesised offline from the approved HTML physics/screen previews (tools/ui-sounds/synth.py).
// Metro requires literal static require() paths at bundle time.
const SOURCES: Readonly<Record<FeedbackKind, number>> = {
  move: require('../../assets/sfx/move.wav') as number,
  win: require('../../assets/sfx/win.wav') as number,
  fall: require('../../assets/sfx/fall.wav') as number,
  crack: require('../../assets/sfx/crack.wav') as number,
  switch_soft: require('../../assets/sfx/switch_soft.wav') as number,
  switch_heavy: require('../../assets/sfx/switch_heavy.wav') as number,
  bridge: require('../../assets/sfx/bridge.wav') as number,
  split: require('../../assets/sfx/split.wav') as number,
  merge: require('../../assets/sfx/merge.wav') as number,
  tap: require('../../assets/sfx/tap.wav') as number,
  star: require('../../assets/sfx/star.wav') as number,
  hint: require('../../assets/sfx/hint.wav') as number,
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
        p.volume = 1;
        void p.seekTo(0);
        p.play();
      } catch {
        // audio is optional
      }
    },
  };
}
