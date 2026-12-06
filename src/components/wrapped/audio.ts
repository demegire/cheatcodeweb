// Shared Web Audio + speech for the wrapped rap screen. Browsers (iOS in
// particular) only allow audio that was started from a user gesture, so
// unlockAudio() runs in the 2026 button's click and on every story tap.

let ctx: AudioContext | null = null;
let speechUnlocked = false;

export function getAudioContext(): AudioContext | null {
  return ctx;
}

export function unlockAudio() {
  if (typeof window === 'undefined') return;
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx) {
      if (ctx.state === 'suspended') void ctx.resume();
      const silent = ctx.createBufferSource();
      silent.buffer = ctx.createBuffer(1, 1, 22050);
      silent.connect(ctx.destination);
      silent.start(0);
    }
  } catch {
    // No Web Audio: the rap screen stays silent.
  }
  try {
    if (!speechUnlocked && 'speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      window.speechSynthesis.speak(u);
      speechUnlocked = true;
    }
  } catch {
    // No speech synthesis: lyrics still show.
  }
}

let voice: SpeechSynthesisVoice | null = null;

export const RAP_RATE = 1.0;

function pickVoice() {
  if (voice || typeof window === 'undefined' || !('speechSynthesis' in window)) return voice;
  const voices = window.speechSynthesis.getVoices();
  voice =
    voices.find((v) => /en[-_]US/i.test(v.lang) && /Google|Samantha|Alex|Daniel/i.test(v.name)) ??
    voices.find((v) => /^en/i.test(v.lang)) ??
    null;
  return voice;
}

export function canSpeak() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/**
 * Speak one line without interrupting anything already queued. `onWord` gets the
 * index of the word being spoken when the voice reports word boundaries (not all do).
 * Returns the utterance, which callers must keep referenced: Chrome drops `end`
 * events for utterances that get garbage collected.
 */
/**
 * Speak one displayed lyric line. `say` maps each displayed word to what the voice
 * should read (spelled letters, say); word events report displayed-word indices.
 */
export function rapLine(
  text: string,
  opts: { rate?: number; say?: (word: string) => string; onWord?: (i: number) => void; onEnd: () => void; onError?: () => void }
) {
  const words = text.split(/\s+/).filter(Boolean);
  const starts: number[] = [];
  let spoken = '';
  for (const w of words) {
    if (spoken) spoken += ' ';
    starts.push(spoken.length);
    spoken += opts.say ? opts.say(w) : w;
  }
  const u = new SpeechSynthesisUtterance(spoken);
  const v = pickVoice();
  if (v) u.voice = v;
  u.lang = v?.lang ?? 'en-US';
  u.rate = opts.rate ?? RAP_RATE;
  u.pitch = 0.75;
  u.onboundary = (e) => {
    if (e.name && e.name !== 'word') return;
    let i = 0;
    while (i + 1 < starts.length && starts[i + 1] <= e.charIndex) i++;
    opts.onWord?.(i);
  };
  u.onend = opts.onEnd;
  u.onerror = opts.onError ?? opts.onEnd;
  window.speechSynthesis.speak(u);
  return u;
}

export function stopRap() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}
