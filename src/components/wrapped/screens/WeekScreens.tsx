'use client';

import { useLayoutEffect, useRef } from 'react';
import { CheckIcon, XMarkIcon, ArrowRightIcon } from '@heroicons/react/24/solid';
import { Backdrop, fmtDate, pop, rise, leave, combine, ScreenShell, useStoryTime, Waiting } from '../kit';
import { outCubic, prog } from '../anim';
import type { WeekSummary } from '../stats';
import type { WrappedScreenProps } from '../types';

export const WEEK_DURATION = 11;

const range = (w: WeekSummary) =>
  `${fmtDate(w.start, { month: 'short', day: 'numeric' })} – ${fmtDate(w.end, { month: 'short', day: 'numeric' })}`;

const CONFETTI = Array.from({ length: 26 }, (_, i) => ({
  angle: (i / 26) * Math.PI * 2,
  speed: 120 + ((i * 53) % 90),
  color: ['#fde047', '#f472b6', '#60a5fa', '#4ade80', '#fb923c'][i % 5],
  spin: ((i % 7) - 3) * 120,
}));

function Ring({ value, color, size = 150 }: { value: number; color: string; size?: number }) {
  const r = size / 2 - 11;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.12)" strokeWidth={12} fill="none" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={color}
        strokeWidth={12}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - value)}
        style={{ filter: `drop-shadow(0 0 10px ${color})` }}
      />
    </svg>
  );
}

const FLOW_IN = 2.4; // first row appears
const FLOW_SPAN = 4.2; // all rows are in by FLOW_IN + FLOW_SPAN

/**
 * The week's tasks as cheatcode rows, poured in one after another. When there are
 * more than fit, the list keeps scrolling up out of a window that bleeds off the
 * bottom of the screen: the point is that there were a lot.
 */
