"""Renders all UI and gameplay/physics sounds used by the approved HTML previews
(Web Audio oscillator tones & exponential frequency sweeps) to 44.1 kHz 16-bit mono WAV files.
Exact pitches, sweep curves, waveforms, durations, delays, and exponential gain envelopes.
All gains share one common scale factor (GAIN_SCALE) so relative loudness matches the previews."""
import os
import sys
import wave
import numpy as np

SR = 44100
GAIN_SCALE = 14.0
TRI, SINE = 'triangle', 'sine'


def _osc_from_phase(phase, kind):
    if kind == SINE:
        return np.sin(phase)
    return (2.0 / np.pi) * np.arcsin(np.sin(phase))


def tone(freq, dur, kind, peak, delay=0.0, attack=0.012):
    """Constant-frequency Web Audio oscillator tone with exponential attack & decay."""
    n = int((delay + dur + 0.02) * SR)
    out = np.zeros(n)
    s0 = int(delay * SR)
    m = int(dur * SR)
    t = np.arange(m) / SR
    phase = 2.0 * np.pi * freq * t
    wav = _osc_from_phase(phase, kind)
    a = min(attack, dur * 0.5)
    env = np.where(
        t < a,
        0.0001 * (peak / 0.0001) ** (t / max(a, 1e-6)),
        peak * (0.0001 / peak) ** ((t - a) / max(dur - a, 1e-6)),
    )
    out[s0:s0 + m] += wav * env * GAIN_SCALE
    return out


def sweep(f0, f1, dur, kind, peak, delay=0.0, attack=0.012, f_dur=None):
    """Exponential frequency-ramp Web Audio oscillator tone (exact analytical phase integral)."""
    n = int((delay + dur + 0.02) * SR)
    out = np.zeros(n)
    s0 = int(delay * SR)
    m = int(dur * SR)
    t = np.arange(m) / SR
    fd = dur if f_dur is None else f_dur
    # Analytical integral of f(t) = f0 * (f1/f0)^(t/fd) for t <= fd, held at f1 after fd
    if abs(f1 - f0) < 1e-6:
        phase = 2.0 * np.pi * f0 * t
    else:
        ratio = f1 / f0
        ln_r = np.log(ratio)
        t_clamped = np.minimum(t, fd)
        phase_ramp = 2.0 * np.pi * f0 * (fd / ln_r) * (np.exp(ln_r * t_clamped / fd) - 1.0)
        phase_hold = 2.0 * np.pi * f1 * np.maximum(0.0, t - fd)
        phase = phase_ramp + phase_hold
    wav = _osc_from_phase(phase, kind)
    a = min(attack, dur * 0.5)
    env = np.where(
        t < a,
        0.0001 * (peak / 0.0001) ** (t / max(a, 1e-6)),
        peak * (0.0001 / peak) ** ((t - a) / max(dur - a, 1e-6)),
    )
    out[s0:s0 + m] += wav * env * GAIN_SCALE
    return out


def mix(*parts):
    n = max(len(p) for p in parts)
    out = np.zeros(n)
    for p in parts:
        out[:len(p)] += p
    return np.clip(out, -1.0, 1.0)


N = [523.25, 659.25, 783.99, 1046.5]

# 21 UI sounds from the 9 approved screen previews
UI_SOUNDS = {
    'ui_tap': [tone(540, .085, SINE, .03)],
    'ui_tap_soft': [tone(520, .08, SINE, .022)],
    'play_chord': [tone(440, .28, SINE, .036), tone(659.25, .34, SINE, .032, .055)],
    'step_roll': [tone(220, .085, TRI, .024)],
    'locked_knock': [tone(160, .09, TRI, .024)],
    'hint_chime': [tone(587.33, .18, SINE, .026), tone(880, .24, SINE, .022, .055)],
    'warn': [tone(185, .16, TRI, .028)],
    'toggle_on': [tone(620, .09, SINE, .022)],
    'toggle_off': [tone(380, .09, SINE, .02)],
    'sound_on': [tone(620, .14, SINE, .04)],
    'delete_confirm': [tone(220, .16, TRI, .024)],
    'equip': [tone(540, .08, SINE, .022), tone(720, .12, SINE, .022, .055)],
    'purchase': [tone(523.25, .09, SINE, .024), tone(659.25, .1, SINE, .024, .06), tone(783.99, .16, SINE, .026, .12)],
    'soft_warn': [tone(310, .12, TRI, .018)],
    'start_chime': [tone(440, .14, SINE, .022), tone(554.37, .16, SINE, .024, .07), tone(659.25, .24, SINE, .026, .14)],
    'fell_edge': [tone(340, .14, SINE, .02), tone(255, .2, SINE, .018, .06)],
    'fell_glass': [tone(740, .12, TRI, .018), tone(480, .18, SINE, .018, .055)],
    'stars_1': [tone(N[0], .22, SINE, .024, 0)],
    'stars_2': [tone(N[0], .22, SINE, .024, 0), tone(N[1], .22, SINE, .024, .075)],
    'stars_3': [tone(N[0], .22, SINE, .024, 0), tone(N[1], .22, SINE, .024, .075), tone(N[2], .22, SINE, .024, .15)],
    'stars_world': [
        tone(N[0], .22, SINE, .024, 0),
        tone(N[1], .22, SINE, .024, .075),
        tone(N[2], .22, SINE, .024, .15),
        tone(N[3], .22, SINE, .024, .225),
        tone(N[3], .34, SINE, .026, .24),
    ],
}

