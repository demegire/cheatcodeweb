'use client';

import { memo } from 'react';
import { Backdrop, fmtNum, pct, pop, rise, leave, combine, ScreenShell, useStoryTime, Waiting } from '../kit';
import { lerp, outBack, outCubic, prog } from '../anim';
import { COMPLETED_TIERS } from '../tiers';
import { COUNTRIES, countryNamed, LAND, MAP_COLS, MAP_ROWS, matchCountry, project } from '../worldMap';
import type { WrappedScreenProps } from '../types';

// Act 1: your filler share. Act 2: the world map finds a country with the same
// inflation. Act 3: your count, adjusted for inflation.
const MAP_IN = 4.5;
const PINS_AT = 5.1;
const ZOOM: [number, number] = [7.4, 8.8];
const MAP_OUT = 11.6;
const ADJ = 12.2; // act 3 start
export const INFLATION_DURATION = ADJ + 9.5;

const inOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

// A stock chart that climbs and then gets "adjusted".
const POINTS = [0, 0.08, 0.05, 0.18, 0.15, 0.3, 0.26, 0.42, 0.38, 0.55, 0.5, 0.68, 0.63, 0.82, 0.78, 0.95];

/** The land dots, drawn once; the camera moves the wrapper. */
const Dots = memo(function Dots({ highlight }: { highlight: [number, number] }) {
  return (
    <svg width={MAP_COLS} height={MAP_ROWS} viewBox={`0 0 ${MAP_COLS} ${MAP_ROWS}`} className="block overflow-visible">
      {LAND.map(([c, r]) => {
        const d = Math.hypot(c - highlight[0], (r - highlight[1]) * 1.2);
        return (
          <circle
            key={`${c}-${r}`}
            cx={c + 0.5}
            cy={r + 0.5}
            r={0.34}
            fill={d < 2.6 ? '#4ade80' : '#ffffff'}
            fillOpacity={d < 2.6 ? 0.95 : 0.22}
          />
        );
      })}
    </svg>
  );
});

const times = (a: number, b: number) => {
  const x = a / b;
  if (x >= 0.4 && x < 0.6) return 'half';
  if (x < 1) return `${x.toFixed(1)}×`;
  return x < 10 ? `${x.toFixed(1).replace(/\.0$/, '')}×` : `${Math.round(x)}×`;
};

