"""Sound for the first 20 s, synthesised from scratch: a noise bed that swells where the reference's does,
and struck notes at the times and pitches heard in it. No audio from the reference is used."""
import os
import wave

import numpy as np

SR, SECONDS = 32000, 20.0
N, HOP = 2048, 512
EDGES = [25, 45, 80, 130, 210, 340, 550, 900, 1500, 2400, 3900, 6200, 9500, 15900]
# the noise comes out this much quieter than the measured curve, per band, in dB
TRIM = [1, 1, 1, 0, 0, 2, 2, 3, 3, 3, 3, 3.5, 3]
# start time, then (frequency Hz, strength, decay per second)
NOTES = [(7.36, [(234, .11, 1.4), (348, .15, 1.5), (465, .07, 2.4), (699, .10, 3.0), (1047, .045, 2.9)]),
         (7.50, [(348, .09, 1.7), (699, .075, 3.1), (1047, .022, 3.4)]),
         (9.66, [(312, .075, 1.2), (621, .06, 2.6), (934, .03, 3.4), (1246, .02, 3.0), (1559, .012, 3.9)]),
         (11.40, [(277, .06, 1.2), (555, .055, 3.0), (832, .035, 2.6), (1109, .027, 3.0), (1387, .010, 3.5)]),
         (15.55, [(414, .14, 1.8), (828, .09, 3.0), (1246, .04, 2.6), (1660, .016, 3.0)]),
         (16.86, [(555, .11, 2.3), (1109, .10, 2.8), (1664, .028, 3.0), (828, .012, 1.8)]),
         (19.79, [(116, .16, .5), (234, .08, .5), (348, .05, .5), (465, .045, .5), (699, .022, 1.0)])]
ECHO = [(.35, .05), (1.85, .05)]                           # seconds later, how loud: the faint ring that stays after a note


def bed(seed):
    """Noise whose level in each band follows the measured curve."""
    levels = np.loadtxt(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sound_levels.txt')) + TRIM
    total = int(SECONDS * SR)
    white = np.random.default_rng(seed).standard_normal(total + 2 * N)
    window = np.hanning(N)
    freqs = np.fft.rfftfreq(N, 1 / SR)
    centres = np.sqrt(np.array(EDGES[:-1]) * np.array(EDGES[1:]))
    frames = np.arange(0, total + N, HOP)
    spectra = np.array([np.fft.rfft(white[i:i + N] * window) for i in frames])
    spectra /= np.median(np.abs(spectra))
    out = np.zeros(total + 2 * N)
    for i, spec in zip(frames, spectra):
        t = (i - N / 2) / SR                               # this block is centred here in the output
        row = [np.interp(t, np.arange(len(levels)) * 0.05, levels[:, b]) for b in range(levels.shape[1])]
        gain = 10 ** (np.interp(np.log(freqs + 1), np.log(centres), row) / 20)
        gain[freqs < 20] = 0
        out[i:i + N] += np.fft.irfft(spec * gain) * window
    out /= 1.5                                             # overlap of squared Hann windows at this hop
    return out[N:N + total]


def notes():
    total = int(SECONDS * SR)
    t = np.arange(total) / SR
    out = np.zeros(total)
    for start, partials in NOTES:
        u = t - start
        on = u >= 0
        attack = np.clip(u[on] / 0.012, 0, 1)
        for k, (freq, strength, decay) in enumerate(partials):
            out[on] += strength * attack * np.exp(-decay * u[on]) * np.sin(2 * np.pi * freq * u[on] + k)
    dry = out.copy()
    for later, loud in ECHO:
        shift = int(later * SR)
        out[shift:] += loud * dry[:-shift]
    return out


def write(path):
    tones = notes()
    stereo = np.stack([bed(501) + tones, bed(502) + tones], 1)
    stereo *= np.clip(np.arange(len(stereo)) / (0.15 * SR), 0, 1)[:, None]
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(stereo, -1, 1) * 32767).astype('<i2').tobytes())


if __name__ == '__main__':
    import sys
    write(sys.argv[1])
