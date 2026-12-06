'use client';

import { Backdrop, leave, combine, pct, pop, rise, ScreenShell, useStoryTime, Waiting } from '../kit';
import { outCubic, prog } from '../anim';
import { GENRES } from '../genres';
import type { WrappedScreenProps } from '../types';

export const GENRES_DURATION = 11;

export default function GenresScreen({ clock, stats }: WrappedScreenProps) {
  const { t, pulse } = useStoryTime(clock);
  const genres = stats?.genres;
  const colors = genres
    ? ([0, 1, 2].map((i) => GENRES[genres[i]?.key ?? genres[0].key].color) as [string, string, string])
    : undefined;
  const backdrop = <Backdrop kind="aurora" t={t} pulse={pulse} colors={colors} />;
  if (!genres) return <ScreenShell backdrop={backdrop}><Waiting t={t} /></ScreenShell>;

  const top = GENRES[genres[0].key];
  const max = genres[0].share;

  return (
    <ScreenShell backdrop={backdrop}>
      {/* Act 1: the #1 genre */}
      <div className="absolute inset-x-0 top-[24%] flex flex-col items-center px-6" style={leave(t, 3.6)}>
        <p style={rise(t, 0.2)} className="text-[16px] font-bold text-white/80">Your top genre of the year</p>
        <div style={combine(pop(t, 0.8, 0.6, 0.2), { transform: `rotate(${Math.sin(t * 3) * 6}deg) scale(${1 + pulse * 0.08})` })} className="mt-6 text-[96px] leading-none">
          {top.emoji}
        </div>
        <p
          style={{ ...rise(t, 1.3, { scale: 0.7 }), color: top.color, textShadow: `0 0 30px ${top.color}88` }}
          className="mt-6 text-[40px] leading-[1.05] font-black text-center"
        >
          {top.label}
        </p>
        <p style={rise(t, 2.0)} className="mt-4 text-[14px] font-bold text-white/75 text-center max-w-[290px]">
          {pct(genres[0].share)} of everything you got done
        </p>
      </div>

      {/* Act 2: the chart */}
      <div className="absolute inset-x-0 top-[18%] flex flex-col items-center px-6" style={{ pointerEvents: 'none' }}>
        <p style={rise(t, 3.9)} className="text-[24px] font-black text-center">Your top genres</p>
        <div className="mt-6 w-full max-w-[340px] flex flex-col gap-4">
          {genres.map((g, i) => {
            const at = 4.3 + i * 0.32;
            const info = GENRES[g.key];
            const fill = outCubic(prog(t, at + 0.15, at + 0.9));
            return (
              <div key={g.key} style={rise(t, at, { dist: 30 })}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[15px] font-black truncate">
                    <span className="text-white/50 mr-2">{i + 1}</span>
                    {info.emoji} {info.label}
                  </span>
                  <span className="text-[13px] font-bold" style={{ color: info.color }}>
                    {pct(g.share)}
                  </span>
                </div>
                <div className="mt-1.5 h-3 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${(g.share / max) * 100 * fill}%`, backgroundColor: info.color, boxShadow: `0 0 12px ${info.color}` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
        
      </div>
    </ScreenShell>
  );
}
