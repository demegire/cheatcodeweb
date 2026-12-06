'use client';

import { Backdrop, fmtNum, rise, leave, combine, ScreenShell, useStoryTime, Waiting } from '../kit';
import { lerp, prog } from '../anim';
import { gridSize, viewport, YearGrid, type Highlight } from '../habitGrid';
import type { WrappedScreenProps } from '../types';

// Everyone's year side by side, then the days the whole group showed up, then the
// days only you did.
const ALL_IN = 4.2;
const SOLO = 8.6;
export const SQUAD_DURATION = 12.8;

const FALLBACK = ['#bef264', '#67e8f9', '#f9a8d4', '#fde047', '#c4b5fd'];

export default function SquadScreen({ clock, stats }: WrappedScreenProps) {
  const { t, pulse } = useStoryTime(clock);
  const backdrop = <Backdrop kind="aurora" t={t} pulse={pulse} colors={['#0e7490', '#7c3aed', '#be185d']} intensity={0.6} />;
  const sq = stats?.squad;
  if (!sq) return <ScreenShell backdrop={backdrop}><Waiting t={t} /></ScreenShell>;

  const n = sq.members.length;
  const days = sq.members[0].days.length;
  const { w: GW, h: GH } = gridSize(days);
  const { vw, vh } = viewport();
  const gap = 10;
  const scale = Math.min((vw - 32 - gap * (n - 1)) / n / GW, (vh * 0.56) / GH);
  const totalW = n * GW * scale + (n - 1) * gap;
  const gridTop = vh * 0.32;
  const sweep = lerp(0, 102, prog(t, 0.5, 2.3));

  const me = sq.members[0];
  const solo = me.days.flatMap((x, i) => (x > 0 && sq.members.slice(1).every((m) => m.days[i] === 0) ? [i] : []));
  const highlightFor = (mi: number): Highlight =>
    t < ALL_IN
      ? { kind: 'none' }
      : t < SOLO
        ? { kind: 'mark', cells: sq.allIn, color: '#ffffff', dim: 0.18 }
        : mi === 0
          ? { kind: 'mark', cells: solo, color: '#fde047', dim: 0.18 }
          : { kind: 'mark', cells: [], color: '#fff', dim: 0.12 };

  const captions = [
    { at: 0.2, out: ALL_IN - 0.2, title: 'The whole squad', sub: 'Every year, side by side. You first.' },
    {
      at: ALL_IN + 0.1,
      out: SOLO - 0.2,
      title: `${fmtNum(sq.allIn.length)} days`,
      sub: `the whole group showed up. Longest run with nobody slacking: ${sq.longestAllIn} days.`,
    },
    solo.length
      ? { at: SOLO + 0.1, out: 99, title: `${fmtNum(solo.length)} ${solo.length === 1 ? 'day' : 'days'}`, sub: solo.length === 1 ? 'only you showed up. The others were "busy".' : 'only you showed up. The others were "busy".' }
      : { at: SOLO + 0.1, out: 99, title: 'Never alone', sub: 'Every day you did something, someone else did too.' },
  ];

  return (
    <ScreenShell backdrop={backdrop} className="!justify-start !px-0">
      {sq.members.map((m, mi) => {
        const color = m.color ?? FALLBACK[mi % FALLBACK.length];
        const x = (vw - totalW) / 2 + mi * (GW * scale + gap);
        return (
          <div key={m.name}>
            <p
              className="absolute flex justify-center font-black whitespace-nowrap"
              style={{
                left: x,
                top: gridTop - 26,
                width: GW * scale,
                fontSize: Math.min(10, (GW * scale - 12) / (m.name.length * 0.78)),
                color,
                ...rise(t, 0.3 + mi * 0.12, { dist: 8 }),
              }}
            >
              <span className="rounded-full px-1.5 py-0.5 text-white" style={{ background: color, textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}>
                {m.name}
              </span>
            </p>
            <div
              className="absolute left-0 top-0 origin-top-left"
              style={{
                width: GW,
                height: GH,
                transform: `translate(${x}px, ${gridTop}px) scale(${scale})`,
                maskImage: `linear-gradient(to bottom, black ${sweep}%, transparent ${sweep + 3}%)`,
                WebkitMaskImage: `linear-gradient(to bottom, black ${sweep}%, transparent ${sweep + 3}%)`,
              }}
            >
              <YearGrid days={m.days} highlight={highlightFor(mi)} base={mi === 0 ? '#bef264' : '#e5e7eb'} header={false} rounded={4} />
            </div>
          </div>
        );
      })}
      {captions.map((c) => (
        <div key={c.title + c.at} className="absolute inset-x-0 top-[10%] flex flex-col items-center px-6" style={combine(rise(t, c.at), leave(t, c.out))}>
          <p className="text-[30px] leading-tight font-black text-white text-center" style={{ textShadow: `0 0 ${10 + pulse * 10}px #ffffff55` }}>
            {c.title}
          </p>
          <p className="mt-1 text-[13px] font-bold text-white/75 text-center max-w-[320px]">{c.sub}</p>
        </div>
      ))}
    </ScreenShell>
  );
}
