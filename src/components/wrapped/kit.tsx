'use client';

// Building blocks for the declarative wrapped screens: a per-frame time hook,
// reveal helpers and animated backdrops. Screens render as a function of `t`.

import { memo, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { wrappedDisplay } from './fonts';
import { beatPulse, clamp01, outBack, outCubic, prog, SONG_BEAT } from './anim';
import type { StoryClock } from './types';

/** Screen time, re-rendering every animation frame. Also returns the beat pulse. */
export function useStoryTime(clock: StoryClock) {
  const [state, setState] = useState({ t: 0, pulse: 0 });
  useEffect(() => {
    let raf = 0;
    const frame = () => {
      const t = clock.now();
      const song = clock.songTime();
      const pulse = song != null ? beatPulse(song) : Math.exp((-(((t % SONG_BEAT) + SONG_BEAT) % SONG_BEAT) / SONG_BEAT) * 4.5);
      setState({ t, pulse });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [clock]);
  return state;
}

/** Fade + rise in at `at` seconds. */
export function rise(t: number, at: number, opts: { dur?: number; dist?: number; scale?: number } = {}): CSSProperties {
  const { dur = 0.45, dist = 22, scale = 1 } = opts;
  const p = prog(t, at, at + dur);
  const s = scale === 1 ? 1 : scale + (1 - scale) * outBack(p);
  return {
    opacity: outCubic(p),
    transform: `translateY(${(1 - outBack(p)) * dist}px) scale(${s})`,
  };
}

/** Fade out between `at` and `at + dur`, drifting up. Multiply with rise() opacity when chaining. */
export function leave(t: number, at: number, dur = 0.35): CSSProperties {
  const p = prog(t, at, at + dur);
  return { opacity: 1 - p, transform: `translateY(${-p * 30}px)`, filter: p > 0 ? `blur(${p * 6}px)` : undefined };
}

/** Pop in with overshoot. */
export function pop(t: number, at: number, dur = 0.5, from = 0.3): CSSProperties {
  const p = prog(t, at, at + dur);
  return { opacity: clamp01(p * 3), transform: `scale(${from + (1 - from) * outBack(p, 2.4)})` };
}

export const combine = (...styles: CSSProperties[]): CSSProperties => {
  const out: CSSProperties = {};
  const transforms: string[] = [];
  let opacity = 1;
  for (const s of styles) {
    if (s.transform) transforms.push(String(s.transform));
    if (s.opacity != null) opacity *= Number(s.opacity);
    if (s.filter) out.filter = s.filter;
  }
  out.opacity = opacity;
  if (transforms.length) out.transform = transforms.join(' ');
  return out;
};

/** Word-by-word reveal. */
export function Words({
  text,
  t,
  at,
  step = 0.11,
  className,
  style,
}: {
  text: string;
  t: number;
  at: number;
  step?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span className={className} style={style}>
      {text.split(' ').map((w, i) => (
        <span key={i} className="inline-block mx-[0.13em]" style={rise(t, at + i * step, { dist: 18 })}>
          {w}
        </span>
      ))}
    </span>
  );
}

export const fmtDate = (d: Date, opts: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric' }) =>
  d.toLocaleDateString('en-US', opts);
export const fmtNum = (n: number) => n.toLocaleString('en-US');
export const pct = (x: number) => `${Math.round(x * 100)}%`;

// ---------------------------------------------------------------------------
// Backdrops
// ---------------------------------------------------------------------------

type BackdropKind = 'arcs' | 'thermal' | 'aurora' | 'rays' | 'rain';

interface BackdropProps {
  kind: BackdropKind;
  t: number;
  pulse: number;
  /** Three accent colours; defaults per kind. */
  colors?: [string, string, string];
  intensity?: number;
}

const DEFAULTS: Record<BackdropKind, [string, string, string]> = {
  arcs: ['#a855f7', '#22d3ee', '#bef264'],
  thermal: ['#3b82f6', '#ff3b6b', '#3bff8a'],
  aurora: ['#f472b6', '#818cf8', '#2dd4bf'],
  rays: ['#fde047', '#fb923c', '#f472b6'],
  rain: ['#64748b', '#94a3b8', '#334155'],
};

export function Backdrop({ kind, t, pulse, colors, intensity = 1 }: BackdropProps) {
  const [a, b, c] = colors ?? DEFAULTS[kind];
  const fadeIn = prog(t, 0, 0.7) * intensity;

  if (kind === 'arcs') {
    const rings = (y: string) =>
      `radial-gradient(ellipse 60% 64% at 50% ${y}, #fff 0 4%, ${c} 9%, ${b} 16%, ${a} 28%, ${a}55 38%, transparent 50%, ${b}aa 55%, ${a} 58%, transparent 66%)`;
    const s = 1 + pulse * 0.1;
    return (
      <>
        <div
          className="absolute left-[-12%] right-[-12%] top-0 h-[36%] pointer-events-none"
          style={{ backgroundImage: rings('0%'), opacity: fadeIn * (0.7 + pulse * 0.3), transform: `scale(${s * 1.04}, ${s})`, transformOrigin: '50% 0%', filter: 'blur(13px)' }}
        />
        <div
          className="absolute left-[-12%] right-[-12%] bottom-0 h-[36%] pointer-events-none"
          style={{ backgroundImage: rings('100%'), opacity: fadeIn * (0.7 + pulse * 0.3), transform: `scale(${s * 1.04}, ${s})`, transformOrigin: '50% 100%', filter: 'blur(13px)' }}
        />
      </>
    );
  }

  if (kind === 'thermal') {
    const grad = `radial-gradient(closest-side, #f5fdff 0%, ${b === '#ff3b6b' ? '#7ff0ff' : '#fff'} 12%, ${a} 30%, ${b} 52%, ${c} 74%, transparent 100%)`;
    const heat = 1 + pulse * 0.06;
    return (
      <>
        <div
          className="absolute pointer-events-none"
          style={{ width: '130vw', height: '46vh', right: '-48vw', bottom: '-10vh', backgroundImage: grad, filter: 'blur(16px)', opacity: fadeIn * 0.85, transform: `translate(${Math.sin(t * 0.7) * 16}px, ${Math.cos(t * 0.5) * 12}px) rotate(${-28 + Math.sin(t * 0.4) * 6}deg) scale(${heat})` }}
        />
        <div
          className="absolute pointer-events-none"
          style={{ width: '110vw', height: '32vh', left: '-52vw', top: '-6vh', backgroundImage: grad, filter: 'blur(18px)', opacity: fadeIn * 0.7, transform: `translate(${Math.cos(t * 0.6) * 14}px, ${Math.sin(t * 0.8) * 10}px) rotate(${152 + Math.cos(t * 0.3) * 8}deg) scale(${heat * 0.9})` }}
        />
      </>
    );
  }

  if (kind === 'aurora') {
    const blob = (color: string, x: number, y: number, size: number, phase: number): CSSProperties => ({
      position: 'absolute',
      width: `${size}vmax`,
      height: `${size}vmax`,
      left: `${x + Math.sin(t * 0.5 + phase) * 8}%`,
      top: `${y + Math.cos(t * 0.4 + phase) * 6}%`,
      transform: `translate(-50%, -50%) scale(${1 + pulse * 0.08})`,
      borderRadius: '50%',
      background: `radial-gradient(closest-side, ${color}, transparent)`,
      opacity: fadeIn * 0.55,
      filter: 'blur(30px)',
      pointerEvents: 'none',
    });
    return (
      <>
        <div style={blob(a, 15, 12, 60, 0)} />
        <div style={blob(b, 90, 45, 55, 2)} />
        <div style={blob(c, 25, 95, 65, 4)} />
      </>
    );
  }

  if (kind === 'rays') {
    return (
      <div
        className="absolute left-1/2 top-1/2 pointer-events-none"
        style={{
          width: '220vmax',
          height: '220vmax',
          transform: `translate(-50%, -50%) rotate(${t * 9}deg) scale(${1 + pulse * 0.04})`,
          backgroundImage: `repeating-conic-gradient(from 0deg, ${a}33 0deg 9deg, transparent 9deg 18deg, ${b}26 18deg 27deg, transparent 27deg 36deg)`,
          maskImage: 'radial-gradient(circle, black 8%, transparent 38%)',
          WebkitMaskImage: 'radial-gradient(circle, black 8%, transparent 38%)',
          opacity: fadeIn,
        }}
      />
    );
  }

  // rain
  return (
    <div
      className="absolute inset-0 pointer-events-none"
      style={{
        backgroundImage: `repeating-linear-gradient(100deg, transparent 0 22px, ${b}22 22px 23px, transparent 23px 47px, ${a}33 47px 48px)`,
        backgroundSize: '100% 160px',
        backgroundPosition: `0 ${t * 260}px`,
        opacity: fadeIn,
      }}
    />
  );
}

/** Full-bleed screen shell: dark base, display font, a backdrop and centred content. */
export const ScreenShell = memo(function ScreenShell({
  children,
  backdrop,
  className = '',
}: {
  children: ReactNode;
  backdrop?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`absolute inset-0 overflow-hidden bg-[#121212] text-white ${wrappedDisplay.className}`}>
      {backdrop}
      <div className={`absolute inset-0 flex flex-col items-center justify-center px-6 ${className}`}>{children}</div>
    </div>
  );
});

/** "Loading" stand-in for screens whose stats aren't in yet. */
export function Waiting({ t, label = 'Crunching your year…' }: { t: number; label?: string }) {
  return (
    <p className="text-[15px] font-bold text-white/70" style={{ opacity: 0.5 + 0.5 * Math.sin(t * 4) ** 2 }}>
      {label}
    </p>
  );
}
