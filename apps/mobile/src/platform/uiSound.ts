import { createAudioPlayer, type AudioPlayer as ExpoPlayer } from 'expo-audio';

export type UiSoundName =
  | 'ui_tap' | 'ui_tap_soft' | 'play_chord' | 'step_roll' | 'locked_knock' | 'hint_chime' | 'warn'
  | 'toggle_on' | 'toggle_off' | 'sound_on' | 'delete_confirm' | 'equip' | 'purchase' | 'soft_warn'
  | 'start_chime' | 'fell_edge' | 'fell_glass' | 'stars_1' | 'stars_2' | 'stars_3' | 'stars_world';

// Synthesised offline from the approved HTML designs (tools/ui-sounds/synth.py). Metro needs literal requires.
const SOURCES: Readonly<Record<UiSoundName, number>> = {
  ui_tap: require('../../assets/ui/ui_tap.wav') as number,
  ui_tap_soft: require('../../assets/ui/ui_tap_soft.wav') as number,
  play_chord: require('../../assets/ui/play_chord.wav') as number,
  step_roll: require('../../assets/ui/step_roll.wav') as number,
  locked_knock: require('../../assets/ui/locked_knock.wav') as number,
  hint_chime: require('../../assets/ui/hint_chime.wav') as number,
  warn: require('../../assets/ui/warn.wav') as number,
  toggle_on: require('../../assets/ui/toggle_on.wav') as number,
  toggle_off: require('../../assets/ui/toggle_off.wav') as number,
  sound_on: require('../../assets/ui/sound_on.wav') as number,
  delete_confirm: require('../../assets/ui/delete_confirm.wav') as number,
  equip: require('../../assets/ui/equip.wav') as number,
  purchase: require('../../assets/ui/purchase.wav') as number,
  soft_warn: require('../../assets/ui/soft_warn.wav') as number,
  start_chime: require('../../assets/ui/start_chime.wav') as number,
  fell_edge: require('../../assets/ui/fell_edge.wav') as number,
  fell_glass: require('../../assets/ui/fell_glass.wav') as number,
  stars_1: require('../../assets/ui/stars_1.wav') as number,
  stars_2: require('../../assets/ui/stars_2.wav') as number,
  stars_3: require('../../assets/ui/stars_3.wav') as number,
  stars_world: require('../../assets/ui/stars_world.wav') as number,
};

const players = new Map<UiSoundName, ExpoPlayer>();
let enabled = true;

export function setUiSoundEnabled(on: boolean): void {
  enabled = on;
}

/** Plays one UI sound; failures are swallowed so audio can never break a screen. */
export function playUi(name: UiSoundName): void {
  if (!enabled) return;
  try {
    let p = players.get(name);
    if (!p) {
      p = createAudioPlayer(SOURCES[name]);
      players.set(name, p);
    }
    void p.seekTo(0);
    p.play();
  } catch {
    // audio is optional
  }
}
