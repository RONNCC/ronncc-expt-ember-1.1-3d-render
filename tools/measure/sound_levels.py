"""Noise-bed level per band: sound_levels.py gold.wav tools/sound/sound_levels.txt"""
import sys, numpy as np, wave
w = wave.open(sys.argv[1]); sr = w.getframerate()
a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32768
N, H = 2048, 1600                       # 64 ms window, one level every 50 ms
EDGES = [25, 45, 80, 130, 210, 340, 550, 900, 1500, 2400, 3900, 6200, 9500, 15900]
f = np.fft.rfftfreq(N, 1 / sr)
rows = []
for k in range(int(20 * sr / H) + 1):
    s = a[max(0, k * H - N // 2):k * H + N // 2]
    s = np.pad(s, (N - len(s), 0) if k * H < N // 2 else (0, N - len(s)))
    m = np.abs(np.fft.rfft(s * np.hanning(N)))
    rows.append([int(round(20 * np.log10(np.median(m[(f >= lo) & (f < hi)]) + 1e-5))) for lo, hi in zip(EDGES, EDGES[1:])])
with open(sys.argv[2], 'w') as out:
    out.write('# background noise level in dB, one row per 50 ms, 13 bands; measured from the reference (no samples kept)\n')
    out.writelines(' '.join(map(str, r)) + '\n' for r in rows)
