'use client';

// The year-as-a-grid shared by the habits screens: 7 columns (Mon–Sun), one row per
// week, one square per day, and a camera that zooms between rectangles of it.

import { memo } from 'react';
import { lerp, prog } from './anim';

export const PITCH = 24; // px per cell including gap, in grid units
export const CELL = 20;
export const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export type Rect = { x: number; y: number; w: number; h: number };
export const inOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

export function lerpRect(a: Rect, b: Rect, p: number): Rect {
  // Interpolate size in log space so zooms feel even.
  const w = Math.exp(lerp(Math.log(a.w), Math.log(b.w), p));
  const h = Math.exp(lerp(Math.log(a.h), Math.log(b.h), p));
  const cx = lerp(a.x + a.w / 2, b.x + b.w / 2, p);
  const cy = lerp(a.y + a.h / 2, b.y + b.h / 2, p);
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

/** Camera keyframes: hold each rect until the next key, easing in between. */
export function camAt(keys: [number, Rect][], t: number): Rect {
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, r0] = keys[i];
    const [t1, r1] = keys[i + 1];
    if (t < t1) return t <= t0 ? r0 : lerpRect(r0, r1, inOut(prog(t, t0, t1)));
  }
  return keys[keys.length - 1][1];
}

export function viewport() {
  return {
    vw: typeof window !== 'undefined' ? Math.min(window.innerWidth, 480) : 390,
    vh: typeof window !== 'undefined' ? window.innerHeight : 844,
  };
}

/** Screen transform that fits `cam` into a region centred at (vw/2, centerY). */
export function fit(cam: Rect, regionW: number, regionH: number, vw: number, centerY: number) {
  const scale = Math.min(regionW / cam.w, regionH / cam.h);
  return {
    scale,
    left: vw / 2 - (cam.x + cam.w / 2) * scale,
    top: centerY - (cam.y + cam.h / 2) * scale,
  };
}

export const gridSize = (days: number) => {
  const rows = Math.ceil(days / 7);
  return { rows, w: 7 * PITCH - (PITCH - CELL), h: rows * PITCH - (PITCH - CELL) };
};

export const cellRect = (i: number, pad = 0): Rect => ({
  x: (i % 7) * PITCH - pad,
  y: Math.floor(i / 7) * PITCH - pad,
  w: CELL + pad * 2,
  h: CELL + pad * 2,
});

export function cellColor(n: number, base = '#bef264') {
  if (n <= 0) return 'rgba(255,255,255,0.07)';
  if (n === 1) return `${base}55`;
  if (n === 2) return `${base}99`;
  if (n <= 4) return `${base}d0`;
  return n >= 5 && base === '#bef264' ? '#ecfccb' : base;
}

/** How a grid highlights cells. Plain data so the grid can skip re-rendering. */
export type Highlight =
  | { kind: 'none' }
  | { kind: 'numbers'; rows: number }
  | { kind: 'range'; from: number; to: number; color: string }
  | { kind: 'empty'; from: number; to: number }
  | { kind: 'column'; col: number; color: string }
  | { kind: 'mark'; cells: number[]; color: string; dim?: number }
  | { kind: 'one'; index: number; color: string };

interface GridProps {
  days: number[];
  highlight: Highlight;
  base?: string;
  /** Day-letter header above the columns. */
  header?: boolean;
  rounded?: number;
}

function same(a: GridProps, b: GridProps) {
  return a.days === b.days && a.base === b.base && JSON.stringify(a.highlight) === JSON.stringify(b.highlight);
}

export const YearGrid = memo(function YearGrid({ days, highlight: hl, base = '#bef264', header = true, rounded = 5 }: GridProps) {
  const rows = Math.ceil(days.length / 7);
  const marked = hl.kind === 'mark' ? new Set(hl.cells) : null;
  return (
    <>
      {header &&
        DAY_LETTERS.map((d, c) => (
          <span
            key={`h${c}`}
            className="absolute text-[10px] font-black text-white/60 text-center"
            style={{ left: c * PITCH, top: -18, width: CELL, color: hl.kind === 'column' && c === hl.col ? hl.color : undefined }}
          >
            {d}
          </span>
        ))}
      {Array.from({ length: rows * 7 }, (_, i) => {
        const c = i % 7;
        const n = i < days.length ? days[i] : -1;
        let dim = false;
        let glow: string | null = null;
        let empty = false;
        if (hl.kind === 'range') {
          if (i >= hl.from && i <= hl.to) glow = hl.color;
          else dim = true;
        } else if (hl.kind === 'empty') {
          if (i >= hl.from && i <= hl.to) empty = true;
          else dim = true;
        } else if (hl.kind === 'column') {
          if (c === hl.col && n > 0) glow = hl.color;
          else if (c !== hl.col) dim = true;
        } else if (hl.kind === 'mark') {
          if (marked!.has(i)) glow = hl.color;
          else dim = true;
        } else if (hl.kind === 'one') {
          if (i === hl.index) glow = hl.color;
          else dim = true;
        }
        const dimTo = hl.kind === 'mark' ? hl.dim ?? 0.25 : 0.25;
        return (
          <div
            key={i}
            className="absolute flex items-center justify-center text-[9px] font-black text-black/70"
            style={{
              left: c * PITCH,
              top: Math.floor(i / 7) * PITCH,
              width: CELL,
              height: CELL,
              borderRadius: rounded,
              background: n < 0 ? 'transparent' : empty ? 'rgba(248,113,113,0.12)' : cellColor(n, base),
              border: n < 0 ? '1px dashed rgba(255,255,255,0.12)' : empty ? '2px dashed #f87171' : undefined,
              opacity: dim ? dimTo : 1,
              boxShadow: glow ? `0 0 10px ${glow}` : undefined,
              outline: glow ? `2px solid ${glow}` : undefined,
            }}
          >
            {hl.kind === 'numbers' && Math.floor(i / 7) < hl.rows && n > 0 ? n : ''}
          </div>
        );
      })}
    </>
  );
},
same);
