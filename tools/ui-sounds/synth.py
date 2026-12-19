"""Renders the UI sounds used by the approved HTML designs (Web Audio oscillator tones) to WAV files.
Same pitches, waveforms, durations, delays and envelope (exp ramp to peak at 12 ms, exp decay to 0.0001).
All gains are scaled by one common factor so relative loudness is preserved but the files are audible."""
import sys, wave
import numpy as np

SR = 44100
GAIN_SCALE = 14.0
TRI, SINE = 'triangle', 'sine'

def tone(freq, dur, kind, peak, delay=0.0):
    n = int((delay + dur + 0.02) * SR)
    out = np.zeros(n)
    s0 = int(delay * SR)
    m = int(dur * SR)
    t = np.arange(m) / SR
    phase = 2 * np.pi * freq * t
    wav = np.sin(phase) if kind == SINE else (2 / np.pi) * np.arcsin(np.sin(phase))
    env = np.empty(m)
    a = 0.012
    for i, tt in enumerate(t):
        if tt < a:
            env[i] = 0.0001 * (peak / 0.0001) ** (tt / a)
        else:
            env[i] = peak * (0.0001 / peak) ** ((tt - a) / max(dur - a, 1e-6))
    out[s0:s0 + m] += wav * env * GAIN_SCALE
    return out

def mix(*parts):
    n = max(len(p) for p in parts)
    out = np.zeros(n)
    for p in parts:
        out[:len(p)] += p
    return np.clip(out, -1, 1)

N = [523.25, 659.25, 783.99, 1046.5]
SOUNDS = {
    'ui_tap': [(540, .085, SINE, .03)],
    'ui_tap_soft': [(520, .08, SINE, .022)],
    'play_chord': [(440, .28, SINE, .036), (659.25, .34, SINE, .032, .055)],
    'step_roll': [(220, .085, TRI, .024)],
    'locked_knock': [(160, .09, TRI, .024)],
    'hint_chime': [(587.33, .18, SINE, .026), (880, .24, SINE, .022, .055)],
    'warn': [(185, .16, TRI, .028)],
    'toggle_on': [(620, .09, SINE, .022)],
    'toggle_off': [(380, .09, SINE, .02)],
    'sound_on': [(620, .14, SINE, .04)],
    'delete_confirm': [(220, .16, TRI, .024)],
    'equip': [(540, .08, SINE, .022), (720, .12, SINE, .022, .055)],
    'purchase': [(523.25, .09, SINE, .024), (659.25, .1, SINE, .024, .06), (783.99, .16, SINE, .026, .12)],
    'soft_warn': [(310, .12, TRI, .018)],
    'start_chime': [(440, .14, SINE, .022), (554.37, .16, SINE, .024, .07), (659.25, .24, SINE, .026, .14)],
    'fell_edge': [(340, .14, SINE, .02), (255, .2, SINE, .018, .06)],
    'fell_glass': [(740, .12, TRI, .018), (480, .18, SINE, .018, .055)],
    'stars_1': [(N[0], .22, SINE, .024, 0)],
    'stars_2': [(N[0], .22, SINE, .024, 0), (N[1], .22, SINE, .024, .075)],
    'stars_3': [(N[0], .22, SINE, .024, 0), (N[1], .22, SINE, .024, .075), (N[2], .22, SINE, .024, .15)],
    'stars_world': [(N[0], .22, SINE, .024, 0), (N[1], .22, SINE, .024, .075), (N[2], .22, SINE, .024, .15), (N[3], .22, SINE, .024, .225), (N[3], .34, SINE, .026, .24)],
}

def write(path, data):
    pcm = (data * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(pcm.tobytes())

if __name__ == '__main__':
    out = sys.argv[1]
    for name, parts in SOUNDS.items():
        write(f'{out}/{name}.wav', mix(*[tone(*p) for p in parts]))
    print(len(SOUNDS), 'sounds written')