function TaskFlow({ tasks, t, fall }: { tasks: WeekSummary['tasks']; t: number; fall?: boolean }) {
  const windowRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const gap = Math.min(0.14, FLOW_SPAN / Math.max(tasks.length, 1));
  // Scroll imperatively (measured overflow), every frame the story re-renders.
  useLayoutEffect(() => {
    const win = windowRef.current;
    const list = listRef.current;
    if (!win || !list) return;
    const overflow = Math.max(0, list.scrollHeight - win.clientHeight + 40);
    const k = prog(t, FLOW_IN + 1.2, WEEK_DURATION - 0.3);
    list.style.transform = `translateY(${-overflow * k}px)`;
  });
  return (
    <div
      ref={windowRef}
      className="absolute inset-x-0 top-[47%] bottom-0 overflow-hidden"
      style={{
        maskImage: 'linear-gradient(to bottom, transparent, black 7%, black 80%, transparent)',
        WebkitMaskImage: 'linear-gradient(to bottom, transparent, black 7%, black 80%, transparent)',
      }}
    >
      <div ref={listRef} className="mx-auto w-[300px] pt-4">
        <div className="rounded-xl bg-white overflow-hidden">
          {tasks.map((x, i) => {
            const at = FLOW_IN + i * gap;
            const s = x.status === 'completed' ? 'completed' : x.status === 'postponed' ? 'postponed' : 'not-done';
            return (
              <div
                key={i}
                style={rise(t, at, { dist: fall ? -14 : 14, dur: 0.3 })}
                className="relative border-b border-b-gray-300 py-1.5 pl-8 pr-2 text-[14px] leading-snug text-black"
              >
                <span
                  className={`absolute left-1.5 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-full text-white ${
                    s === 'completed' ? 'bg-green-400' : s === 'postponed' ? 'bg-yellow-400' : 'bg-red-400'
                  }`}
                >
                  {s === 'completed' ? (
                    <CheckIcon className="size-3" />
                  ) : s === 'postponed' ? (
                    <ArrowRightIcon className="size-3" />
                  ) : (
                    <XMarkIcon className="size-3" />
                  )}
                </span>
                <span className={`block truncate ${s === 'completed' ? '' : 'text-black/45'}`}>{x.text}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function BestWeekScreen({ clock, stats }: WrappedScreenProps) {
  const { t, pulse } = useStoryTime(clock);
  const backdrop = <Backdrop kind="rays" t={t} pulse={pulse} />;
  const w = stats?.bestWeek;
  if (!w) return <ScreenShell backdrop={backdrop}><Waiting t={t} /></ScreenShell>;

  // The count rises with the rows pouring in.
  const fill = outCubic(prog(t, FLOW_IN, FLOW_IN + FLOW_SPAN));
  const shown = Math.round(w.completed * fill);
  const burstAt = FLOW_IN + FLOW_SPAN;
  const burst = prog(t, burstAt, burstAt + 1.6);

  return (
    <ScreenShell backdrop={backdrop} className="!justify-start">
      <TaskFlow tasks={w.tasks} t={t} />
      {t >= burstAt &&
        burst < 1 &&
        CONFETTI.map((c, i) => (
          <span
            key={i}
            className="absolute left-1/2 top-[30%] h-3 w-2 rounded-sm pointer-events-none"
            style={{
              backgroundColor: c.color,
              opacity: 1 - burst,
              transform: `translate(${Math.cos(c.angle) * c.speed * outCubic(burst) * 1.6}px, ${Math.sin(c.angle) * c.speed * outCubic(burst) + burst * burst * 160}px) rotate(${c.spin * burst}deg)`,
            }}
          />
        ))}
      <div className="absolute inset-x-0 top-[9%] flex flex-col items-center">
        <p style={rise(t, 0.2)} className="text-[30px] font-black text-[#fde047] text-center">Your best week</p>
        <p style={rise(t, 0.7, { scale: 0.7 })} className="mt-1 text-[18px] font-bold text-white/85 text-center">
          {range(w)}
        </p>
        <div className="relative mt-4" style={pop(t, 1.2, 0.5, 0.5)}>
          <Ring value={(w.completed / Math.max(w.planned, 1)) * fill} color="#fde047" />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[46px] leading-none font-black text-[#fde047]" style={{ transform: `scale(${1 + pulse * 0.05})` }}>
              {shown}
            </span>
            <span className="mt-1 text-[11px] font-bold text-white/70">of {w.planned} done</span>
          </div>
        </div>
        <p style={rise(t, burstAt + 0.3)} className="mt-2 text-[13px] font-bold text-white/70 text-center">
          Main character energy. Frame it.
        </p>
      </div>
    </ScreenShell>
  );
}

export function WorstWeekScreen({ clock, stats }: WrappedScreenProps) {
  const { t, pulse } = useStoryTime(clock);
  const backdrop = <Backdrop kind="rain" t={t} pulse={pulse} />;
  const w = stats?.worstWeek;
  if (!w) return <ScreenShell backdrop={backdrop}><Waiting t={t} /></ScreenShell>;

  const rate = w.completed / Math.max(w.planned, 1);
  const sag = outCubic(prog(t, 1.8, 3.6));
  const weekNo = Number(w.weekId.split('-W')[1]);
  const big = `${w.completed}/${w.planned}`;
  const verdictAt = FLOW_IN + FLOW_SPAN + 0.4;

  return (
    <ScreenShell backdrop={backdrop} className="!justify-start">
      <TaskFlow tasks={w.tasks} t={t} fall />
      <div className="absolute inset-x-0 top-[9%] flex flex-col items-center">
        <p style={rise(t, 0.2)} className="text-[30px] font-black text-[#cbd5e1] text-center">Your worst week</p>
        <p style={rise(t, 0.7)} className="mt-1 text-[18px] font-bold text-white/60 text-center">
          {range(w)}
        </p>
        <div className="mt-6 flex gap-1" style={rise(t, 1.1, { scale: 0.6 })}>
          {big.split('').map((ch, i) => (
            <span
              key={i}
              className={`inline-block leading-none font-black text-[#94a3b8] ${big.length > 4 ? 'text-[60px]' : 'text-[76px]'}`}
              style={{
                // Each glyph droops a bit more than the last, like it's giving up.
                transform: `translateY(${sag * (4 + i * 6)}px) rotate(${sag * (3 + i * 2)}deg)`,
                transformOrigin: '50% 100%',
              }}
            >
              {ch}
            </span>
          ))}
        </div>
        <div className="relative mt-9 h-[20px] w-full">
          <p style={combine(rise(t, 2.2), leave(t, verdictAt))} className="absolute inset-x-0 text-[15px] font-bold text-white/70 text-center">
            {Math.round(rate * 100)}% done. The tasks won that one.
          </p>
          <p
            style={{ ...rise(t, verdictAt + 0.2), transform: `${rise(t, verdictAt + 0.2).transform} scale(${1 + pulse * 0.02})` }}
            className="absolute inset-x-0 text-[15px] font-bold text-white/70 text-center"
          >
            We don&apos;t talk about week {weekNo}.
          </p>
        </div>
      </div>
    </ScreenShell>
  );
}