# 12 gameplay/physics sounds from the 4 approved physics previews
# (rolling_physics, falling_physics, switches_bridges_physics, split_cube_physics)
SFX_SOUNDS = {
    # rolling_physics.html playImpactTone(impactSpeed=6.5)
    'move': [sweep(205.5, 86.0, .095, SINE, .032, attack=.008, f_dur=.08)],
    # falling_physics.html playHoleDropTone()
    'win': [sweep(340.0, 120.0, .24, SINE, .020, attack=.020, f_dur=.22)],
    # split_cube_physics.html sfx.fall
    'fall': [sweep(240.0, 95.0, .26, SINE, .016, attack=.012)],
    # falling_physics.html playGlassShatter()
    'crack': [
        sweep(1420.0, 1420.0 * 0.65, .11, TRI, .014, delay=0.0, attack=.018, f_dur=.09),
        sweep(1980.0, 1980.0 * 0.65, .11, TRI, .014, delay=0.014, attack=.018, f_dur=.09),
        sweep(2640.0, 2640.0 * 0.65, .11, TRI, .014, delay=0.028, attack=.018, f_dur=.09),
    ],
    # switches_bridges_physics.html playPlatePress(false)
    'switch_soft': [sweep(320.0, 150.0, .095, TRI, .026, attack=.008, f_dur=.085)],
    # switches_bridges_physics.html playPlatePress(true)
    'switch_heavy': [sweep(210.0, 95.0, .095, TRI, .026, attack=.008, f_dur=.085)],
    # switches_bridges_physics.html playBridgeMotion(true) + playBridgeSettle()
    'bridge': [
        sweep(135.0, 225.0, .26, SINE, .015, attack=.030, f_dur=.24),
        sweep(480.0, 190.0, .075, TRI, .022, delay=0.20, attack=.005, f_dur=.065),
    ],
    # split_cube_physics.html sfx.split
    'split': [
        sweep(280.0, 560.0, .16, SINE, .022, attack=.012),
        sweep(420.0, 260.0, .12, TRI, .014, attack=.012),
    ],
    # split_cube_physics.html sfx.join
    'merge': [
        sweep(240.0, 520.0, .20, SINE, .022, attack=.012),
        sweep(520.0, 660.0, .14, TRI, .014, attack=.012),
    ],
    # split_cube_physics.html sfx.swap
    'tap': [sweep(340.0, 480.0, .09, SINE, .015, attack=.012)],
    # level_complete.html playStarChime(3)
    'star': [
        tone(N[0], .22, SINE, .024, 0),
        tone(N[1], .22, SINE, .024, .075),
        tone(N[2], .22, SINE, .024, .15),
    ],
    # gameplay.html / hint_system.html hint chime
    'hint': [tone(587.33, .18, SINE, .026), tone(880, .24, SINE, .022, .055)],
}


def write(path, data):
    pcm = (data * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


if __name__ == '__main__':
    ui_out = sys.argv[1]
    sfx_out = sys.argv[2] if len(sys.argv) > 2 else None
    os.makedirs(ui_out, exist_ok=True)
    for name, parts in UI_SOUNDS.items():
        write(os.path.join(ui_out, f'{name}.wav'), mix(*parts))
    print(f'{len(UI_SOUNDS)} UI sounds written to {ui_out}')
    if sfx_out:
        os.makedirs(sfx_out, exist_ok=True)
        for name, parts in SFX_SOUNDS.items():
            write(os.path.join(sfx_out, f'{name}.wav'), mix(*parts))
        print(f'{len(SFX_SOUNDS)} SFX sounds written to {sfx_out}')
