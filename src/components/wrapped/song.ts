// The rap's instrumental and where each lyric line sits in it. Slots are the original
// vocal's line timings (seconds from the vocal's first word, measured with word-level
// transcription), so a 24-line rap lands where the song's own lines do.

export const BEAT_URL = '/wrapped/rap-beat.mp3';
export const SONG_BPM = 95.7;
export const SONG_BEAT = 60 / SONG_BPM;
export const SONG_BAR = 4 * SONG_BEAT;
/** Seconds of the file after the vocal would end. */
export const SONG_LENGTH = 66.19;

/**
 * `cues`: for hook lines, offsets (s) where the original lands its chunks: "L to the" |
 * "O-G", and "Dude be the" | "O-G-A" | "and he playin'". The spelled name hits the beat.
 */
export type Slot = { start: number; end: number; section: 'verse' | 'hook'; cues?: number[] };
const s = (start: number, end: number, section: Slot['section'] = 'verse', cues?: number[]): Slot => ({ start, end, section, cues });
const NAME = [0, 0.68];
const DUDE = [0, 0.96, 2.12];

export const SLOTS: Slot[] = [
  // Verse 1
  s(0.0, 2.38), s(2.38, 4.82), s(4.82, 7.06), s(7.06, 9.4),
  s(9.4, 12.1), s(12.1, 14.8), s(14.92, 17.22), s(17.22, 19.6),
  // Hook
  s(19.94, 21.6, 'hook', NAME), s(22.14, 25.9, 'hook', DUDE), s(27.28, 29.4, 'hook'),
  s(29.97, 31.7, 'hook', NAME), s(32.3, 35.9, 'hook', DUDE), s(37.31, 39.68, 'hook'),
  // Verse 2
  s(39.68, 42.12), s(42.12, 44.72), s(44.72, 47.08), s(47.08, 49.64),
  s(49.64, 52.16), s(52.16, 54.6), s(54.6, 57.12), s(57.12, 59.76),
  // Hook
  s(59.76, 61.6, 'hook', NAME), s(62.04, 65.6, 'hook', DUDE),
];
/** A short rap (verse + hook) ends here, with the beat faded out. */
export const SHORT_END = 39.68;

/** Spell a name the way the hook does: "Alp" -> "A to the L-P". */
function hookFor(name: string) {
  const letters = name.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6) || 'YOU';
  const all = letters.split('').join('-');
  const first = `${letters[0]} to the ${letters.slice(1).split('').join('-') || letters[0]}`;
  const dude = `Dude, you the ${all} and you playin'`;
  return [first, dude, "Playin' like a pro, see", first, dude, "Playin' like a pro, make some noise"];
}

/**
 * Lines per slot. A full 24-line rap uses the whole song; anything shorter becomes
 * verse 1 plus a hook spelled from the name, and the song ends after the hook.
 */
export function arrange(lines: string[], name: string) {
  if (lines.length >= SLOTS.length) return { lines: lines.slice(0, SLOTS.length), slots: SLOTS, end: SONG_LENGTH };
  const verse = lines.slice(0, 8);
  return { lines: [...verse, ...hookFor(name)], slots: [...SLOTS.slice(0, verse.length), ...SLOTS.slice(8, 14)], end: SHORT_END };
}

const SPELLED = /^[A-Z](-[A-Z])+[,.!?']*$/;

/**
 * Split a hook line around its spelled name to match the slot's cues: before | name, or
 * before | name | after. Returns null when the line doesn't have that shape.
 */
export function chunks(line: string, slot: Slot): { words: number; at: number; until: number }[] | null {
  if (!slot.cues) return null;
  const words = line.split(/\s+/);
  const k = words.findIndex((w) => SPELLED.test(w));
  if (k <= 0) return null;
  const sizes = slot.cues.length === 2 ? [k, words.length - k] : [k, 1, words.length - k - 1];
  if (sizes.some((n) => n <= 0)) return null;
  const len = slot.end - slot.start;
  return sizes.map((n, i) => ({ words: n, at: slot.cues![i], until: slot.cues![i + 1] ?? len }));
}

/** What the voice should say for a displayed word: spelled letters are read one by one. */
export const sayWord = (w: string) => (SPELLED.test(w) ? w.replace(/-/g, ' ') : w);

/** Syllables as spoken, roughly: vowel groups, numbers as digits, spelled letters as one each. */
export function syllables(line: string) {
  let n = 0;
  for (const raw of line.split(/\s+/)) {
    const w = raw.toLowerCase().replace(/[^a-zçğıöşü0-9'-]/g, '');
    if (!w) continue;
    if (/^[a-z](-[a-z])+$/.test(w)) n += w.split('-').length;
    else if (/^\d+$/.test(w)) n += w.length * 1.5;
    else n += Math.max(1, (w.match(/[aeiouyıöüâ]+/g) ?? []).length - (/[^aeiou]e$/.test(w) && w.length > 3 ? 1 : 0));
  }
  return n;
}

/** Natural speaking time at rate 1, before the voice has been measured. */
export const naturalTime = (line: string) => 0.15 + syllables(line) / 3.6;

let beatBytes: Promise<ArrayBuffer | null> | null = null;
let beatBuffer: Promise<AudioBuffer | null> | null = null;
/** Start downloading the beat early so the rap screen can start on time. */
export function preloadBeat() {
  if (typeof window === 'undefined') return;
  beatBytes ??= fetch(BEAT_URL)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .catch(() => null);
}
export function loadBeat(c: AudioContext) {
  preloadBeat();
  beatBuffer ??= beatBytes!.then((b) => (b ? c.decodeAudioData(b.slice(0)) : null)).catch(() => null);
  return beatBuffer;
}

// The viewer's pre-recorded vocal (one mp3 that starts at song time 0), fetched with
// their Firebase token: it is only served to members of the group.
const vocalBytes = new Map<string, Promise<ArrayBuffer | null>>();
const vocalBuffers = new Map<string, Promise<AudioBuffer | null>>();
export function preloadVocal(url: string) {
  if (typeof window === 'undefined' || vocalBytes.has(url)) return;
  vocalBytes.set(
    url,
    (async () => {
      const { auth } = await import('../../lib/firebase');
      const token = await auth.currentUser?.getIdToken().catch(() => undefined);
      const r = await fetch(url, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
      return r.ok ? r.arrayBuffer() : null;
    })().catch(() => null)
  );
}
export function loadVocal(c: AudioContext, url: string) {
  preloadVocal(url);
  if (!vocalBuffers.has(url)) {
    vocalBuffers.set(
      url,
      vocalBytes.get(url)!.then((b) => (b ? c.decodeAudioData(b.slice(0)) : null)).catch(() => null)
    );
  }
  return vocalBuffers.get(url)!;
}
