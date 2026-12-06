'use client';

import { Backdrop, rise, leave, combine, ScreenShell, useStoryTime, Waiting } from '../kit';
import { outBack, outCubic, prog } from '../anim';
import type { HardTruth, WrappedStats } from '../stats';
import type { WrappedScreenProps } from '../types';

// The things your friends think you need to hear, one card each, stamped.
const FIRST = 2.2;
/** Time on a card: enough to read it, authored seconds (the story plays these 25% slower). */
const cardTime = (h: HardTruth) => 1.8 + (h.headline.split(/\s+/).length + h.body.split(/\s+/).length) / 4.5;

function schedule(truths: HardTruth[]) {
  const at: number[] = [];
  let t = FIRST;
  for (const h of truths) {
    at.push(t);
    t += cardTime(h);
  }
  return { at, end: t };
}

export const hardTruthsDuration = (s: WrappedStats | null) => (s?.hardTruths.length ? schedule(s.hardTruths).end + 2.2 : 8);

export default function HardTruthsScreen({ clock, stats }: WrappedScreenProps) {
  const { t, pulse } = useStoryTime(clock);
  const backdrop = <Backdrop kind="thermal" t={t} pulse={pulse} colors={['#7f1d1d', '#b91c1c', '#f59e0b']} intensity={0.55} />;
  const truths = stats?.hardTruths;
  if (!truths?.length) return <ScreenShell backdrop={backdrop}><Waiting t={t} /></ScreenShell>;
  const { at, end } = schedule(truths);
  const up = outCubic(prog(t, FIRST - 0.6, FIRST));

  return (
    <ScreenShell backdrop={backdrop}>
      <div className="absolute inset-x-0 flex flex-col items-center px-6 text-center" style={{ top: `${36 - up * 24}%` }}>
        <p style={rise(t, 0.2)} className="font-black text-white leading-none" >
          <span className="inline-block" style={{ fontSize: 40 - up * 14 }}>Hard truths</span>
        </p>
        <p style={combine(rise(t, 0.7), leave(t, FIRST - 0.6))} className="mt-3 text-[15px] font-bold text-white/70 max-w-[290px]">
          From friends who read every single one of your tasks.
        </p>
      </div>

      {truths.map((h, i) => {
        const a = at[i];
        const next = at[i + 1] ?? end;
        if (t < a - 0.1 || t > next + 0.6) return null;
        const inK = outBack(prog(t, a, a + 0.55), 1.2);
        const outK = outCubic(prog(t, next - 0.45, next + 0.1));
        const stamp = prog(t, a + 0.7, a + 0.95);
        const tilt = i % 2 ? 2.5 : -2.5;
        return (
          <div
            key={i}
            className="absolute left-1/2 top-[27%] w-[318px]"
            style={{
              transform: `translateX(calc(-50% + ${outK * -420}px)) translateY(${(1 - inK) * 300}px) rotate(${tilt - outK * 14}deg)`,
              opacity: Math.min(1, prog(t, a, a + 0.2)),
            }}
          >
            <div className="relative rounded-2xl bg-[#fffbeb] px-6 pt-12 pb-7 text-black shadow-[0_24px_60px_rgba(0,0,0,0.5)]">
              <span className="absolute left-6 top-5 text-[11px] font-black tracking-[0.18em] text-black/40">
                {i + 1} / {truths.length}
              </span>
              {/* The stamp slams down */}
              <span
                className="absolute right-4 top-3 rounded-md border-[3px] border-[#dc2626] px-2 py-0.5 text-[13px] font-black tracking-wider text-[#dc2626]"
                style={{
                  opacity: stamp > 0 ? 0.9 : 0,
                  transform: `rotate(-9deg) scale(${stamp < 1 ? 2.2 - stamp * 1.2 : 1 + 0.08 * Math.exp(-(t - a - 0.95) * 10)})`,
                }}
              >
                HARD TRUTH
              </span>
              <p style={rise(t, a + 0.35, { dist: 10 })} className="text-[25px] leading-[1.1] font-black">
                {h.headline}
              </p>
              <p style={rise(t, a + 1.15, { dist: 10 })} className="mt-3 text-[15.5px] leading-snug font-semibold text-black/75">
                {h.body}
              </p>
            </div>
          </div>
        );
      })}

      <p
        style={rise(t, end - 0.2)}
        className="absolute inset-x-0 top-[44%] text-center text-[24px] font-black text-white px-8"
      >
        <span style={{ textShadow: `0 0 ${10 + pulse * 12}px #f59e0b88` }}>We love you.</span>
        <br />
        <span className="text-[#fcd34d]">Fix it in 2027.</span>
      </p>
    </ScreenShell>
  );
}
