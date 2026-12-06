# Pre-record a member's rap vocal, line by line on the song's slots, so everyone hears
# the same voice instead of whatever their phone has. Two voices:
#
# A. Recorded Windows SAPI takes (the voice Firefox on Windows uses, e.g. Microsoft David):
#   python scripts/wrapped/render-rap.py --list manifest.json --lines lyrics-*.json
#   # on Windows: powershell -ExecutionPolicy Bypass -File record-sapi.ps1 manifest.json clips
#   python scripts/wrapped/render-rap.py --clips clips --beat ... --lines lyrics.json --stem ... --timing ...
#   Each text is recorded at several SAPI rates; per line we use the slowest take that
#   fits its slot (what a speech engine sped up to fit would do), and only time-stretch
#   when even the fastest take is too long.
#
# B. Piper TTS:
#   pip install piper-tts numpy   (piper-tts 1.3+; tested with 1.9)
#   (voice: https://huggingface.co/rhasspy/piper-voices, en/en_US/ryan/high)
#   python scripts/wrapped/render-rap.py --voice en_US-ryan-high.onnx --beat public/wrapped/rap-beat.mp3 \
#       --lines lyrics.json --stem <exportDir>/vocals/<uid>.mp3 --timing timing.json [--preview preview.mp3]
#
# lyrics.json: {"lines": [24 strings]} (the 24-line form; see README). Writes a mono
# voice-only mp3 that starts at song time 0 (the first line's slot), and timing.json:
# [[start, end], ...] per line in song seconds, which goes into people.json as rap.timing
# for the karaoke. --preview also writes beat + voice at the app's levels.
# upload-extras.mjs --vocals <exportDir>/vocals uploads the stems.
# SLOTS and CUES mirror src/components/wrapped/song.ts; keep them in step.
import argparse, json, os, re, subprocess, tempfile
import numpy as np

BAR = 4 * 60 / 95.7
SR = 22050
SLOTS = [(0.0, 2.38), (2.38, 4.82), (4.82, 7.06), (7.06, 9.4), (9.4, 12.1), (12.1, 14.8), (14.92, 17.22), (17.22, 19.6),
         (19.94, 21.6), (22.14, 25.9), (27.28, 29.4), (29.97, 31.7), (32.3, 35.9), (37.31, 39.68),
         (39.68, 42.12), (42.12, 44.72), (44.72, 47.08), (47.08, 49.64), (49.64, 52.16), (52.16, 54.6), (54.6, 57.12), (57.12, 59.76),
         (59.76, 61.6), (62.04, 65.6)]
NAME, DUDE = [0, 0.68], [0, 0.96, 2.12]
CUES = {8: NAME, 9: DUDE, 11: NAME, 12: DUDE, 22: NAME, 23: DUDE}
SPELLED = r"[A-Z](-[A-Z])+[,.!?']*"
SONG_LENGTH = 66.19
RATES = [0, 1, 2, 3, 4, 5, 6]  # SAPI rates to record; each step is roughly 10% faster


def say(line):
    return ' '.join(w.replace('-', ' ') if re.fullmatch(SPELLED, w) else w for w in line.split())


