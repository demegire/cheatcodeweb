'use client';

import { Backdrop, fmtNum, rise, ScreenShell, useStoryTime, Waiting } from '../kit';
import type { WrappedScreenProps } from '../types';

export const TOP_TASKS_DURATION = 17;
/** Commentary lines fade in one by one after the countdown, #1 first. */
const NOTE_AT = (i: number) => 3.0 + i * 1.5;

export default function TopTasksScreen({ clock, stats }: WrappedScreenProps) {
  const { t, pulse } = useStoryTime(clock);
  const backdrop = <Backdrop kind="arcs" t={t} pulse={pulse} colors={['#16a34a', '#a3e635', '#fef08a']} intensity={0.8} />;
  const top = stats?.topTasks;
  if (!top?.length) return <ScreenShell backdrop={backdrop}><Waiting t={t} /></ScreenShell>;

  const perWeek = top[0].count / 49;
  return (
    <ScreenShell backdrop={backdrop}>
      <p style={rise(t, 0.2)} className="text-[30px] font-black text-[#bef264] text-center">Your top tasks</p>
      <p style={rise(t, 0.5)} className="mt-1 text-[13px] font-bold text-white/60">The ones you actually did, on repeat</p>
      <ol className="mt-6 w-full max-w-[340px] flex flex-col gap-2.5">
        {top.map((x, i) => {
          const at = 1.0 + (top.length - 1 - i) * 0.35; // reveal from #5 up to #1, like a countdown
          const first = i === 0;
          return (
            <li
              key={x.text}
              className={`flex items-center gap-4 rounded-2xl px-4 ${first ? 'py-4 bg-[#bef264] text-black' : 'py-3 bg-white/[0.06]'}`}
              style={{
                ...rise(t, at, { dist: 0 }),
                transform: `translateX(${(1 - Math.min(1, Math.max(0, (t - at) / 0.4))) * 120}px) scale(${first ? 1 + pulse * 0.03 : 1})`,
                boxShadow: first ? '0 0 40px rgba(190,242,100,0.45)' : undefined,
              }}
            >
              <span className={`w-7 text-center font-black ${first ? 'text-[30px]' : 'text-[22px] text-[#bef264]'}`}>{i + 1}</span>
              <span className="flex-1 min-w-0">
                <span className={`block line-clamp-2 break-words leading-tight font-black ${first ? 'text-[22px]' : 'text-[17px]'}`}>{x.text}</span>
                {x.comment && (
                  <span
                    style={rise(t, NOTE_AT(i), { dist: 6 })}
                    className={`block mt-0.5 text-[11.5px] leading-snug font-bold ${first ? 'text-black/65' : 'text-white/60'}`}
                  >
                    {x.comment}
                  </span>
                )}
              </span>
              <span className={`font-black ${first ? 'text-[18px]' : 'text-[14px] text-white/70'}`}>×{fmtNum(x.count)}</span>
            </li>
          );
        })}
      </ol>
      {!top[0].comment && (
        <p style={rise(t, 3.4)} className="mt-8 text-[14px] leading-snug font-bold text-white/75 text-center max-w-[300px]">
          {top[0].text} {fmtNum(top[0].count)} times.{' '}
          {perWeek >= 1 ? `That's ${perWeek.toFixed(1)} a week, every week.` : 'A loyal fan.'}
        </p>
      )}
    </ScreenShell>
  );
}