export default function InflationScreen({ clock, stats }: WrappedScreenProps) {
  const { t, pulse } = useStoryTime(clock);
  const backdrop = <Backdrop kind="thermal" t={t} pulse={pulse} colors={['#0f766e', '#22c55e', '#facc15']} intensity={0.7} />;
  const inf = stats?.inflation;
  if (!inf || !stats) return <ScreenShell backdrop={backdrop}><Waiting t={t} /></ScreenShell>;

  const rate = Math.round(inf.share * 100);
  const match = matchCountry(rate);
  const germany = countryNamed('Germany');
  const uk = countryNamed('the UK');
  const turkey = countryNamed('Türkiye');
  const comparisons = [
    `${times(rate, germany.rate)} Germany`,
    `${times(rate, uk.rate)} the UK`,
    ...(match !== turkey ? [`${times(rate, turkey.rate) === 'half' ? 'half a' : times(rate, turkey.rate)} Türkiye`] : []),
  ];

  // --- camera over the map (cell units) ---
  const vw = typeof window !== 'undefined' ? Math.min(window.innerWidth, 480) : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
  const [mx, my] = project(match.lat, match.lon);
  const worldScale = (vw - 16) / MAP_COLS;
  const zoomScale = worldScale * 3.4;
  const z = inOut(prog(t, ZOOM[0], ZOOM[1]));
  const scale = Math.exp(lerp(Math.log(worldScale), Math.log(zoomScale), z));
  const cx = lerp(MAP_COLS / 2, mx + 0.5, z);
  const cy = lerp(MAP_ROWS / 2, my + 0.5, z);
  const mapTop = vh * 0.5;
  const toScreen = (c: number, r: number) => [vw / 2 + (c + 0.5 - cx) * scale, mapTop + (r + 0.5 - cy) * scale];
  const mapAlpha = prog(t, MAP_IN, MAP_IN + 0.6) * (1 - prog(t, MAP_OUT, MAP_OUT + 0.5));
  // Dots sweep in from west to east.
  const sweep = lerp(-5, 105, outCubic(prog(t, MAP_IN, MAP_IN + 1.0)));

  // Pins: home countries first, then the rest by rate.
  const order = [...COUNTRIES].sort((a, b) => Number(!!b.home) - Number(!!a.home) || a.rate - b.rate);

  // --- act 3 ---
  const draw = outCubic(prog(t, ADJ - 0.2, ADJ + 1.6));
  const crash = outCubic(prog(t, ADJ + 0.3, ADJ + 1.7));
  const pts = POINTS.map((y, i) => {
    const x = (i / (POINTS.length - 1)) * 100;
    const yy = y * (1 - crash * (i / POINTS.length) * 0.55);
    return `${x},${100 - yy * 90}`;
  }).join(' ');
  const shown = Math.round(stats.completed - (stats.completed - inf.adjusted) * outCubic(prog(t, ADJ + 0.4, ADJ + 2.0)));
  const demoted = inf.tierAfter < inf.tierBefore;
  const before = COMPLETED_TIERS[inf.tierBefore];
  const after = COMPLETED_TIERS[inf.tierAfter];

  return (
    <ScreenShell backdrop={backdrop}>
      {/* Act 1: the inflation rate */}
      <div className="absolute inset-x-0 top-[20%] flex flex-col items-center px-6" style={leave(t, 4.2)}>
        <p style={rise(t, 0.2)} className="text-[30px] font-black text-[#86efac] text-center">Your task inflation</p>
        <p style={pop(t, 0.9, 0.5)} className="mt-6 text-[88px] leading-none font-black text-[#4ade80]">
          <span style={{ display: 'inline-block', transform: `scale(${1 + pulse * 0.05})` }}>{pct(inf.share)}</span>
        </p>
        <p style={rise(t, 1.5)} className="mt-3 text-[15px] font-bold text-white/80 text-center max-w-[300px]">
          of your wins were filler. Tiny, routine, suspiciously easy.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2 max-w-[330px]">
          {inf.top.map((x, i) => (
            <span key={x.text} style={pop(t, 2.4 + i * 0.25, 0.4)} className="px-3 py-1.5 rounded-full bg-[#4ade80]/15 border border-[#4ade80]/50 text-[14px] font-black text-[#bbf7d0]">
              {x.text} ×{x.count}
            </span>
          ))}
        </div>
      </div>

      {/* Act 2: the world map */}
      {mapAlpha > 0 && (
        <>
          <div
            className="absolute left-0 top-0 origin-top-left pointer-events-none"
            style={{
              transform: `translate(${toScreen(-0.5, -0.5)[0]}px, ${toScreen(-0.5, -0.5)[1]}px) scale(${scale})`,
              opacity: mapAlpha,
              maskImage: `linear-gradient(to right, black ${sweep}%, transparent ${sweep + 4}%)`,
              WebkitMaskImage: `linear-gradient(to right, black ${sweep}%, transparent ${sweep + 4}%)`,
            }}
          >
            <Dots highlight={project(match.lat, match.lon)} />
          </div>

          {order.map((c, i) => {
            const at = PINS_AT + i * 0.14;
            const [px, py] = toScreen(...project(c.lat, c.lon));
            const isMatch = c === match;
            const fadeOthers = isMatch ? 1 : 1 - 0.75 * z;
            const grow = isMatch ? 1 + 0.9 * z + pulse * 0.08 * z : 1;
            const k = outBack(prog(t, at, at + 0.35), 2.2);
            if (px < -40 || px > vw + 40) return null;
            return (
              <div
                key={c.name}
                className="absolute flex flex-col items-center pointer-events-none"
                style={{
                  left: px,
                  top: py,
                  opacity: Math.min(1, prog(t, at, at + 0.15)) * fadeOthers * mapAlpha,
                  transform: `translate(-50%, -100%) scale(${k * grow})`,
                  transformOrigin: '50% 100%',
                  zIndex: isMatch ? 2 : 1,
                }}
              >
                <span
                  className={`flex items-center gap-1 rounded-full px-1.5 py-0.5 font-black whitespace-nowrap ${
                    isMatch && z > 0.5 ? 'bg-[#4ade80] text-black' : c.home ? 'bg-white text-black' : 'bg-black/70 text-white'
                  }`}
                  style={{ fontSize: c.home || isMatch ? 10 : 8.5 }}
                >
                  <span>{c.flag}</span>
                  <span>{c.rate >= 100 ? Math.round(c.rate) : c.rate}%</span>
                </span>
                <span className="h-2 w-[2px] bg-white/80" />
              </div>
            );
          })}

          <div className="absolute inset-x-0 top-0 h-[36%] bg-gradient-to-b from-[#121212] from-55% to-transparent pointer-events-none" style={{ opacity: mapAlpha * z }} />
          <div className="absolute inset-x-0 top-[14%] flex flex-col items-center px-6 text-center" style={{ opacity: mapAlpha }}>
            <p style={combine(rise(t, MAP_IN + 0.1), leave(t, ZOOM[0] - 0.2))} className="text-[22px] font-black text-white">
              {rate}% inflation. Where would that put you?
            </p>
            <div style={rise(t, ZOOM[1] - 0.2)} className="-mt-8 flex flex-col items-center">
              <p className="text-[28px] leading-tight font-black text-[#d9f99d]">
                {rate}%? That&apos;s {match.name} territory {match.flag}
              </p>
              <p className="mt-1 text-[13px] font-bold text-white/65">
                {match.name[0].toUpperCase() + match.name.slice(1)}: {match.rate}% ({match.period})
              </p>
            </div>
          </div>

          <div className="absolute inset-x-0 bottom-[17%] flex flex-col items-center gap-2 px-6" style={{ opacity: mapAlpha }}>
            {comparisons.map((c, i) => (
              <span key={c} style={pop(t, ZOOM[1] + 0.5 + i * 0.35, 0.4)} className="px-3 py-1 rounded-full bg-white/10 text-[15px] font-black text-white">
                {c}
              </span>
            ))}
          </div>
        </>
      )}

      {/* Act 3: adjusted for inflation */}
      {t >= ADJ - 0.4 && (
        <>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-x-0 top-[22%] h-[50%] w-full opacity-40 pointer-events-none">
            <polyline
              points={pts}
              fill="none"
              stroke={crash > 0 ? '#f87171' : '#4ade80'}
              strokeWidth={1.2}
              vectorEffect="non-scaling-stroke"
              strokeDasharray={400}
              strokeDashoffset={400 * (1 - draw)}
            />
          </svg>
          <div className="absolute inset-x-0 top-[24%] flex flex-col items-center px-6">
            <p style={rise(t, ADJ)} className="text-[22px] font-black text-white text-center">Adjusted for inflation</p>
            <p style={rise(t, ADJ + 0.2, { scale: 0.7 })} className="mt-4 text-[80px] leading-none font-black">
              <span style={{ color: crash > 0.02 ? '#fca5a5' : '#4ade80' }}>{fmtNum(shown)}</span>
            </p>
            <p style={rise(t, ADJ + 0.4)} className="mt-2 text-[15px] font-bold text-white/70">real tasks completed</p>
            <div style={pop(t, ADJ + 2.2, 0.5)} className="mt-8 flex flex-wrap justify-center items-center gap-x-3 gap-y-1 text-[20px] font-black text-center max-w-[340px]">
              {demoted ? (
                <>
                  <span className="line-through decoration-[3px] text-white/50">{before.title}</span>
                  <span>→</span>
                  <span style={{ color: after.color }}>{after.title}</span>
                </>
              ) : (
                <span style={{ color: after.color }}>Still {after.title}.</span>
              )}
            </div>
            <p style={rise(t, ADJ + 2.8)} className="mt-3 text-[13px] font-bold text-white/60 text-center max-w-[280px]">
              {demoted ? `Demoted. “${inf.top[0]?.text ?? 'The filler'}” was not worth it.` : 'The title survives the audit. Barely.'}
            </p>
          </div>
        </>
      )}
    </ScreenShell>
  );
}
