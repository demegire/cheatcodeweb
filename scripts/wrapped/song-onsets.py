# Where the original rapper's syllables fall, for render-rap-groove.py. Aligns the
# original song to its instrumental (song time 0 = the instrumental's start), isolates the
# vocal by subtraction, and writes the vocal onsets in song time.
# usage: song-onsets.py <original.mp3> <instrumental.mp3> <onsets.json>
import json, sys, numpy as np, librosa
SR = 22050
f, _ = librosa.load(sys.argv[1], sr=SR, mono=True)
b, _ = librosa.load(sys.argv[2], sr=SR, mono=True)
print('beat', len(b) / SR, 'full', len(f) / SR)
# coarse offset from onset envelopes, then sample-accurate from raw xcorr
hop = 256
eb = librosa.onset.onset_strength(y=b, sr=SR, hop_length=hop)
ef = librosa.onset.onset_strength(y=f, sr=SR, hop_length=hop)
n = min(len(eb), len(ef))
c = np.correlate(ef[:n] - ef[:n].mean(), eb[: n // 2] - eb[: n // 2].mean(), 'valid')
lag = int(np.argmax(c)) * hop
best = None
for d in range(max(0, lag - 2 * hop), lag + 2 * hop):
    seg = f[d : d + SR * 20]
    ref = b[: len(seg)]
    v = float(np.dot(seg, ref) / (np.linalg.norm(seg) * np.linalg.norm(ref) + 1e-9))
    if best is None or v > best[1]:
        best = (d, v)
d, corr = best
print(f'full = beat + {d / SR:.4f}s (corr {corr:.3f})')
L = min(len(b), len(f) - d)
seg, ref = f[d : d + L], b[:L]
# per-second least-squares gain, to cope with mastering differences
voc = np.zeros(L, np.float32)
w = SR
for i in range(0, L, w):
    s_, r_ = seg[i : i + w], ref[i : i + w]
    g = float(np.dot(s_, r_) / (np.dot(r_, r_) + 1e-9))
    voc[i : i + w] = s_ - g * r_
print('residual/full rms', float(np.sqrt((voc ** 2).mean()) / np.sqrt((seg ** 2).mean())))
tempo, beats = librosa.beat.beat_track(y=b, sr=SR, units='time')
print('tempo', tempo, 'first beats', np.round(beats[:6], 3))
period = 60 / 95.7
phase = 0.0
on = librosa.onset.onset_detect(y=voc, sr=SR, units='time', backtrack=False)
json.dump({'offset': d / SR, 'phase': phase, 'period': period, 'beats': beats.tolist(), 'vocal_onsets': on.tolist()},
          open(sys.argv[3], 'w'))
print('vocal onsets', len(on))
