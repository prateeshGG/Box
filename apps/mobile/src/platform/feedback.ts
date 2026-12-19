import * as Haptics from 'expo-haptics';
import { type FeedbackKind } from './feedbackMap.js';

export { feedbackForResult, type FeedbackKind } from './feedbackMap.js';

/** Audio is an interface so sound packs can be added later without touching gameplay code. */
export interface AudioPlayer {
  play(kind: FeedbackKind): void;
}
export const silentAudio: AudioPlayer = { play: () => undefined };
let audio: AudioPlayer = silentAudio;
export function setAudioPlayer(p: AudioPlayer): void {
  audio = p;
}

let hapticsOn = true;
export function setHapticsEnabled(on: boolean): void {
  hapticsOn = on;
}

export function playFeedback(kind: FeedbackKind | null, hapticsEnabled = hapticsOn): void {
  if (kind === null) return;
  audio.play(kind);
  if (!hapticsEnabled) return;
  const run =
    kind === 'win'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : kind === 'fall'
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  run.catch(() => undefined);
}
