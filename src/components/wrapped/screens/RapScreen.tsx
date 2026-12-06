'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Backdrop, pop, rise, leave, combine, ScreenShell, useStoryTime, Waiting } from '../kit';
import { outCubic, prog } from '../anim';
import { canSpeak, getAudioContext, rapLine, stopRap } from '../audio';
import { arrange, chunks, loadBeat, loadVocal, naturalTime, sayWord, SONG_BAR, SONG_BEAT } from '../song';
import type { WrappedScreenProps } from '../types';

const BEAT_START = 2.4; // the beat comes in under the title
const PLANNED_SONG_AT = BEAT_START + SONG_BAR; // one bar of beat before the first line
const TAIL = 2.6; // mic drop, then move on
const BEAT_GAIN = 1.4; // the file peaks at -5 dB; this lands peaks around -2 dB
const BEAT_UNDER_VOCAL = 1.0; // with the recorded vocal on top; a limiter catches the sum
const VOICE_GAIN = 1.2; // the recorded vocal peaks at -3 dB
/** How fast the voice may go to fit a line in its slot. */
const MIN_RATE = 0.9;
const MAX_RATE = 1.9;

export const RAP_DURATION = 70; // only the progress bar's guess until the screen reports

interface Live {
  /** Screen time the song's first line is due (the beat may start late while loading). */
  songAt: number | null;
  starts: number[];
  ends: (number | null)[];
  /** Expected speaking time per started line, for the karaoke without word events. */
  expected: number[];
  /** Word index the voice reported for the current line, or -1 without boundary events. */
  word: number;
  /** Playing the pre-recorded vocal: the line timeline comes from rap.timing. */
  vocal: boolean;
}

