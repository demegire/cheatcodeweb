'use client';

import { Backdrop, pct, pop, rise, leave, combine, ScreenShell, useStoryTime, Waiting } from '../kit';
import { lerp, outCubic, prog } from '../anim';
import { DAY_PARTS, type DayPart } from '../stats';
import type { WrappedScreenProps } from '../types';

// When tasks get written down: a 24-hour clock, then the planning weekday, then
// how far ahead things get planned.
const CLOCK_UP = 6.2;
const LEAD = 9.8;
export const PLANNING_DURATION = 14.4;

const PART_COPY: Record<DayPart, { emoji: string; title: string; when: string; color: string }> = {
  morning: { emoji: '🌅', title: 'a morning planner', when: 'before noon', color: '#fdba74' },
  afternoon: { emoji: '☀️', title: 'an afternoon planner', when: 'between noon and 5pm', color: '#fde047' },
  evening: { emoji: '🌆', title: 'an evening planner', when: 'between 5 and 11pm', color: '#f472b6' },
  night: { emoji: '🌙', title: 'a night owl', when: 'after 11pm', color: '#a78bfa' },
};
const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function inPart(h: number, part: DayPart) {
  const [a, b] = DAY_PARTS[part];
  return a < b ? h >= a && h < b : h >= a || h < b;
}

