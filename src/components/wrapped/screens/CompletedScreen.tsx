'use client';

import { Fragment, useEffect, useLayoutEffect, useRef } from 'react';
import { wrappedDisplay as display } from '../fonts';
import { beatPulse, outBack, outCubic, prog, SONG_BEAT } from '../anim';
import { COMPLETED_TIERS, tierIndexFor } from '../tiers';
import type { WrappedStats } from '../stats';
import type { WrappedScreenProps } from '../types';

// Timeline, in seconds from screen start.
const TEASE = 'You crossed off a lot this year'.split(' ');
const TEASE_BREAK_AFTER = 2; // "You crossed off / a lot this year"
const TEASE_WORD_T = TEASE.map((_, i) => 0.1 + i * 0.14);
const TALLY_T = 1.05;
const TEASE_OUT = [2.6, 2.95] as const;
const COUNT_T = 3.0; // earliest the count can start (later if the data is late)
const LEG = 1.0; // counting from one stop to the next
const HOLD = 0.9; // pause on each tier crossed so its name can be read
const TAIL = 5.2; // after the count lands
const BOTTOM_DELAY = 0.55; // after the count lands
const GIVE_UP_T = 9; // no data by now: say so

/** The count stops at every tier threshold on the way to the total, then lands. */
function countPlan(total: number) {
  const stops = [...COMPLETED_TIERS.map((x) => x.min).filter((m) => m > 0 && m < total), total];
  return { stops, dur: stops.length * LEG + (stops.length - 1) * HOLD };
}
/** Value at `s` seconds into the count, and when the current tier was crossed. */
function countAt(total: number, s: number) {
  const { stops } = countPlan(total);
  let from = 0;
  let at = 0;
  for (let i = 0; i < stops.length; i++) {
    const to = stops[i];
    if (s < at + LEG) {
      const p = Math.max(0, (s - at) / LEG);
      return { value: Math.round(from + (to - from) * (1 - Math.pow(1 - p, 2.2))), crossedAt: i > 0 ? at - HOLD : 0 };
    }
    at += LEG;
    if (i < stops.length - 1) {
      if (s < at + HOLD) return { value: to, crossedAt: at };
      at += HOLD;
    }
    from = to;
  }
  return { value: total, crossedAt: at - LEG - HOLD };
}

export const completedDuration = (s: WrappedStats | null) => COUNT_T + countPlan(s?.completed ?? 0).dur + TAIL;

const fmt = (n: number) => n.toLocaleString('en-US');

const thermal =
  'radial-gradient(closest-side, #eafcff 0%, #7ff0ff 14%, #3b82f6 30%, #6d4bff 40%, #ff3b6b 55%, #ff7a3b 63%, #3bff8a 78%, rgba(59,255,138,0) 100%)';

