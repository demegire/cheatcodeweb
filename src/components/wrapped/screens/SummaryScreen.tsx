'use client';

import Image from 'next/image';
import CLogo from '../CLogo';
import { Backdrop, fmtNum, pct, pop, rise, ScreenShell, useStoryTime, Waiting } from '../kit';
import { outBack, prog } from '../anim';
import { GENRES } from '../genres';
import { COMPLETED_TIERS, tierIndexFor } from '../tiers';
import { matchCountry } from '../worldMap';
import type { WrappedScreenProps } from '../types';

export const SUMMARY_DURATION = 30;

export default function SummaryScreen({ clock, stats, name, actions }: WrappedScreenProps) {
  const { t, pulse } = useStoryTime(clock);
  const backdrop = <Backdrop kind="arcs" t={t} pulse={pulse} />;
  if (!stats) return <ScreenShell backdrop={backdrop}><Waiting t={t} /></ScreenShell>;

  const tier = COMPLETED_TIERS[tierIndexFor(stats.completed)];
  const genre = stats.genres?.[0] ? GENRES[stats.genres[0].key] : null;
  const top = stats.topTasks.slice(0, 3);
  const failures = stats.failures.top.slice(0, 3); // already excludes your top tasks
  const streak = stats.habits?.longestStreak.length ?? 0;
  const country = stats.inflation ? matchCountry(Math.round(stats.inflation.share * 100)) : null;
  const punchline = stats.rap?.punchline ? stats.rap.lines[stats.rap.punchline - 1] : null;
  const flip = outBack(prog(t, 0.2, 1.1), 1.2);
  const hue = (t * 40) % 360;

  return (
    <ScreenShell backdrop={backdrop} className="[@media(max-height:700px)]:[zoom:0.88]">
      <div style={{ perspective: 900 }}>
        <div
          className="relative w-[356px] max-w-[93vw] [@media(max-height:700px)]:max-w-[min(356px,105vw)] rounded-[28px] p-[3px]"
          style={{
            transform: `rotateY(${(1 - flip) * 80}deg) rotateZ(${Math.sin(t * 0.8) * 1.2}deg)`,
            opacity: Math.min(1, prog(t, 0.2, 0.5) * 2),
            backgroundImage: `conic-gradient(from ${hue}deg, #ff3b30, #ffcc00, #34c759, #00c7be, #007aff, #af52de, #ff2d55, #ff3b30)`,
            boxShadow: `0 0 ${30 + pulse * 20}px rgba(175,82,222,0.45)`,
          }}
        >
          <div className="rounded-[25px] bg-[#161616] px-5 pt-5 pb-4">
            <div className="flex items-center justify-between">
              {/* The cheat-code.cc mark, as in the favicon: two c's on a black square */}
              <div className="flex h-9 w-9 items-center justify-center gap-[1px] rounded-[9px] bg-black ring-1 ring-white/25">
                <CLogo className="h-[15px] w-[15px] text-white" />
                <CLogo className="h-[15px] w-[15px] text-white" />
              </div>
              <span
                className="text-[26px] leading-none font-black bg-clip-text text-transparent"
                style={{
                  backgroundImage: `linear-gradient(90deg, #ff3b30, #ffcc00, #34c759, #00c7be, #007aff, #af52de, #ff2d55, #ff3b30)`,
                  backgroundSize: '200% 100%',
                  backgroundPosition: `${(t * 30) % 200}% 50%`,
                  WebkitBackgroundClip: 'text',
                }}
              >
                2026
              </span>
            </div>
            <p className="mt-3 text-[22px] leading-tight font-black break-words" style={rise(t, 0.9)}>
              {name}&apos;s year
            </p>

            <div className="mt-4 grid grid-cols-2 gap-4">
              <div style={rise(t, 1.2)}>
                <p className="text-[11px] font-bold text-white/50 uppercase tracking-wide">Top tasks</p>
                <ol className="mt-1.5 space-y-1">
                  {top.map((x, i) => (
                    <li key={x.text} className="flex gap-1.5 text-[13px] font-black leading-snug">
                      <span className="text-white/40">{i + 1}</span>
                      <span className="truncate">{x.text}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <div style={rise(t, 1.4)}>
                <p className="text-[11px] font-bold text-white/50 uppercase tracking-wide">Top failures</p>
                <ol className="mt-1.5 space-y-1">
                  {failures.map((x, i) => (
                    <li key={x.text} className="flex gap-1.5 text-[13px] font-black leading-snug text-[#fca5a5]">
                      <span className="text-white/40">{i + 1}</span>
                      <span className="truncate line-through decoration-[#f87171]/70">{x.text}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-4">
              <div style={rise(t, 1.7)}>
                <p className="text-[11px] font-bold text-white/50 uppercase tracking-wide">Completed</p>
                <p className="text-[30px] leading-none mt-1 font-black" style={{ color: tier.color }}>
                  {fmtNum(stats.completed)}
                </p>
                <p className="mt-1 text-[11px] font-black text-white/60">{pct(stats.completionRate)} completion</p>
              </div>
              <div style={rise(t, 1.85)}>
                <p className="text-[11px] font-bold text-white/50 uppercase tracking-wide">Ranking</p>
                <p className="text-[30px] leading-none mt-1 font-black">
                  #{stats.standing.rank}
                  <span className="ml-1 text-[13px] text-white/45">of {stats.standing.total}</span>
                </p>
              </div>
            </div>

            <div style={rise(t, 2.0)} className="mt-4">
              <p className="text-[11px] font-bold text-white/50 uppercase tracking-wide">Top genre</p>
              <p className="text-[15px] leading-tight mt-1 font-black" style={{ color: genre?.color }}>
                {genre ? `${genre.emoji} ${genre.label}` : '—'}
              </p>
            </div>

            <div style={rise(t, 2.3)} className="mt-4 grid grid-cols-3 gap-1.5">
              {streak > 0 && <Chip value={`🔥 ${streak}`} label="day streak" />}
              {stats.habits && <Chip value={`${stats.habits.activeDays}`} label="days active" />}
              {country && <Chip value={`${country.flag} ${Math.round(stats.inflation!.share * 100)}%`} label="inflation" />}
            </div>

            {stats.oddest && (
              <div style={rise(t, 2.4)} className="mt-4">
                <p className="text-[11px] font-bold text-white/50 uppercase tracking-wide">Best task</p>
                {/* Shown like a row in the tracker */}
                <p className="mt-1.5 rounded-lg bg-white px-3 py-1.5 text-[14px] leading-snug font-bold text-black break-words">
                  {stats.oddest.task}
                </p>
              </div>
            )}

            {punchline && (
              <div style={rise(t, 2.6)} className="mt-4 flex items-center gap-3 border-t border-white/10 pt-3">
                <Image
                  src="/wrapped/lyric-sticker.webp"
                  alt=""
                  width={291}
                  height={352}
                  unoptimized
                  className="h-auto w-[clamp(46px,14vw,56px)] shrink-0 -rotate-6 drop-shadow-md"
                />
                <p className="min-w-0 break-words text-[14px] leading-snug font-black text-[#fde047]">&ldquo;{punchline}&rdquo;</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 flex gap-3" style={pop(t, 3.0, 0.4)}>
        <button
          onClick={actions?.restart}
          className="px-5 py-2.5 rounded-full bg-white/10 border border-white/20 text-[14px] font-black cursor-pointer"
        >
          ↺ Replay
        </button>
        <button onClick={actions?.close} className="cc-wrapped-btn px-5 py-2.5 rounded-full text-[14px] font-black cursor-pointer">
          Done
        </button>
      </div>
    </ScreenShell>
  );
}

function Chip({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-xl bg-white/[0.07] px-2 py-1.5 text-center">
      <p className="text-[15px] leading-tight font-black whitespace-nowrap">{value}</p>
      <p className="text-[10px] font-bold text-white/50">{label}</p>
    </div>
  );
}