export default function PlanningScreen({ clock, stats }: WrappedScreenProps) {
  const { t, pulse } = useStoryTime(clock);
  const p = stats?.planning;
  const copy = p ? PART_COPY[p.topPart.part] : PART_COPY.evening;
  const backdrop = <Backdrop kind="arcs" t={t} pulse={pulse} colors={[copy.color, '#6366f1', '#0ea5e9']} intensity={0.7} />;
  if (!p) return <ScreenShell backdrop={backdrop}><Waiting t={t} /></ScreenShell>;

  const max = Math.max(...p.hours, 1);
  const up = outCubic(prog(t, CLOCK_UP, CLOCK_UP + 0.7));
  const R0 = 44;
  const R1 = 108;
  const S = 270;
  const handAngle = lerp(-90, (DAY_PARTS[p.topPart.part][0] + 2.5) * 15 - 90, outCubic(prog(t, 2.0, 3.0)));
  const topWd = p.weekdays.indexOf(Math.max(...p.weekdays));
  const segs = [
    { label: 'ahead', share: p.ahead, color: '#4ade80' },
    { label: 'on the day', share: p.sameDay, color: '#fde047' },
    { label: 'after', share: p.after, color: '#f87171' },
  ];

  return (
    <ScreenShell backdrop={backdrop}>
      <p style={combine(rise(t, 0.2), leave(t, CLOCK_UP - 0.3))} className="absolute top-[11%] inset-x-0 text-center text-[26px] font-black text-white">
        When you write your week
      </p>

      {/* 24-hour clock of when tasks get written */}
      <div
        className="absolute left-1/2 top-[22%]"
        style={{ transform: `translateX(-50%) translateY(${-up * 70}px) scale(${1 - up * 0.42})`, transformOrigin: '50% 0%' }}
      >
        <svg width={S} height={S} viewBox={`${-S / 2} ${-S / 2} ${S} ${S}`} style={{ opacity: Math.min(1, prog(t, 0.4, 0.8)) }}>
          <circle r={R0 - 6} fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.15)" />
          {p.hours.map((n, hr) => {
            const grow = outCubic(prog(t, 0.6 + hr * 0.04, 1.2 + hr * 0.04));
            const len = (R1 - R0) * (n / max) * grow + 2;
            const a = ((hr + 0.5) * 15 - 90) * (Math.PI / 180);
            const hot = t > 2.6 && inPart(hr, p.topPart.part);
            return (
              <line
                key={hr}
                x1={Math.cos(a) * R0}
                y1={Math.sin(a) * R0}
                x2={Math.cos(a) * (R0 + len)}
                y2={Math.sin(a) * (R0 + len)}
                stroke={hot ? copy.color : 'rgba(255,255,255,0.55)'}
                strokeWidth={9}
                strokeLinecap="round"
                style={{ filter: hot ? `drop-shadow(0 0 6px ${copy.color})` : undefined }}
              />
            );
          })}
          {[0, 6, 12, 18].map((hr) => {
            const a = (hr * 15 - 90) * (Math.PI / 180);
            return (
              <text key={hr} x={Math.cos(a) * (R1 + 10)} y={Math.sin(a) * (R1 + 10) + 4} textAnchor="middle" fontSize={11} fontWeight={900} fill="rgba(255,255,255,0.6)">
                {String(hr).padStart(2, '0')}
              </text>
            );
          })}
          <line x1={0} y1={0} x2={Math.cos((handAngle * Math.PI) / 180) * (R0 - 10)} y2={Math.sin((handAngle * Math.PI) / 180) * (R0 - 10)} stroke="#fff" strokeWidth={4} strokeLinecap="round" />
          <circle r={5} fill="#fff" />
        </svg>
      </div>

      <div className="absolute inset-x-0 top-[62%] flex flex-col items-center px-6 text-center" style={leave(t, CLOCK_UP - 0.2)}>
        <p style={pop(t, 2.8, 0.45)} className="text-[30px] leading-tight font-black" >
          <span style={{ color: copy.color }}>You&apos;re {copy.title}</span> {copy.emoji}
        </p>
        <p style={rise(t, 3.2)} className="mt-2 text-[14px] font-bold text-white/75 max-w-[300px]">
          {pct(p.topPart.share)} of your tasks get written {copy.when}.
          {p.night >= 0.12 && p.topPart.part !== 'night' ? ` And ${pct(p.night)} after 11pm. We noticed.` : ''}
        </p>
      </div>

      {/* Planning weekday */}
      <div className="absolute inset-x-0 top-[38%] flex flex-col items-center px-6 text-center" style={combine(rise(t, CLOCK_UP + 0.3), leave(t, LEAD - 0.2))}>
        <div className="flex items-end gap-2 h-[90px]">
          {p.weekdays.map((s, i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <div
                className="w-7 rounded-md"
                style={{
                  height: `${(s / p.weekdays[topWd]) * 70 * outCubic(prog(t, CLOCK_UP + 0.4 + i * 0.05, CLOCK_UP + 0.9 + i * 0.05)) + 4}px`,
                  background: i === topWd ? copy.color : 'rgba(255,255,255,0.35)',
                  boxShadow: i === topWd ? `0 0 14px ${copy.color}` : undefined,
                }}
              />
              <span className="text-[11px] font-black text-white/60">{LETTERS[i]}</span>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[26px] font-black text-white">{p.topWeekday.name} is planning day</p>
        <p className="mt-1 text-[14px] font-bold text-white/70">{pct(p.topWeekday.share)} of your list gets written then.</p>
      </div>

      {/* How far ahead */}
      <div className="absolute inset-x-0 top-[38%] flex flex-col items-center px-7 text-center" style={rise(t, LEAD)}>
        <p className="text-[24px] leading-tight font-black text-white">
          {pct(p.ahead)} of your tasks were planned ahead
        </p>
        <div className="mt-5 flex h-5 w-full max-w-[320px] overflow-hidden rounded-full bg-white/10">
          {segs.map((s, i) => (
            <div
              key={s.label}
              style={{ width: `${s.share * 100 * outCubic(prog(t, LEAD + 0.3 + i * 0.35, LEAD + 0.9 + i * 0.35))}%`, background: s.color }}
            />
          ))}
        </div>
        <div className="mt-3 flex w-full max-w-[320px] justify-between text-[11px] font-black">
          {segs.map((s) => (
            <span key={s.label} style={{ color: s.color }}>
              {pct(s.share)} {s.label}
            </span>
          ))}
        </div>
        <p style={rise(t, LEAD + 1.6)} className="mt-6 text-[14px] font-bold text-white/70 max-w-[290px]">
          {p.after >= 0.03
            ? `And ${pct(p.after)} got logged after the fact. Victory laps count, apparently.`
            : p.sameDay >= 0.35
              ? 'A healthy amount of making it up as you go.'
              : 'Plans first, then life. Very organised. Slightly scary.'}
        </p>
      </div>
    </ScreenShell>
  );
}