export default function CompletedScreen({ clock, stats }: WrappedScreenProps) {
  const blobARef = useRef<HTMLDivElement>(null);
  const blobBRef = useRef<HTMLDivElement>(null);
  const teaseRef = useRef<HTMLDivElement>(null);
  const teaseWordRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const tallyRef = useRef<HTMLParagraphElement>(null);
  const counterRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const numberStageRef = useRef<HTMLDivElement>(null);
  const numberRef = useRef<HTMLSpanElement>(null);
  const burstRef = useRef<HTMLDivElement>(null);
  const unitRef = useRef<HTMLParagraphElement>(null);
  const bottomRef = useRef<HTMLParagraphElement>(null);

  const standing = stats?.standing ?? null;
  const total = stats?.completed ?? 0;
  const finalTier = COMPLETED_TIERS[tierIndexFor(total)];

  // When the data shows up (story clock time), so a late load still gets the full count.
  // Data that's already there when the screen mounts counts as ready from t=0.
  const dataRef = useRef<{ total: number; readyAt: number } | null>(null);
  const mountedRef = useRef(false);
  useEffect(() => {
    if (!standing) dataRef.current = null;
    else if (!dataRef.current) dataRef.current = { total, readyAt: mountedRef.current ? clock.now() : 0 };
    else dataRef.current = { ...dataRef.current, total };
    mountedRef.current = true;
  }, [standing, total, clock]);

  // Fit the final number to the width.
  useLayoutEffect(() => {
    const stage = numberStageRef.current;
    const num = numberRef.current;
    if (!stage || !num || !standing) return;
    const measure = () => {
      const prevText = num.textContent;
      num.textContent = fmt(total);
      num.style.fontSize = '100px';
      const w = num.offsetWidth || 1;
      num.style.fontSize = `${Math.min(104, (100 * stage.clientWidth * 0.86) / w)}px`;
      num.textContent = prevText;
    };
    measure();
    document.fonts?.ready.then(measure);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [standing, total]);

  useEffect(() => {
    let raf = 0;
    let shownTier = -1;

    const render = (t: number) => {
      const song = clock.songTime();
      const pulse = song != null ? beatPulse(song) : Math.exp(((-(t % SONG_BEAT)) / SONG_BEAT) * 4.5);
      const d = dataRef.current;
      const countStart = d ? Math.max(COUNT_T, d.readyAt + 0.25) : Infinity;
      const countEnd = countStart + (d ? countPlan(d.total).dur : 0);

      // --- thermal background ------------------------------------------------
      const counting = t >= countStart && t < countEnd;
      const heat = 1 + pulse * 0.06 + (counting ? 0.05 * Math.sin(t * 9) : 0);
      if (blobARef.current) {
        blobARef.current.style.transform = `translate(${Math.sin(t * 0.7) * 18}px, ${Math.cos(t * 0.5) * 14}px) rotate(${-28 + Math.sin(t * 0.4) * 6}deg) scale(${heat})`;
        blobARef.current.style.opacity = String(0.85 * prog(t, 0, 0.8));
      }
      if (blobBRef.current) {
        blobBRef.current.style.transform = `translate(${Math.cos(t * 0.6) * 16}px, ${Math.sin(t * 0.8) * 12}px) rotate(${152 + Math.cos(t * 0.3) * 8}deg) scale(${heat * 0.9})`;
        blobBRef.current.style.opacity = String(0.7 * prog(t, 0.3, 1.2));
      }

      // --- teaser -----------------------------------------------------------
      const out = prog(t, TEASE_OUT[0], TEASE_OUT[1]);
      const holdTeaser = !d; // keep it up while the tally loads
      const teaseOut = holdTeaser ? 0 : out;
      if (teaseRef.current) {
        teaseRef.current.style.opacity = String(1 - teaseOut);
        teaseRef.current.style.transform = `translateY(${-teaseOut * 40}px) scale(${1 + teaseOut * 0.08})`;
        teaseRef.current.style.filter = teaseOut > 0 ? `blur(${teaseOut * 8}px)` : 'none';
      }
      TEASE.forEach((_, i) => {
        const el = teaseWordRefs.current[i];
        if (!el) return;
        const p = prog(t, TEASE_WORD_T[i], TEASE_WORD_T[i] + 0.3);
        el.style.opacity = String(outCubic(p));
        el.style.transform = `translateY(${(1 - outBack(p)) * 24}px)`;
      });
      if (tallyRef.current) {
        const p = prog(t, TALLY_T, TALLY_T + 0.4);
        tallyRef.current.style.opacity = String(outCubic(p) * 0.75);
        if (!d && t > GIVE_UP_T) tallyRef.current.textContent = 'We lost the tally. Try again in a bit.';
      }

      // --- counter ------------------------------------------------------------
      if (!d || !counterRef.current || !numberRef.current) return;
      const c = countAt(d.total, t - countStart);
      const value = c.value;
      const tierIdx = tierIndexFor(value);
      const tier = COMPLETED_TIERS[tierIdx];
      // Pop when a tier is crossed (not at the start).
      const crossedAt = c.crossedAt > 0 ? countStart + c.crossedAt : -Infinity;
      const pop = 1 - outCubic(prog(t, crossedAt, crossedAt + 0.4));
      const land = 1 - outCubic(prog(t, countEnd, countEnd + 0.5));
      const appear = prog(t, countStart - 0.1, countStart + 0.25);

      counterRef.current.style.opacity = String(outCubic(appear));
      numberRef.current.textContent = fmt(value);
      numberRef.current.style.color = tier.color;
      const glow = 8 + (t >= countEnd ? 22 : 0) + pop * 30 + pulse * 6;
      numberRef.current.style.textShadow = `0 0 ${glow}px ${tier.color}88`;
      numberRef.current.style.transform = `scale(${(0.85 + 0.15 * outBack(appear)) * (1 + pop * 0.12 + land * 0.1 + (t >= countEnd ? pulse * 0.025 : 0))})`;

      if (statusRef.current) {
        if (tierIdx !== shownTier) {
          statusRef.current.textContent = tier.title;
          shownTier = tierIdx;
        }
        statusRef.current.style.color = tier.color;
        statusRef.current.style.transform = `scale(${1 + pop * 0.45}) rotate(${pop * -6}deg)`;
      }
      if (unitRef.current) unitRef.current.style.color = tier.color;
      if (burstRef.current) {
        burstRef.current.style.opacity = String(Math.max(pop * 0.9, land * 0.6));
        burstRef.current.style.background = `radial-gradient(closest-side, ${tier.color}aa, transparent)`;
        burstRef.current.style.transform = `translate(-50%, -50%) scale(${1 + (1 - Math.max(pop, land)) * 0.6})`;
      }
      if (bottomRef.current) {
        const b = prog(t, countEnd + BOTTOM_DELAY, countEnd + BOTTOM_DELAY + 0.5);
        bottomRef.current.style.opacity = String(outCubic(b));
        bottomRef.current.style.transform = `translateY(${(1 - outCubic(b)) * 16}px)`;
      }
    };

    const frame = () => {
      render(clock.now());
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [clock]);

  const diamonds = (n: number) => `${n} diamond${n === 1 ? '' : 's'}`;

  return (
    <div className={`absolute inset-0 overflow-hidden bg-[#121212] ${display.className}`}>
      <div
        ref={blobARef}
        className="absolute pointer-events-none opacity-0"
        style={{ width: '130vw', height: '46vh', right: '-45vw', bottom: '-8vh', backgroundImage: thermal, filter: 'blur(16px)' }}
      />
      <div
        ref={blobBRef}
        className="absolute pointer-events-none opacity-0"
        style={{ width: '110vw', height: '34vh', left: '-50vw', top: '-6vh', backgroundImage: thermal, filter: 'blur(18px)' }}
      />

      <div ref={teaseRef} className="absolute inset-0 flex flex-col items-center justify-center px-8">
        <h2 className="text-center text-[28px] leading-[1.15] font-bold text-[#c4f560] max-w-[330px]">
          {TEASE.map((w, i) => (
            <Fragment key={i}>
              <span
                ref={(el) => {
                  teaseWordRefs.current[i] = el;
                }}
                className="inline-block opacity-0 mx-[0.13em]"
              >
                {w}
              </span>
              {i === TEASE_BREAK_AFTER && <br />}
            </Fragment>
          ))}
        </h2>
        <p ref={tallyRef} className="mt-3 text-center text-[14px] font-bold text-white opacity-0">
          We kept a tally.
        </p>
      </div>

      <div ref={counterRef} className="absolute inset-0 flex flex-col items-center justify-center px-6 opacity-0">
        <p ref={statusRef} className="text-[18px] font-bold text-center" style={{ color: finalTier.color }} />
        <div ref={numberStageRef} className="relative w-full max-w-[420px] flex justify-center my-1">
          <div ref={burstRef} className="absolute left-1/2 top-1/2 w-[80%] aspect-square rounded-full opacity-0 pointer-events-none blur-xl" />
          <span ref={numberRef} className="relative font-black leading-none tracking-tight whitespace-nowrap will-change-transform">
            0
          </span>
        </div>
        <p ref={unitRef} className="text-[21px] font-bold text-center">
          tasks completed
        </p>
        {standing && (
          <p
            ref={bottomRef}
            className="mt-5 max-w-[320px] text-center text-[13px] leading-[1.5] font-bold text-white/85 opacity-0"
          >
            {standing.outpressured > 0 ? (
              <>
                You&apos;re <span style={{ color: finalTier.color }}>#{standing.rank}</span> of {standing.total}, outpressuring{' '}
                <span style={{ color: finalTier.color }}>{diamonds(standing.outpressured)}</span>.
              </>
            ) : (
              <>
                <span style={{ color: finalTier.color }}>#{standing.rank}</span> of {standing.total}. You outpressured nobody. Yet.
              </>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
