'use client';

import { Backdrop, fmtDate, fmtNum, pct, rise, leave, combine, ScreenShell, useStoryTime, Waiting } from '../kit';
import { lerp, outCubic, prog } from '../anim';
import { camAt, CELL, fit, gridSize, PITCH, viewport, YearGrid, type Highlight, type Rect } from '../habitGrid';
import type { WrappedScreenProps } from '../types';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAY = 86_400_000;

// Beats: first week → whole year → streak → longest silence → postponed arrows → weekday.
const T = { year: 2.6, streak: 5.0, silence: 7.7, postponed: 10.3, weekday: 13.0 };
export const HABITS_DURATION = 15.6;

const short = (d: Date) => fmtDate(d, { month: 'short', day: 'numeric' });

export default function HabitsScreen({ clock, stats }: WrappedScreenProps) {
  const { t, pulse } = useStoryTime(clock);
  const backdrop = <Backdrop kind="aurora" t={t} pulse={pulse} colors={['#4d7c0f', '#0e7490', '#7c3aed']} intensity={0.7} />;
  const h = stats?.habits;
  if (!h) return <ScreenShell backdrop={backdrop}><Waiting t={t} /></ScreenShell>;

  const { rows, w: GW, h: GH } = gridSize(h.days.length);
  const idx = (d: Date) => Math.round((d.getTime() - h.start.getTime()) / DAY);
  const sIdx = idx(h.longestStreak.start);
  const eIdx = idx(h.longestStreak.end);
  const gapFrom = idx(h.silence.start);
  const gapTo = idx(h.silence.end);
  const favDay = Math.max(0, WEEKDAYS.indexOf(h.favoriteWeekday.name));
  const ongoing = eIdx >= h.days.length - 2;

  const rowsRect = (a: number, b: number): Rect => {
    const r0 = Math.floor(a / 7);
    const r1 = Math.floor(b / 7);
    return { x: -12, y: r0 * PITCH - 14, w: GW + 24, h: (r1 - r0 + 1) * PITCH + 24 };
  };
  // The 14 weeks with the most postponing, where the arrows are legible.
  const WIN = 14;
  const perRow = Array.from({ length: rows }, (_, r) => h.postponed.slice(r * 7, r * 7 + 7).reduce((a, b) => a + b, 0));
  let winStart = 0;
  let winBest = -1;
  for (let r = 0; r + WIN <= rows; r++) {
    const s = perRow.slice(r, r + WIN).reduce((a, b) => a + b, 0);
    if (s > winBest) [winBest, winStart] = [s, r];
  }
  const postRect = rowsRect(winStart * 7, Math.min(rows, winStart + WIN) * 7 - 1);
  const week: Rect = { x: -10, y: -26, w: GW + 20, h: PITCH + 34 };
  const year: Rect = { x: -14, y: -26, w: GW + 28, h: GH + 40 };
  const cam = camAt(
    [
      [0, week],
      [1.9, week],
      [3.0, year],
      [4.6, year],
      [5.5, rowsRect(sIdx, eIdx)],
      [7.3, rowsRect(sIdx, eIdx)],
      [8.2, rowsRect(gapFrom, gapTo)],
      [9.9, rowsRect(gapFrom, gapTo)],
      [10.8, postRect],
      [12.6, postRect],
      [13.5, year],
    ],
    t
  );
  const { vw, vh } = viewport();
  const { scale, left, top } = fit(cam, vw - 40, vh * 0.56, vw, vh * 0.6);

  const highlight: Highlight =
    t < T.year
      ? { kind: 'numbers', rows: 1 }
      : t < T.streak
        ? { kind: 'none' }
        : t < T.silence
          ? { kind: 'range', from: sIdx, to: eIdx, color: '#fde047' }
          : t < T.postponed
            ? { kind: 'empty', from: gapFrom, to: gapTo }
            : t < T.weekday
              ? { kind: 'mark', cells: h.postponed.flatMap((n, i) => (n > 0 ? [i] : [])), color: '#fbbf24', dim: 0.55 }
              : { kind: 'column', col: favDay, color: '#f472b6' };
  // Sweep the year in while zooming out.
  const sweep = t < T.year ? 100 / rows : lerp(100 / rows, 100, prog(t, 2.2, 3.6));

  const captions = [
    { at: 0.3, out: 2.4, title: 'Every square is a day', sub: 'Here is your first week of 2026.' },
    { at: 2.8, out: 4.8, title: `${fmtNum(h.activeDays)} days`, sub: 'with at least one task done' },
    {
      at: 5.3,
      out: 7.5,
      title: `${h.longestStreak.length}-day streak`,
      sub: `${short(h.longestStreak.start)} – ${short(h.longestStreak.end)}${ongoing ? ', and counting' : ''}`,
    },
    h.silence.length >= 3
      ? { at: 8.0, out: 10.1, title: `${h.silence.length} days of nothing`, sub: `${short(h.silence.start)} – ${short(h.silence.end)}. We checked twice.` }
      : { at: 8.0, out: 10.1, title: `Longest break: ${h.silence.length} days`, sub: 'Relentless. Slightly worrying.' },
    {
      at: 10.6,
      out: 12.8,
      title: `${fmtNum(h.postponedTotal)} tasks pushed`,
      sub: h.postponedTotal ? "into the future. Every arrow is a 'next week, promise.'" : 'Nothing postponed. Ever. Who are you?',
    },
    {
      at: 13.3,
      out: 99,
      title: `You're a ${h.favoriteWeekday.name} person`,
      sub: `${pct(h.favoriteWeekday.share)} of your wins land on ${h.favoriteWeekday.name}s.`,
    },
  ];

  // Postponed tasks: an arrow from the day to the same weekday next week, drawn top to bottom.
  const arrows = t >= T.postponed && t < T.weekday + 0.4;
  const arrowAlpha = prog(t, T.postponed, T.postponed + 0.3) * (1 - prog(t, T.weekday, T.weekday + 0.4));

  return (
    <ScreenShell backdrop={backdrop} className="!justify-start !px-0">
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{
          width: GW,
          height: GH,
          transform: `translate(${left}px, ${top}px) scale(${scale})`,
          maskImage: `linear-gradient(to bottom, black ${sweep}%, transparent ${sweep + 2}%)`,
          WebkitMaskImage: `linear-gradient(to bottom, black ${sweep}%, transparent ${sweep + 2}%)`,
        }}
      >
        <YearGrid days={h.days} highlight={highlight} />
        {arrows && (
          <svg className="absolute left-0 top-0 overflow-visible pointer-events-none" width={GW} height={GH} style={{ opacity: arrowAlpha }}>
            <defs>
              <marker id="cc-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto">
                <path d="M0 0 L10 5 L0 10 z" fill="#fbbf24" />
              </marker>
            </defs>
            {h.postponed.map((n, i) => {
              if (!n) return null;
              const x = (i % 7) * PITCH + CELL / 2;
              const y = Math.floor(i / 7) * PITCH + CELL / 2;
              const row = Math.floor(i / 7);
              const k = outCubic(prog(t, T.postponed + 0.2 + (row / rows) * 1.4, T.postponed + 0.7 + (row / rows) * 1.4));
              const len = 40;
              return (
                <path
                  key={i}
                  d={`M${x} ${y} C ${x + 16} ${y + 4}, ${x + 16} ${y + PITCH - 4}, ${x + 2} ${y + PITCH - 2}`}
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth={Math.min(4, 1.5 + n * 0.8)}
                  strokeLinecap="round"
                  strokeDasharray={len}
                  strokeDashoffset={len * (1 - k)}
                  markerEnd={k > 0.9 ? 'url(#cc-arrow)' : undefined}
                />
              );
            })}
          </svg>
        )}
      </div>
      <div className="absolute inset-x-0 top-0 h-[31%] bg-gradient-to-b from-[#121212] from-60% to-transparent pointer-events-none" />
      {captions.map((c) => (
        <div
          key={c.title}
          className="absolute inset-x-0 top-[11%] flex flex-col items-center px-6"
          style={combine(rise(t, c.at), leave(t, c.out))}
        >
          <p className="text-[30px] leading-tight font-black text-[#d9f99d] text-center" style={{ textShadow: `0 0 ${12 + pulse * 10}px #bef26466` }}>
            {c.title}
          </p>
          <p className="mt-2 text-[14px] font-bold text-white/75 text-center max-w-[320px]">{c.sub}</p>
        </div>
      ))}
    </ScreenShell>
  );
}