export default function RapScreen({ clock, stats, soundOn = true, frozen = false, actions }: WrappedScreenProps) {
  const { t } = useStoryTime(clock);
  const rap = stats?.rap;
  const name = stats?.me.name ?? '';
  const song = useMemo(() => (rap ? arrange(rap.lines, name) : null), [rap, name]);
  const timing = song && rap?.timing?.length === song.lines.length ? rap.timing : null;
  const vocalUrl = timing ? (stats?.vocalUrl ?? null) : null;
  const [live, setLive] = useState<Live>({ songAt: null, starts: [], ends: [], expected: [], word: -1, vocal: false });
  const soundOnRef = useRef(soundOn);
  const masterRef = useRef<GainNode | null>(null);
  const actionsRef = useRef(actions);
  useEffect(() => {
    actionsRef.current = actions;
  }, [actions]);

  // The beat (one lead-in bar, then the song) and the voice, one line per slot.
  useEffect(() => {
    if (!song || frozen) return;
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (fn: () => void, s: number) => timers.push(setTimeout(fn, Math.max(0, s) * 1000));
    const keep: SpeechSynthesisUtterance[] = [];
    const sources: AudioBufferSourceNode[] = [];
    let master: GainNode | null = null;
    let pace = 1; // the voice's measured speaking time / our estimate
    let busy = -1; // line being spoken
    let pending = -1; // line whose slot came while the previous was still going
    let songAt = PLANNED_SONG_AT;

    const speak = (i: number) => {
      const slot = song.slots[i];
      const line = song.lines[i];
      const now = clock.now();
      const songNow = now - songAt;
      // Fit the slot; if we're late, squeeze into what's left of it (but not absurdly).
      const avail = Math.max(slot.end - songNow, (slot.end - slot.start) * 0.6);
      const rate = Math.min(MAX_RATE, Math.max(MIN_RATE, (naturalTime(line) * pace) / avail));
      const voice = soundOnRef.current && canSpeak();
      // Hook lines on time are spoken in chunks on the original's cues.
      const parts = voice && songNow - slot.start < 0.3 ? chunks(line, slot) : null;
      const expected = parts ? parts[parts.length - 1].until * 0.85 : (naturalTime(line) * pace) / rate;
      busy = i;
      setLive((l) => ({
        ...l,
        starts: [...l.starts.slice(0, i), now],
        expected: [...l.expected.slice(0, i), expected],
        word: -1,
      }));
      let ended = false;
      const finish = (measured: boolean) => {
        if (ended || cancelled) return;
        const elapsed = clock.now() - now;
        // An end far sooner than any voice could read the line means nothing was spoken
        // (no voices, engine error): hold the line for its expected time instead.
        if (elapsed < expected * 0.3) {
          ended = true;
          later(() => {
            ended = false;
            finish(false);
          }, expected - elapsed);
          return;
        }
        ended = true;
        if (measured && !parts) pace = Math.min(2, Math.max(0.5, 0.5 * pace + 0.5 * ((elapsed * rate) / naturalTime(line))));
        setLive((l) => ({ ...l, ends: [...l.ends.slice(0, i), clock.now()] }));
        busy = -1;
        if (pending >= 0) {
          const next = pending;
          pending = -1;
          speak(next);
        }
      };
      if (parts) {
        const words = line.split(/\s+/);
        let from = 0;
        parts.forEach((part, j) => {
          const offset = from;
          const text = words.slice(from, from + part.words).join(' ');
          from += part.words;
          const span = (part.until - part.at) * 0.95;
          const r = Math.min(MAX_RATE, Math.max(MIN_RATE, (naturalTime(text) * pace) / span));
          later(() => {
            if (cancelled) return;
            keep.push(
              rapLine(text, {
                rate: r,
                say: sayWord,
                onWord: (w) => !cancelled && setLive((l) => ({ ...l, word: offset + w })),
                onEnd: () => j === parts.length - 1 && finish(false),
                onError: () => j === parts.length - 1 && finish(false),
              })
            );
          }, songAt + slot.start + part.at - clock.now());
        });
        later(() => finish(false), expected * 2 + 1.5);
      } else if (voice) {
        keep.push(
          rapLine(line, {
            rate,
            say: sayWord,
            onWord: (w) => !cancelled && setLive((l) => ({ ...l, word: w })),
            onEnd: () => finish(true),
            onError: () => finish(false),
          })
        );
        // Some engines never fire `end`; don't let the rap hang on them.
        later(() => finish(false), expected * 2 + 1.5);
      } else {
        later(() => finish(false), expected);
      }
    };

    const startSong = (at: number, vocal = false) => {
      songAt = at;
      setLive((l) => ({ ...l, songAt: at, vocal }));
      if (vocal && timing) {
        // The recording does the rapping; just move on once it and the beat are done.
        const last = Math.max(song.end, ...timing.map((x) => x[1]));
        later(() => !cancelled && actionsRef.current?.next(), at + last + TAIL - clock.now());
        return;
      }
      song.slots.forEach((slot, i) =>
        later(() => {
          if (cancelled) return;
          if (busy >= 0) pending = i; // a newer slot replaces an older pending one
          else speak(i);
        }, at + slot.start - clock.now())
      );
      later(() => !cancelled && actionsRef.current?.next(), at + song.end + TAIL - clock.now());
    };

    const c = getAudioContext();
    if (!c) {
      startSong(PLANNED_SONG_AT);
    } else {
      // master (mute) <- beat gain <- beat; master <- voice gain <- vocal. A limiter on the way out.
      master = c.createGain();
      master.gain.value = soundOnRef.current ? 1 : 0;
      const limiter = c.createDynamicsCompressor();
      limiter.threshold.value = -3;
      limiter.knee.value = 0;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.1;
      master.connect(limiter);
      limiter.connect(c.destination);
      masterRef.current = master;
      const beatGain = c.createGain();
      beatGain.connect(master);
      void Promise.all([loadBeat(c), vocalUrl ? loadVocal(c, vocalUrl) : null]).then(([buf, vocal]) => {
        if (cancelled) return;
        const wait = Math.max(0, BEAT_START - clock.now());
        if (!buf) return startSong(clock.now() + wait + SONG_BAR);
        const level = vocal ? BEAT_UNDER_VOCAL : BEAT_GAIN;
        beatGain.gain.value = level;
        const when = c.currentTime + wait;
        const lead = c.createBufferSource();
        lead.buffer = buf;
        lead.connect(beatGain);
        lead.start(when, 0, SONG_BAR);
        const main = c.createBufferSource();
        main.buffer = buf;
        main.connect(beatGain);
        main.start(when + SONG_BAR, 0);
        sources.push(lead, main);
        // A short rap ends after the hook: fade the beat out there.
        if (song.end < buf.duration - 0.5) {
          main.stop(when + SONG_BAR + song.end + 2.2);
          beatGain.gain.setValueAtTime(level, when + SONG_BAR + song.end);
          beatGain.gain.linearRampToValueAtTime(0, when + SONG_BAR + song.end + 2);
        }
        if (vocal) {
          const voiceGain = c.createGain();
          voiceGain.gain.value = VOICE_GAIN;
          voiceGain.connect(master!);
          const v = c.createBufferSource();
          v.buffer = vocal;
          v.connect(voiceGain);
          v.start(when + SONG_BAR, 0);
          sources.push(v);
        }
        startSong(clock.now() + wait + SONG_BAR, !!vocal);
      });
    }

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      stopRap();
      keep.length = 0;
      if (master && c) {
        const m = master;
        m.gain.cancelScheduledValues(c.currentTime);
        m.gain.setTargetAtTime(0, c.currentTime, 0.04);
        setTimeout(() => {
          sources.forEach((s) => {
            try {
              s.stop();
            } catch {
              // already stopped
            }
          });
          m.disconnect();
        }, 400);
      }
      masterRef.current = null;
    };
  }, [song, frozen, clock, timing, vocalUrl]);

  useEffect(() => {
    soundOnRef.current = soundOn;
    const m = masterRef.current;
    const c = getAudioContext();
    if (m && c) m.gain.setTargetAtTime(soundOn ? 1 : 0, c.currentTime, 0.05);
    if (!soundOn) stopRap(); // the current line ends early; the rest run on estimates
  }, [soundOn]);

  // Timeline: measured when live, the slots themselves in frozen previews.
  const songAt = frozen ? PLANNED_SONG_AT : live.songAt;
  const n = song?.lines.length ?? 0;
  // With the recorded vocal (or a frozen preview of one), its measured timing; frozen
  // without one, the slots; live without one, what the speech engine reported.
  const fixed = song && songAt != null && (frozen || live.vocal)
    ? (timing ?? song.slots.map((s) => [s.start, s.end] as [number, number])).map(([a, b]) => [songAt + a, songAt + b])
    : null;
  const starts = fixed ? fixed.map((x) => x[0]).filter((x) => x <= t) : live.starts;
  const ends: (number | null)[] = fixed ? fixed.map((x) => x[1]) : live.ends;
  const current = starts.length - 1;
  const endAt = songAt != null && song ? songAt + song.end : Infinity;
  const finishedAll = t >= endAt;

  useEffect(() => {
    if (!song || frozen) return;
    const total = (songAt ?? PLANNED_SONG_AT) + song.end + TAIL;
    actions?.reportProgress(Math.min(1, t / total));
  });

  const beatPhase = t >= BEAT_START ? ((t - BEAT_START) % SONG_BEAT) / SONG_BEAT : 1;
  const pulse = t >= BEAT_START && !finishedAll ? Math.exp(-beatPhase * 5) : 0;
  const backdrop = <Backdrop kind="arcs" t={t} pulse={pulse} colors={['#f97316', '#e11d48', '#fde047']} />;
  if (!rap || !song) return <ScreenShell backdrop={backdrop}><Waiting t={t} /></ScreenShell>;

  const titleUp = outCubic(prog(t, BEAT_START - 0.4, BEAT_START + 0.3));
  const firstLineAt = songAt ?? Infinity;

  return (
    <ScreenShell backdrop={backdrop}>
      <div
        className="absolute inset-x-0 flex flex-col items-center px-6"
        style={{ top: `${34 - titleUp * 20}%`, transform: `scale(${1 - titleUp * 0.35})` }}
      >
        <p style={combine(rise(t, 0.2), leave(t, BEAT_START - 0.5))} className="text-[16px] font-bold text-white/80">
          We made you a song
        </p>
        <p style={combine(rise(t, 0.6), leave(t, BEAT_START - 0.5))} className="text-[12px] font-bold text-white/50">
          (an AI did. we&apos;re sorry.)
        </p>
        <p style={pop(t, 1.1, 0.6, 0.4)} className="mt-4 text-[34px] leading-[1.05] font-black text-center max-w-[330px]">
          <span
            className="bg-clip-text text-transparent"
            style={{
              backgroundImage: 'linear-gradient(90deg, #fde047, #fb7185, #f97316, #fde047)',
              backgroundSize: '200% 100%',
              backgroundPosition: `${(t * 40) % 200}% 50%`,
              WebkitBackgroundClip: 'text',
            }}
          >
            “{rap.title}”
          </span>
        </p>
      </div>

      {/* Lyrics, karaoke style */}
      <div className="absolute inset-x-0 top-[38%] flex flex-col items-center px-7 gap-4">
        {!finishedAll &&
          [current - 1, current, current + 1].map((i, slot) => {
            if (i < 0 || i >= n || t < firstLineAt - 0.6) return <div key={slot} className="h-[34px]" />;
            const isCurrent = slot === 1;
            const words = song.lines[i].split(/\s+/);
            let sung = slot === 0 ? words.length : 0;
            if (isCurrent) {
              if (ends[i] != null && t >= (ends[i] as number)) sung = words.length;
              else if (!frozen && live.word >= 0) sung = live.word + 1;
              else {
                // No word events: follow the expected pace, never ahead of the voice.
                const dur = fixed ? fixed[i][1] - fixed[i][0] : live.expected[i] ?? 2;
                sung = Math.min(words.length - 1, ((t - starts[i]) / dur) * words.length);
              }
            }
            const hook = song.slots[i].section === 'hook';
            return (
              <p
                key={`${slot}-${i}`}
                className={`text-center font-black leading-tight ${isCurrent ? 'text-[25px]' : 'text-[15px] text-white/35'}`}
                style={isCurrent ? { transform: `scale(${1 + pulse * (hook ? 0.08 : 0.04)})` } : undefined}
              >
                {words.map((w, j) => (
                  <span key={j} style={{ color: isCurrent ? (j < sung ? (hook ? '#fb7185' : '#fde047') : 'rgba(255,255,255,0.9)') : undefined }}>
                    {w}{' '}
                  </span>
                ))}
              </p>
            );
          })}
        {finishedAll && (
          <div style={pop(t, endAt, 0.5)} className="flex flex-col items-center">
            <span className="text-[64px]" style={{ transform: `rotate(${Math.min(1, (t - endAt) * 2) * 160}deg)` }}>🎤</span>
            <p className="mt-2 text-[22px] font-black text-[#fde047]">*mic drop*</p>
          </div>
        )}
      </div>

      {/* Equalizer */}
      <div className="absolute inset-x-6 bottom-[9%] h-24 flex items-end justify-center gap-1.5 pointer-events-none">
        {EQ.map((h, i) => {
          const on = t >= BEAT_START && !finishedAll ? 0.25 + pulse * h + Math.abs(Math.sin(t * 7 + i * 1.7)) * 0.25 : 0.06;
          return <div key={i} className="w-2 rounded-full bg-gradient-to-t from-[#e11d48] to-[#fde047]" style={{ height: `${Math.min(1, on) * 100}%` }} />;
        })}
      </div>
    </ScreenShell>
  );
}

const EQ = Array.from({ length: 24 }, (_, i) => 0.35 + ((i * 47) % 13) / 20);
