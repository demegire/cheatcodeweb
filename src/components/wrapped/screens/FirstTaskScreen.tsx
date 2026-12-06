'use client';

import { Backdrop, fmtDate, pop, rise, ScreenShell, useStoryTime, Waiting } from '../kit';
import { lerp, outCubic, prog } from '../anim';
import type { WrappedScreenProps } from '../types';

export const FIRST_TASK_DURATION = 9;

const STAMPS = {
  completed: { label: 'DONE', mark: '✓', color: '#4ade80' },
  'not-done': { label: 'NOT DONE', mark: '✗', color: '#f87171' },
  postponed: { label: 'POSTPONED', mark: '↷', color: '#fbbf24' },
} as const;

function aside(date: Date, createdAt: Date | null) {
  if (!createdAt) return '';
  const days = (date.getTime() - createdAt.getTime()) / 86_400_000;
  if (days >= 3) return `You wrote it down ${Math.round(days)} days in advance. Ambitious.`;
  if (days < -0.5) return `You logged it ${Math.max(1, Math.round(-days))} day${Math.round(-days) > 1 ? 's' : ''} after the fact. We see you.`;
  return 'Written down on the day. Living in the moment.';
}

export default function FirstTaskScreen({ clock, stats }: WrappedScreenProps) {
  const { t, pulse } = useStoryTime(clock);
  const backdrop = <Backdrop kind="thermal" t={t} pulse={pulse} colors={['#3b82f6', '#ff3b6b', '#22c55e']} />;
  const first = stats?.firstTask;
  if (!first) return <ScreenShell backdrop={backdrop}><Waiting t={t} /></ScreenShell>;

  const stamp = STAMPS[first.status as keyof typeof STAMPS] ?? STAMPS['not-done'];
  const up = outCubic(prog(t, 2.7, 3.3));

  return (
    <ScreenShell backdrop={backdrop} className="!justify-start">
      <div
        className="absolute inset-x-0 flex flex-col items-center px-6"
        style={{ top: `${lerp(34, 15, up)}%`, transform: `scale(${1 - up * 0.3})` }}
      >
        <p style={rise(t, 0.2)} className="text-[15px] font-bold text-[#ff9fb2] text-center">
          Let&apos;s start at the very beginning
        </p>
        <p style={rise(t, 0.8, { scale: 0.6 })} className="mt-2 text-[48px] leading-none font-black text-[#ff5c7a] text-center">
          {fmtDate(first.date)}
        </p>
        <p style={rise(t, 1.3)} className="mt-2 text-[22px] font-bold text-[#ff9fb2] text-center">
          {fmtDate(first.date, { weekday: 'long' })}
        </p>
      </div>

      <div className="absolute inset-x-0 top-[44%] flex flex-col items-center px-6">
        <p style={rise(t, 3.2)} className="text-[14px] font-bold text-white/80 text-center">
          The first task on your list in 2026
        </p>
        <div style={pop(t, 3.6, 0.6, 0.4)} className="relative mt-5">
          <div className="px-6 py-4 rounded-2xl bg-white text-black text-[26px] leading-tight font-black max-w-[300px] text-center break-words shadow-[0_0_50px_rgba(255,92,122,0.55)]">
            {first.text}
          </div>
          <div className="absolute -right-6 -bottom-6" style={{ transform: 'rotate(-12deg)' }}>
            <div
              style={{ ...pop(t, 5.0, 0.35, 2.4), color: stamp.color, borderColor: stamp.color, backgroundColor: '#121212' }}
              className="px-2 py-1 border-[3px] rounded-md text-[15px] font-black whitespace-nowrap"
            >
              {stamp.mark} {stamp.label}
            </div>
          </div>
        </div>
        <p style={rise(t, 6.0)} className="mt-8 text-[13px] leading-relaxed font-bold text-white/70 text-center max-w-[290px]">
          {aside(first.date, first.createdAt)}
        </p>
      </div>
    </ScreenShell>
  );
}
