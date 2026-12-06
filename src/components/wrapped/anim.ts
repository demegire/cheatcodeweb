// Shared timing helpers for the wrapped screens. Every screen renders as a pure
// function of its clock, so these stay free of state.

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const prog = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
export const outCubic = (p: number) => 1 - Math.pow(1 - p, 3);
export const outExpo = (p: number) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p));
export const inQuad = (p: number) => p * p;
export const outBack = (p: number, s = 1.9) => 1 + (s + 1) * Math.pow(p - 1, 3) + s * Math.pow(p - 1, 2);
export const outElastic = (p: number) =>
  p <= 0 ? 0 : p >= 1 ? 1 : Math.pow(2, -9 * p) * Math.sin(((p * 10 - 0.75) * 2 * Math.PI) / 3) + 1;
export const wobble = (t: number, a: number, b: number) => Math.sin(t * a) * Math.cos(t * b);

// Beat grid of the background track ("Someday", 107.7 BPM, first downbeat at 2.48s).
export const SONG_BEAT = 0.5573;
export const SONG_BEAT0 = 2.48;

/** 1 right on a beat, decaying towards 0 before the next one. */
export function beatPulse(songTime: number) {
  const phase = (((songTime - SONG_BEAT0) % SONG_BEAT) + SONG_BEAT) % SONG_BEAT;
  return Math.exp((-phase / SONG_BEAT) * 4.5);
}
