# Render a rap vocal from recorded SAPI takes (record-sapi.ps1), warping each line with
# Rubber Band so its syllables land where the original rapper's syllables land in that
# slot (onsets.json from song-onsets.py). Needs librosa, soundfile and the rubberband CLI.
# usage: render-rap-groove.py <clipsDir> <lyrics.json> <onsets.json> <stem.mp3> <timing.json> [preview.mp3] [--plain]
# --plain skips the warp (just the take that best fits each slot). The beat for the
# preview is public/wrapped/rap-beat.mp3. Tuning: MAXMOVE (s, default 0.3) is how far a
# syllable may be pulled; RMIN/RMAX (0.5/2.0) bound the local speed change.
import importlib.util, json, os, subprocess, sys, tempfile, wave
import numpy as np, librosa
HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('rr', os.path.join(HERE, 'render-rap.py'))
rr = importlib.util.module_from_spec(spec); spec.loader.exec_module(rr)
SR = rr.SR
args = [a for a in sys.argv[1:] if not a.startswith('--')]
PLAIN = '--plain' in sys.argv
MAXMOVE = float(os.environ.get('MAXMOVE', 0.3)); RMIN = float(os.environ.get('RMIN', 0.5)); RMAX = float(os.environ.get('RMAX', 2.0))
clips, lyr, ana, stem_out, timing_out = args[:5]
preview = args[5] if len(args) > 5 else None
A = json.load(open(ana)); O_ALL = np.array(A['vocal_onsets'])
man = json.load(open(os.path.join(clips, 'manifest.json'), encoding='utf-8-sig'))
idx = {t: n for n, t in enumerate(man['texts'])}
tmp = tempfile.mkdtemp()

def load(path):
    with wave.open(path) as w:
        a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
    nz = np.where(np.abs(a) > 0.01)[0]
    return a[nz[0]:nz[-1] + 1] if len(nz) else a

def takes(text):
    n = idx[rr.say(text)]
    return [(r, load(os.path.join(clips, f'{n:04d}_r{r}.wav'))) for r in man['rates']]

def warp(y, src, dst, total):
    """Time-warp y so src times (s) land on dst times (s); output length total (s)."""
    i, o = os.path.join(tmp, 'i.wav'), os.path.join(tmp, 'o.wav')
    import soundfile as sf
    sf.write(i, y, SR)
    mp = os.path.join(tmp, 'map.txt')
    with open(mp, 'w') as f:
        for s, d in zip(src, dst):
            f.write(f'{int(round(s * SR))} {int(round(d * SR))}\n')
    subprocess.run(['rubberband', '-q', '--fine', '-M', mp, '-D', f'{total:.4f}', i, o], check=True, capture_output=True)
    out, _ = sf.read(o, dtype='float32')
    return out

def place(text, S, E):
    """Audio for text in window [S, E] (song s), and its offset from S."""
    span = E - S
    O = O_ALL[(O_ALL >= S - 0.05) & (O_ALL <= E - 0.06)] - S
    O = np.clip(O, 0, None)
    # how long the original keeps talking in this window
    target = min(span, (O[-1] + 0.22) if len(O) >= 2 else span * 0.9)
    ts = takes(text)
    fit = [(r, y) for r, y in ts if len(y) / SR <= span] or [ts[-1]]
    r, y = min(fit, key=lambda ry: abs(len(ry[1]) / SR - target))
    dur = len(y) / SR
    if PLAIN or len(O) < 3:
        return y, 0.0
    T = librosa.onset.onset_detect(y=y, sr=SR, units='time', backtrack=False, hop_length=128)
    T = T[T > 0.02]
    if len(T) < 2:
        return y, 0.0
    a = min(1.2, (target - O[0]) / max(dur - T[0], 0.1))  # uniform scale onto the original's span; never drag
    d0 = max(0.0, O[0] - T[0] * a)  # where the take's start goes, so its first syllable meets the original's
    Tp = d0 + T * a
    # monotonic alignment of our syllables to the original's (DTW on |time difference|)
    _, wp = librosa.sequence.dtw(C=np.abs(Tp[:, None] - O[None, :]), subseq=False)
    match = {}
    for ti, oj in sorted(wp[::-1].tolist()):
        match.setdefault(ti, oj)
    src, dst, used = [0.0], [d0], set()
    for ti in range(len(T)):
        oj = match.get(ti)
        if oj is None or oj in used or abs(O[oj] - Tp[ti]) > MAXMOVE:
            continue
        ratio = (O[oj] - dst[-1]) / max(T[ti] - src[-1], 1e-3)
        if RMIN <= ratio <= RMAX:
            src.append(T[ti]); dst.append(O[oj]); used.add(oj)
    # tail: keep the take's last stretch at the line's average scale
    end = min(span, dst[-1] + (dur - src[-1]) * a)
    end = max(end, dst[-1] + 0.05)
    src.append(dur); dst.append(end)
    if os.environ.get('DBG'): print(f'   {text[:30]!r:34} r{r} T={len(T)} O={len(O)} anchors={len(src)-2} a={a:.2f} target={target:.2f} dur={dur:.2f}')
    d0 = dst[0]
    out = warp(y, src, [d - d0 for d in dst], end - d0)
    return out, d0

lines = json.load(open(lyr))['lines']
stem = np.zeros(int((rr.SONG_LENGTH + 4) * SR), np.float32)
timing, free, report = [], 0.0, []
for i, (line, (s, e)) in enumerate(zip(lines, rr.SLOTS)):
    parts = rr.chunks(i, line, s, e) if free <= s + 0.3 else None
    parts = parts or [(line, 0.0, e - s)]
    first = None
    for text, a, b in parts:
        y, off = place(text, s + a, s + b)
        st = max(s + a + off, free)
        at = int(st * SR)
        stem[at:at + len(y)] += y
        first = st if first is None else first
        free = st + len(y) / SR + 0.03
    timing.append([round(first, 2), round(free - 0.03, 2)])
    print(f'{i + 1:2d} {first:5.2f}-{free - 0.03:5.2f} slot {s:5.2f}-{e:5.2f}{"  LATE" if free > e + 0.3 else ""}  {line}')

stem = stem[:int((max(t[1] for t in timing) + 0.5) * SR)]
stem *= 0.7 / max(1e-6, np.abs(stem).max())
import soundfile as sf
sf.write(os.path.join(tmp, 'stem.wav'), stem, SR)
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', os.path.join(tmp, 'stem.wav'), '-b:a', '48k', stem_out], check=True)
json.dump(timing, open(timing_out, 'w'))
# how close our syllables sit to the original's
on = librosa.onset.onset_detect(y=stem, sr=SR, units='time', hop_length=128)
dist = np.array([np.min(np.abs(O_ALL - t)) for t in on])
print(f'onsets {len(on)} (original {len(O_ALL)}); median distance to an original onset {np.median(dist)*1000:.0f} ms; within 50 ms {(dist < 0.05).mean():.0%}')
if preview:
    beat, _ = librosa.load(os.path.join(HERE, '../../public/wrapped/rap-beat.mp3'), sr=SR, mono=True)
    bar = int(rr.BAR * SR)
    mix = np.concatenate([beat[:bar], beat, np.zeros(SR * 3, np.float32)]) * 1.0
    mix[bar:bar + len(stem)] += stem * 1.2
    mix /= max(1, np.abs(mix).max())
    sf.write(os.path.join(tmp, 'mix.wav'), mix, SR)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', os.path.join(tmp, 'mix.wav'), '-b:a', '128k', preview], check=True)
