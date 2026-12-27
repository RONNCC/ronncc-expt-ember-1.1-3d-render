"""Find struck notes in a 16-bit mono wav of the original audio: sound_notes.py gold.wav"""
import sys, numpy as np, wave
w = wave.open(sys.argv[1]); sr = w.getframerate()
a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32768
N = 8192
def spec(t, n=N):
    i = int(t * sr); s = a[i:i + n]
    s = np.pad(s, (0, n - len(s)))
    return np.abs(np.fft.rfft(s * np.hanning(n))) * 2 / np.hanning(n).sum()
# onsets of tonal notes: rise in peakiness between 150 and 2500 Hz
hop = 0.025; ts = np.arange(0, 20, hop); f = np.fft.rfftfreq(4096, 1 / sr); band = (f > 150) & (f < 2500)
def tonal(t):
    s = spec(t, 4096)[band]
    k = 12
    med = np.array([np.median(s[max(0, i - k):i + k]) for i in range(len(s))])
    return np.maximum(s - 4 * med, 0)
T = [tonal(t) for t in ts]
flux = np.array([np.maximum(T[i] - T[i - 1], 0).sum() if i else 0 for i in range(len(ts))])
on = []
for i in np.argsort(flux)[::-1]:
    if flux[i] < 0.012 or len(on) >= 16: break
    if all(abs(ts[i] - o) > 0.09 for o in on): on.append(float(ts[i]))
on.sort()
print('onset candidates', [(round(o, 2), round(float(flux[int(round(o / hop))]), 3)) for o in on])
F = np.fft.rfftfreq(N, 1 / sr)
for o in on:
    s = spec(o + 0.12); before = spec(max(0, o - 0.2))
    peaks = [i for i in range(20, 1100) if s[i] == s[i - 6:i + 7].max() and s[i] > 0.004 and s[i] > 2.5 * before[i] and s[i] > 5 * np.median(s[i - 40:i + 40])]
    peaks = sorted(peaks, key=lambda i: -s[i])[:5]
    out = []
    for i in peaks:
        later = spec(o + 0.9)[i - 3:i + 4].max()
        out.append((round(float(F[i])), round(float(s[i]), 3), round(float(np.log(max(s[i] / max(later, 1e-4), 1.05)) / 0.78), 1)))
    print(round(o, 2), out)