def chunks(i, line, s, e):
    """Hook lines split around the spelled name, landing on the original's cues."""
    cues = CUES.get(i)
    if not cues:
        return None
    w = line.split()
    k = next((j for j, x in enumerate(w) if re.fullmatch(SPELLED, x)), -1)
    if k <= 0:
        return None
    sizes = [k, len(w) - k] if len(cues) == 2 else [k, 1, len(w) - k - 1]
    if min(sizes) <= 0:
        return None
    out, a = [], 0
    for j, n in enumerate(sizes):
        out.append((' '.join(w[a:a + n]), cues[j], cues[j + 1] if j + 1 < len(cues) else e - s))
        a += n
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--voice', help='Piper .onnx voice')
    ap.add_argument('--clips', help='folder of recorded takes (record-sapi.ps1 output)')
    ap.add_argument('--list', help='write the manifest of texts to record, then stop')
    ap.add_argument('--lines', required=True, nargs='+')
    ap.add_argument('--beat')
    ap.add_argument('--stem')
    ap.add_argument('--timing')
    ap.add_argument('--preview')
    args = ap.parse_args()
    tmp = tempfile.mkdtemp()

    if args.list:
        texts = []
        for f in args.lines:
            for i, (line, (s, e)) in enumerate(zip(json.load(open(f))['lines'], SLOTS)):
                for t in [line] + [p[0] for p in (chunks(i, line, s, e) or [])]:
                    if say(t) not in texts:
                        texts.append(say(t))
        json.dump({'rates': RATES, 'texts': texts}, open(args.list, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print(f'{len(texts)} texts x {len(RATES)} rates -> {args.list}')
        return
    if not (args.beat and args.stem and args.timing) or bool(args.voice) == bool(args.clips):
        raise SystemExit('render needs --beat --stem --timing and one of --voice / --clips')

    def trim(a):
        nz = np.where(np.abs(a) > 0.01)[0]
        return a[nz[0]:nz[-1] + 1] if len(nz) else a

    def stretch(a, factor):
        """Speed up by factor without changing pitch."""
        src, dst = os.path.join(tmp, 's.f32'), os.path.join(tmp, 'd.f32')
        a.astype(np.float32).tofile(src)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', src,
                        '-af', f'atempo={factor:.4f}', '-f', 'f32le', dst], check=True)
        return np.fromfile(dst, dtype=np.float32)

    if args.clips:
        manifest = json.load(open(os.path.join(args.clips, 'manifest.json'), encoding='utf-8'))
        index = {t: n for n, t in enumerate(manifest['texts'])}

        def takes(text):
            n = index.get(say(text))
            if n is None:
                raise SystemExit(f'no recording for {say(text)!r}: re-run --list and record again')
            out = []
            for r in manifest['rates']:
                raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', os.path.join(args.clips, f'{n:04d}_r{r}.wav'),
                                      '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
                out.append(trim(np.frombuffer(raw, dtype=np.float32)))
            return out  # slowest first

        def fit(text, span):
            ts = takes(text)
            ok = [a for a in ts if len(a) / SR <= span]
            if ok:
                return ok[0]  # the slowest take that fits
            fast = ts[-1]
            # Too long even at the fastest rate: stretch, but not past 1.9x the natural take.
            factor = min(len(fast) / SR / span, 1.9 * len(fast) / len(ts[0]))
            return stretch(fast, factor) if factor > 1.01 else fast
    else:
        # Load the voice once (one process, one model in memory) and reuse it for every line.
        try:
            from piper_tts import PiperVoice, SynthesisConfig
        except ImportError:
            from piper import PiperVoice, SynthesisConfig
        voice = PiperVoice.load(args.voice)
        if voice.config.sample_rate != SR:
            raise SystemExit(f'voice sample rate {voice.config.sample_rate} != {SR}')

        def tts(text, scale):
            chunks_ = voice.synthesize(text, SynthesisConfig(length_scale=scale))
            return trim(np.concatenate([c.audio_int16_array for c in chunks_]).astype(np.float32) / 32768)

        def fit(text, span):
            """Same rule as the app: speed up to fit the span, between 0.9x and 1.9x."""
            natural = len(tts(say(text), 1.0)) / SR
            rate = min(1.9, max(0.9, natural / span))
            return tts(say(text), 1 / rate)

    lines = json.load(open(args.lines[0]))['lines']
    if len(lines) != len(SLOTS):
        raise SystemExit(f'need {len(SLOTS)} lines, got {len(lines)}')
    stem = np.zeros(int((SONG_LENGTH + 4) * SR), np.float32)
    timing, free = [], 0.0  # free: song time the voice is free again

    def put(v, start):
        at = int(start * SR)
        stem[at:at + len(v)] += v
        return start + len(v) / SR

    for i, (line, (s, e)) in enumerate(zip(lines, SLOTS)):
        # Hook lines on time are said in pieces on the original's cues.
        parts = chunks(i, line, s, e) if free <= s + 0.3 else None
        if parts:
            first = max(s, free)
            for text, a, b in parts:
                start = max(s + a, free)
                free = put(fit(text, (b - a) * 0.95), start) + 0.05
        else:
            # Otherwise the whole line, squeezed into what's left of its slot if late.
            first = max(s, free)
            free = put(fit(line, max(e - first, (e - s) * 0.6)), first) + 0.05
        timing.append([round(first, 2), round(free - 0.05, 2)])
        print(f'{i + 1:2d} {first:5.2f}-{free - 0.05:5.2f} slot {s:5.2f}-{e:5.2f}{"  LATE" if free > e + 0.3 else ""}  {line}')

    stem = stem[:int((max(t[1] for t in timing) + 0.5) * SR)]
    stem *= 0.7 / max(1e-6, np.abs(stem).max())  # peak about -3 dB; the app mixes it at VOICE_GAIN
    raw = os.path.join(tmp, 'stem.f32')
    stem.tofile(raw)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', raw,
                    '-b:a', '48k', args.stem], check=True)
    json.dump(timing, open(args.timing, 'w'))

    if args.preview:
        beat = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', args.beat, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                              capture_output=True, check=True).stdout
        beat = np.frombuffer(beat, dtype=np.float32)
        # Same levels as RapScreen: BEAT_GAIN and VOICE_GAIN.
        mix = np.concatenate([beat[:int(BAR * SR)], beat, np.zeros(SR * 3, np.float32)]) * 1.0
        at = int(BAR * SR)
        mix[at:at + len(stem)] += stem * 1.2
        mix /= max(1, np.abs(mix).max())
        mix.astype(np.float32).tofile(raw)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', raw,
                        '-b:a', '128k', args.preview], check=True)


if __name__ == '__main__':
    main()
