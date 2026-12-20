import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ASSETS_ROOT = path.resolve(process.cwd(), 'assets');

const UI_WAVS = [
  'ui_tap',
  'ui_tap_soft',
  'play_chord',
  'step_roll',
  'locked_knock',
  'hint_chime',
  'warn',
  'toggle_on',
  'toggle_off',
  'sound_on',
  'delete_confirm',
  'equip',
  'purchase',
  'soft_warn',
  'start_chime',
  'fell_edge',
  'fell_glass',
  'stars_1',
  'stars_2',
  'stars_3',
  'stars_world',
] as const;

const SFX_WAVS = [
  'move',
  'win',
  'fall',
  'crack',
  'switch_soft',
  'switch_heavy',
  'bridge',
  'split',
  'merge',
  'tap',
  'star',
  'hint',
] as const;

function inspectWav(filePath: string): { sampleRate: number; channels: number; bits: number; peak: number; durSec: number } {
  const buf = fs.readFileSync(filePath);
  assert.ok(buf.length > 44, `${filePath} too small`);
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF', `${filePath} missing RIFF`);
  assert.equal(buf.toString('ascii', 8, 12), 'WAVE', `${filePath} missing WAVE`);
  const channels = buf.readUInt16LE(22);
  const sampleRate = buf.readUInt32LE(24);
  const bits = buf.readUInt16LE(34);
  const dataLen = buf.readUInt32LE(40);
  const sampleCount = Math.floor(dataLen / 2);
  let maxAbs = 0;
  for (let i = 0; i < sampleCount; i++) {
    const s = Math.abs(buf.readInt16LE(44 + i * 2));
    if (s > maxAbs) maxAbs = s;
  }
  return { sampleRate, channels, bits, peak: maxAbs / 32767, durSec: sampleCount / sampleRate };
}

describe('Step 4 Synthesized Preview Audio Assets', () => {
  it('contains valid 44.1kHz 16-bit mono WAV files for all 21 UI sounds', () => {
    for (const name of UI_WAVS) {
      const info = inspectWav(path.join(ASSETS_ROOT, 'ui', `${name}.wav`));
      assert.equal(info.sampleRate, 44100, `ui/${name}.wav sampleRate`);
      assert.equal(info.channels, 1, `ui/${name}.wav channels`);
      assert.equal(info.bits, 16, `ui/${name}.wav bits`);
      assert.ok(info.peak >= 0.05 && info.peak <= 1.0, `ui/${name}.wav peak=${info.peak}`);
      assert.ok(info.durSec >= 0.08 && info.durSec <= 1.0, `ui/${name}.wav dur=${info.durSec}`);
    }
  });

  it('contains valid 44.1kHz 16-bit mono WAV files for all 12 gameplay/physics SFX sounds', () => {
    for (const name of SFX_WAVS) {
      const info = inspectWav(path.join(ASSETS_ROOT, 'sfx', `${name}.wav`));
      assert.equal(info.sampleRate, 44100, `sfx/${name}.wav sampleRate`);
      assert.equal(info.channels, 1, `sfx/${name}.wav channels`);
      assert.equal(info.bits, 16, `sfx/${name}.wav bits`);
      assert.ok(info.peak >= 0.05 && info.peak <= 1.0, `sfx/${name}.wav peak=${info.peak}`);
      assert.ok(info.durSec >= 0.08 && info.durSec <= 1.0, `sfx/${name}.wav dur=${info.durSec}`);
    }
  });

  it('wires audioPlayer.ts to synthesized WAV assets and synchronizes setUiSoundEnabled', () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), 'src/platform/audioPlayer.ts'), 'utf8');
    assert.ok(!src.includes('.mp3'), 'audioPlayer.ts should not reference legacy .mp3 assets');
    for (const name of SFX_WAVS) {
      assert.ok(src.includes(`../../assets/sfx/${name}.wav`), `audioPlayer.ts missing ${name}.wav`);
    }
    assert.ok(src.includes('setUiSoundEnabled(v)'), 'audioPlayer.ts must propagate setEnabled to setUiSoundEnabled');
  });
});
