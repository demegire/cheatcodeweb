'use client';

import { CheckIcon, XMarkIcon, ArrowRightIcon } from '@heroicons/react/24/solid';
import { Backdrop, fmtDate, pop, rise, ScreenShell, useStoryTime, Waiting } from '../kit';
import { outBack, prog } from '../anim';
import { camAt, cellRect, fit, gridSize, viewport, YearGrid } from '../habitGrid';
import type { WrappedScreenProps } from '../types';

const ZOOM: [number, number] = [0.9, 2.2];
const OPEN = 2.3; // the square opens into a day cell
const ROWS_AT = 2.7;
const TICK_AT = 3.4;
const TICK_GAP = 0.32;
const MAX_ROWS = 10;

function quip(done: number) {
  if (done >= 8) return 'Whatever you had for breakfast, have it again.';
  if (done >= 6) return 'Main character behaviour.';
  if (done >= 4) return 'A very productive day. Suspiciously so.';
  return 'Modest, but yours.';
}

export function busiestDayDuration(done: number) {
  return TICK_AT + Math.min(done, MAX_ROWS) * TICK_GAP + 3.4;
}

export default function BusiestDayScreen({ clock, stats }: WrappedScreenProps) {
  const { t, pulse } = useStoryTime(clock);
  const backdrop = <Backdrop kind="rays" t={t} pulse={pulse} intensity={0.6} />;
  const b = stats?.busiestDay;
  const h = stats?.habits;
  if (!b || !h) return <ScreenShell backdrop={backdrop}><Waiting t={t} /></ScreenShell>;

  const { w: GW, h: GH } = gridSize(h.days.length);
  const year = { x: -14, y: -26, w: GW + 28, h: GH + 40 };
  const cam = camAt(
    [
      [0, year],
      [ZOOM[0], year],
      [ZOOM[1], cellRect(b.index, 4)],
    ],
    t
  );
  const { vw, vh } = viewport();
  const { scale, left, top } = fit(cam, vw - 40, vh * 0.56, vw, vh * 0.58);
  const gridAlpha = 1 - prog(t, OPEN - 0.1, OPEN + 0.3);

  const rows = b.tasks.slice(0, MAX_ROWS);
  const more = b.tasks.length - rows.length;
  const completedOrder = rows.map((x, i) => (x.status === 'completed' ? i : -1)).filter((i) => i >= 0);
  const tickTime = (i: number) => TICK_AT + completedOrder.indexOf(i) * TICK_GAP;
  const doneAt = TICK_AT + completedOrder.length * TICK_GAP + 0.3;
  const shownDone = completedOrder.filter((i) => t >= tickTime(i)).length;
  const open = outBack(prog(t, OPEN, OPEN + 0.5), 1.4);

  return (
    <ScreenShell backdrop={backdrop} className="!justify-start !px-0">
      {gridAlpha > 0 && (
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{ width: GW, height: GH, opacity: gridAlpha, transform: `translate(${left}px, ${top}px) scale(${scale})` }}
        >
          <YearGrid days={h.days} highlight={{ kind: 'one', index: b.index, color: '#ffffff' }} />
        </div>
      )}

      <div className="absolute inset-x-0 top-[10%] flex flex-col items-center px-6 text-center z-10">
        <p style={rise(t, 0.2)} className="text-[30px] font-black text-[#fde047]">Your busiest day</p>
        <p style={rise(t, 0.6)} className="mt-1 text-[18px] font-bold text-white/85">
          {fmtDate(b.date, { weekday: 'long', month: 'long', day: 'numeric' })}
        </p>
      </div>

      {/* The square opens into a real cheatcode day cell */}
      {t >= OPEN && (
        <div
          className="absolute left-1/2 top-[25%] w-[280px] origin-top"
          style={{ transform: `translateX(-50%) scale(${Math.max(0.05, open)})`, opacity: Math.min(1, prog(t, OPEN, OPEN + 0.15)) }}
        >
          <div className="rounded-t-2xl bg-black px-2 py-1.5 text-center text-[13px] font-bold text-white border border-white/30 border-b-0">
            {fmtDate(b.date, { weekday: 'long' })}
          </div>
          <div className="bg-white rounded-b-lg overflow-hidden shadow-[0_20px_60px_rgba(253,224,71,0.35)]">
            {rows.map((x, i) => {
              const ticked = x.status === 'completed' && t >= tickTime(i);
              const status = x.status === 'completed' ? (ticked ? 'completed' : 'not-done') : x.status;
              const flip = x.status === 'completed' ? Math.sin(prog(t, tickTime(i), tickTime(i) + 0.25) * Math.PI) : 0;
              return (
                <div
                  key={i}
                  style={rise(t, ROWS_AT + i * 0.08, { dist: 8 })}
                  className="relative w-full border-b border-b-gray-300 py-1.5 pl-8 pr-2 text-[14px] leading-snug text-black"
                >
                  <span
                    className={`absolute left-1.5 top-1/2 flex h-5 w-5 items-center justify-center rounded-full text-white ${
                      status === 'completed' ? 'bg-green-400' : status === 'postponed' ? 'bg-yellow-400' : 'bg-red-400'
                    }`}
                    style={{ transform: `translateY(-50%) scale(${1 + flip * 0.45})` }}
                  >
                    {status === 'completed' ? (
                      <CheckIcon className="size-3" />
                    ) : status === 'postponed' ? (
                      <ArrowRightIcon className="size-3" />
                    ) : (
                      <XMarkIcon className="size-3" />
                    )}
                  </span>
                  <span className="block truncate">{x.text}</span>
                </div>
              );
            })}
            {more > 0 && <div className="py-1.5 text-center text-[12px] font-bold text-gray-500">+{more} more</div>}
          </div>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-[12%] flex flex-col items-center px-6 text-center">
        <p style={pop(t, TICK_AT, 0.35)} className="text-[64px] leading-none font-black text-[#fde047]">
          <span className="inline-block" style={{ transform: `scale(${1 + pulse * 0.05 + (t >= doneAt ? 0.15 * Math.exp(-(t - doneAt) * 4) : 0)})` }}>
            {t < doneAt ? shownDone : b.done}
          </span>
        </p>
        <p style={rise(t, doneAt + 0.2)} className="mt-1 text-[16px] font-bold text-white/85">
          tasks done in one day.
        </p>
        <p style={rise(t, doneAt + 0.6)} className="mt-1 text-[18px] font-black text-[#fde047]">
          {quip(b.done)}
        </p>
      </div>
    </ScreenShell>
  );
}
