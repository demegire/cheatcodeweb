'use client';

import { Backdrop, fmtNum, pop, rise, ScreenShell, useStoryTime, Waiting } from '../kit';
import { outCubic, prog } from '../anim';
import type { WrappedScreenProps } from '../types';

export const FAILURES_DURATION = 17;
const NOTE_AT = (i: number) => 3.6 + i * 1.5;

export default function FailuresScreen({ clock, stats }: WrappedScreenProps) {
  const { t, pulse } = useStoryTime(clock);
  const backdrop = <Backdrop kind="thermal" t={t} pulse={pulse} colors={['#7f1d1d', '#ef4444', '#f97316']} />;
  const f = stats?.failures;
  if (!f?.top.length) return <ScreenShell backdrop={backdrop}><Waiting t={t} /></ScreenShell>;

  return (
    <ScreenShell backdrop={backdrop}>
      <p style={rise(t, 0.2)} className="text-[27px] leading-tight font-black text-[#fca5a5] text-center max-w-[320px]">
        The tasks you just couldn&apos;t complete
      </p>
      <ol className="mt-6 w-full max-w-[340px] flex flex-col gap-2.5">
        {f.top.map((x, i) => {
          const at = 1.1 + i * 0.45;
          const strike = outCubic(prog(t, at + 0.35, at + 0.7));
          const sway = Math.sin(t * 2.2 + i) * 1.5 * prog(t, at, at + 0.5);
          return (
            <li
              key={x.text}
              className="relative flex items-center gap-4 rounded-2xl px-4 py-3 bg-white/[0.06]"
              style={{ ...rise(t, at, { dist: -40 }), rotate: `${sway}deg` }}
            >
              <span className="w-6 text-center text-[20px] font-black text-[#f87171]">{i + 1}</span>
              <span className="relative flex-1 min-w-0">
                <span className="relative block">
                  <span className="block truncate text-[17px] font-black text-white/85">{x.text}</span>
                  <span
                    className="absolute left-0 top-1/2 h-[3px] -translate-y-1/2 bg-[#f87171] rounded-full"
                    style={{ width: `${strike * 100}%` }}
                  />
                </span>
                {x.comment && (
                  <span style={rise(t, NOTE_AT(i), { dist: 6 })} className="block mt-0.5 text-[11.5px] leading-snug font-bold text-white/60">
                    {x.comment}
                  </span>
                )}
              </span>
              <span className="text-[13px] font-black text-[#f87171] whitespace-nowrap">✗ {fmtNum(x.count)}</span>
            </li>
          );
        })}
      </ol>
      <p style={pop(t, 10.6, 0.5)} className="mt-6 text-[44px] leading-none font-black text-[#f87171]" >
        <span style={{ display: 'inline-block', transform: `scale(${1 + pulse * 0.06})` }}>{fmtNum(f.total)}</span>
      </p>
      <p style={rise(t, 11.0)} className="mt-2 text-[14px] font-bold text-white/75 text-center max-w-[290px]">
        tasks left undone this year. They&apos;re still waiting for you.
      </p>
    </ScreenShell>
  );
}
